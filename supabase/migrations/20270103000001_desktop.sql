-- The desktop app. It has no session: it holds a key of its own, which opens only the functions below.
insert into private.settings values ('max_desktop_devices', 5), ('pairings_per_hour', 300) on conflict do nothing;

/**
 * A code is shown in the web app, typed into the desktop app, then confirmed in the web app. In this
 * order nobody can be talked into letting a stranger's computer in with a code the stranger made.
 */
create table private.pairings (
  owner_id uuid primary key references auth.users on delete cascade,
  code_hash bytea not null unique,
  expires_at timestamptz not null,
  -- Filled in by the desktop app. It sends only the hash of its key, so the key never travels here.
  device_name text,
  token_hash bytea
);
create table private.pairing_tries (at timestamptz not null default now());
create index on private.pairing_tries (at);

create function private.hash(p_text text) returns bytea language sql immutable set search_path = '' as
$$ select sha256(convert_to(p_text, 'UTF8')) $$;

/** Eight letters and digits, without those that look alike. Lasts five minutes and works once. */
create function public.start_pairing() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid(); v_code text := ''; v_bytes bytea := extensions.gen_random_bytes(8);
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_end timestamptz := now() + interval '5 minutes';
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from public.devices where owner_id = v_owner and kind = 'desktop' and revoked_at is null) >= private.setting('max_desktop_devices') then
    raise exception 'You have reached the computer limit' using errcode = 'KM001';
  end if;
  for i in 0..7 loop v_code := v_code || substr(letters, get_byte(v_bytes, i) % 32 + 1, 1); end loop;
  insert into private.pairings (owner_id, code_hash, expires_at) values (v_owner, private.hash(v_code), v_end)
    on conflict (owner_id) do update set code_hash = excluded.code_hash, expires_at = v_end, device_name = null, token_hash = null;
  return jsonb_build_object('code', v_code, 'expires_at', v_end);
end $$;

/** Called by the desktop app. Says only whether the code was taken; a wrong one and an old one look the same. */
create function public.claim_pairing(p_code text, p_token_hash text, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Bad key' using errcode = '22023'; end if;
  delete from private.pairing_tries where at < now() - interval '1 hour';
  -- Codes cannot be guessed in practice. This keeps the log and the load small if someone tries.
  if (select count(*) from private.pairing_tries) >= private.setting('pairings_per_hour') then
    raise exception 'Too many tries. Wait a while.' using errcode = 'KM002';
  end if;
  insert into private.pairing_tries default values;
  update private.pairings set token_hash = decode(p_token_hash, 'hex'), device_name = coalesce(nullif(left(trim(p_name), 60), ''), 'A computer')
    where code_hash = private.hash(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'))) and expires_at > now() and token_hash is null;
  return found;
end $$;

/** For the web app while it waits. Null: no code is open. */
create function public.pairing_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('device', device_name, 'expires_at', expires_at) from private.pairings where owner_id = auth.uid() and expires_at > now()
$$;

create function public.confirm_pairing(p_allow boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); p private.pairings; v_id uuid;
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from private.pairings where owner_id = v_owner returning * into p;
  if not found or not coalesce(p_allow, false) then return null; end if;
  if p.token_hash is null or p.expires_at <= now() then raise exception 'This code has ended. Make a new one.' using errcode = '22023'; end if;
  insert into public.devices (owner_id, kind, name, token_hash, scopes)
    values (v_owner, 'desktop', p.device_name, p.token_hash, '{widget,capture,remind}') returning id into v_id;
  return v_id;
end $$;

/** Its key stops working at once. */
create function public.remove_desktop_device(p_id uuid) returns void language sql security definer set search_path = '' as
$$ delete from public.devices where id = p_id and owner_id = auth.uid() and kind = 'desktop' $$;

/** Whose computer this is. Also acts as that person for the rest of this one call, so the usual functions do the work. */
create function private.enter_desktop(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  update public.devices set last_seen_at = now()
    where token_hash = private.hash(p_token) and kind = 'desktop' and revoked_at is null returning owner_id into v_owner;
  if v_owner is null then raise exception 'This computer is not connected' using errcode = '42501'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  return v_owner;
end $$;

/**
 * The next moments a reminder rings, for a computer that may be offline: at most ten, at most 30 days ahead.
 * "occurrence" names the moment, as in the web app; "show" is when to ring, with quiet hours applied.
 */
create function private.coming_times(r public.reminders) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := '[]'; t timestamptz := r.next_fire_at;
begin
  if r.snooze_at is not null then
    v := v || jsonb_build_object('occurrence', r.snooze_at, 'show', r.snooze_at);
  end if;
  for i in 1..10 loop
    exit when t is null or t > now() + interval '30 days';
    v := v || jsonb_build_object('occurrence', t, 'show', case when r.is_urgent then t else private.after_quiet(r.owner_id, t) end);
    exit when r.rrule is null;
    t := private.next_occurrence(r.local_time, r.timezone, r.rrule, t);
  end loop;
  return v;
end $$;

/**
 * Everything the widget may show: pins, notes with a reminder in the next 30 days, or one topic. Never the whole
 * collection. Private notes come marked, and the widget keeps them covered until they are pressed.
 */
create function public.desktop_sync(p_token text, p_topic uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.enter_desktop(p_token); v jsonb;
begin
  with due as (
    select r.id, r.note_id, least(r.next_fire_at, r.snooze_at) as at, r.fired_at, private.coming_times(r) as times
      from public.reminders r join public.notes n on n.id = r.note_id and n.deleted_at is null
     where r.owner_id = v_owner and r.status = 'active'
       and (r.fired_at > now() - interval '12 hours' or least(r.next_fire_at, r.snooze_at) < now() + interval '30 days')
     order by coalesce(r.fired_at, least(r.next_fire_at, r.snooze_at)) limit 100
  ), chosen as (
    select n.id, n.title, left(n.body_text, 240) as text, n.url, n.is_private, n.is_pinned, n.updated_at,
           exists (select 1 from public.note_topics t where t.note_id = n.id and t.topic_id = p_topic and t.owner_id = v_owner) as in_topic
      from public.notes n
     where n.owner_id = v_owner and n.deleted_at is null
       and (n.is_pinned or n.id in (select note_id from due)
            or exists (select 1 from public.note_topics t where t.note_id = n.id and t.topic_id = p_topic and t.owner_id = v_owner))
     order by n.is_pinned desc, n.updated_at desc limit 120
  )
  select jsonb_build_object(
    'notes', coalesce((select jsonb_agg(to_jsonb(c) order by c.is_pinned desc, c.updated_at desc) from chosen c), '[]'),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'note_id', d.note_id, 'fired_at', d.fired_at, 'times', d.times,
        -- A notification can show on a locked screen.
        'title', (select case when n.is_private then 'You have a reminder' else coalesce(nullif(n.title, ''), nullif(left(n.body_text, 80), ''), 'You have a reminder') end
                    from public.notes n where n.id = d.note_id)) order by d.at) from due d), '[]'),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name) from public.topics t where t.owner_id = v_owner), '[]'),
    'now', now()) into v;
  return v;
end $$;

/** Saves one new note, and only a new one. The same call again changes nothing. The words are read by the same code as in the web app. */
create function public.desktop_capture(p_token text, p_note_id uuid, p_edit_id uuid, p_at timestamptz, p_content jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.enter_desktop(p_token); v_text text := p_content ->> 'body_text'; v_title text := p_content ->> 'title'; v_url text := p_content ->> 'url';
begin
  if coalesce(length(v_text), 0) > 20000 or coalesce(length(v_title), 0) > 500 or coalesce(length(v_url), 0) > 2000
     or coalesce(v_text, '') || coalesce(v_title, '') || coalesce(v_url, '') = '' then
    raise exception 'This note is empty or too long' using errcode = '22023';
  end if;
  if exists (select 1 from public.notes where id = p_note_id and (owner_id <> v_owner or edit_id <> p_edit_id)) then return 'exists'; end if;
  return public.push_note(p_note_id, p_edit_id, null, p_at, jsonb_build_object(
    'kind', case when v_url is null then 'text' else 'link' end, 'title', v_title, 'body_text', v_text, 'url', v_url,
    'is_private', coalesce((p_content ->> 'is_private')::boolean, false), 'created_at', least(p_at, now()))) ->> 'status';
end $$;

/** Done, or later. Goes through the same function as the web app, so both agree. */
create function public.desktop_answer(p_token text, p_reminder uuid, p_occurrence timestamptz, p_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.enter_desktop(p_token);
  perform public.answer_reminder(p_reminder, p_occurrence, p_until);
end $$;

revoke execute on function public.start_pairing, public.claim_pairing, public.pairing_state, public.confirm_pairing, public.remove_desktop_device,
  public.desktop_sync, public.desktop_capture, public.desktop_answer from public, anon, authenticated;
grant execute on function public.start_pairing, public.pairing_state, public.confirm_pairing, public.remove_desktop_device to authenticated;
grant execute on function public.claim_pairing, public.desktop_sync, public.desktop_capture, public.desktop_answer to anon;
