-- Reminders, notifications and deletion rules. See docs/decisions/0010.
-- Lock order everywhere: the person's sync counter first, then their rows.
create extension if not exists pg_net with schema extensions;

-- ------------------------------------------------------------------- when
-- Twin of packages/core/src/remind.ts. repeat_vectors.test.sql proves that they agree.
create function private.instant(p_local timestamp, p_zone text) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  -- Postgres moves a skipped time forward, and takes the second of a doubled one. We want the first.
  v_at timestamptz := p_local at time zone p_zone;
  v_day timestamptz := v_at - interval '1 day';
  v_first timestamptz := (p_local - ((v_day at time zone p_zone) - (v_day at time zone 'UTC'))) at time zone 'UTC';
begin
  return case when v_first at time zone p_zone = p_local then least(v_first, v_at) else v_at end;
end $$;

create function private.next_occurrence(p_local timestamp, p_zone text, p_rule text, p_after timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  v_here timestamp := p_after at time zone p_zone;
  v_every text := substring(p_rule from 'FREQ=([A-Z]+)');
  v_step integer := coalesce(substring(p_rule from 'INTERVAL=(\d+)')::integer, 1);
  v_days text[] := string_to_array(substring(p_rule from 'BYDAY=([A-Z,]+)'), ',');
  v_from integer; v_wall timestamp; v_at timestamptz; v_unit interval; k integer;
begin
  if p_rule is null then
    v_at := private.instant(p_local, p_zone);
    return case when v_at > p_after then v_at end;
  end if;
  if v_days is not null then
    v_from := greatest(0, floor(extract(epoch from v_here - p_local) / 86400)::integer - 1);
    for i in v_from .. v_from + 7 * v_step + 9 loop
      v_wall := p_local + i * interval '1 day';
      if (array['MO','TU','WE','TH','FR','SA','SU'])[extract(isodow from v_wall)::integer] = any (v_days)
         and ((date_trunc('week', v_wall)::date - date_trunc('week', p_local)::date) / 7) % v_step = 0 then
        v_at := private.instant(v_wall, p_zone);
        if v_at > p_after then return v_at; end if;
      end if;
    end loop;
    return null;
  end if;
  if v_every in ('DAILY', 'WEEKLY') then
    v_step := v_step * case v_every when 'WEEKLY' then 7 else 1 end;
    v_unit := v_step * interval '1 day';
    k := floor(extract(epoch from v_here - p_local) / 86400 / v_step)::integer - 1;
  else
    v_step := v_step * case v_every when 'YEARLY' then 12 else 1 end;
    v_unit := v_step * interval '1 month';
    k := floor(((extract(year from v_here) - extract(year from p_local)) * 12 + extract(month from v_here) - extract(month from p_local)) / v_step)::integer - 1;
  end if;
  k := greatest(0, k);
  loop
    -- Counted from the first time, so the 31st comes back after February.
    v_at := private.instant(p_local + k * v_unit, p_zone);
    if v_at > p_after then return v_at; end if;
    k := k + 1;
  end loop;
end $$;

/** The end of the person's quiet hours, if this moment is inside them. */
create function private.after_quiet(p_owner uuid, p_at timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare v public.profiles; v_local timestamp; v_time time;
begin
  select * into v from public.profiles where owner_id = p_owner;
  if v.quiet_start is null or v.quiet_end is null or v.quiet_start = v.quiet_end then return p_at; end if;
  v_local := p_at at time zone v.timezone;
  v_time := v_local::time;
  if v.quiet_start < v.quiet_end then
    if v_time < v.quiet_start or v_time >= v.quiet_end then return p_at; end if;
    return private.instant(v_local::date + v.quiet_end, v.timezone);
  end if;
  if v_time >= v.quiet_start then return private.instant(v_local::date + 1 + v.quiet_end, v.timezone); end if;
  if v_time < v.quiet_end then return private.instant(v_local::date + v.quiet_end, v.timezone); end if;
  return p_at;
end $$;

-- ----------------------------------------------------------------- tables
alter table public.reminders
  add column nudge boolean not null default false,
  add column nudge_at timestamptz,
  add column snooze_at timestamptz,
  -- The occurrence that waits for an answer.
  add column fired_at timestamptz,
  add column due_at timestamptz generated always as (least(next_fire_at, snooze_at, nudge_at)) stored,
  drop column lease_until,
  add constraint rrule_known check (rrule is null or rrule ~
    '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;INTERVAL=[1-9]\d?)?$' or rrule ~
    '^FREQ=WEEKLY(;INTERVAL=[1-9]\d?)?;BYDAY=(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU)){0,6}$');
drop index public.reminders_next_fire_at_idx;
create index on public.reminders (due_at) where status = 'active';

-- A delivery is for a reminder, or for a warning that a note will be deleted.
alter table public.reminder_deliveries alter column reminder_id drop not null,
  add column note_id uuid,
  add constraint delivery_note foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  add constraint delivery_subject check ((reminder_id is null) <> (note_id is null));
create unique index on public.reminder_deliveries (note_id, occurrence_at, channel) where note_id is not null;

create index on public.expiry_rules (delete_at);
alter table public.notes add column binned_at timestamptz;
update public.notes set binned_at = now() where deleted_at is not null;
create index on public.notes (binned_at) where binned_at is not null;
create unique index device_endpoint on public.devices ((push_subscription ->> 'endpoint'));

-- The server's clock decides how long a note is in the bin; the device's clock may be wrong.
create function private.on_bin() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.deleted_at is null then new.binned_at := null;
  elsif tg_op = 'INSERT' or old.deleted_at is null then new.binned_at := now();
  else new.binned_at := old.binned_at;
  end if;
  return new;
end $$;
create trigger note_binned before insert or update of deleted_at on public.notes for each row execute function private.on_bin();

-- Files whose note is gone. The dispatcher removes them, and tries again if Storage fails.
create table private.file_deletions (
  path text primary key, attempts integer not null default 0, next_attempt_at timestamptz not null default now()
);
-- Push services that we may call. Anything else would let a person aim our server at an address.
create table private.push_hosts (pattern text primary key);
insert into private.push_hosts values
  ('^https://fcm\.googleapis\.com/'), ('^https://([a-z0-9-]+\.)*push\.services\.mozilla\.com/'),
  ('^https://([a-z0-9-]+\.)*notify\.windows\.com/'), ('^https://([a-z0-9-]+\.)*push\.apple\.com/');
insert into private.settings values ('remind_per_minute', 30), ('max_push_devices', 10), ('bin_days', 7);

-- Written only through the functions below, so a time zone or rule that cannot be read never gets in.
revoke insert, update, delete on public.reminders, public.expiry_rules from authenticated;
revoke update (timezone) on public.profiles from authenticated;

-- ------------------------------------------------------------- for people
create function private.owner_of_note(p_note uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform 1 from private.sync_counters where owner_id = v_owner for update;
  if not exists (select 1 from public.notes where id = p_note and owner_id = v_owner) then
    raise exception 'Unknown note' using errcode = '42501';
  end if;
  return v_owner;
end $$;

-- Other open apps learn about a change because the note's revision moves.
create function private.touch(p_owner uuid, p_note uuid) returns void
language sql security definer set search_path = '' as $$
  update public.notes set revision = private.next_revision(p_owner) where id = p_note and owner_id = p_owner
$$;

create function public.save_reminder(
  p_id uuid, p_note_id uuid, p_local_time timestamp, p_timezone text, p_rrule text, p_urgent boolean, p_nudge boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.owner_of_note(p_note_id); v_at timestamptz;
begin
  -- A single time that has just passed fires at once; it may have waited for a connection.
  v_at := case when p_rrule is null then private.instant(p_local_time, p_timezone)
    else private.next_occurrence(p_local_time, p_timezone, p_rrule, now()) end;
  delete from public.reminders where note_id = p_note_id and id <> p_id;
  insert into public.reminders as r (id, owner_id, note_id, local_time, timezone, rrule, next_fire_at, is_urgent, nudge)
    values (p_id, v_owner, p_note_id, p_local_time, p_timezone, p_rrule, v_at, p_urgent, p_nudge)
  on conflict (id) do update set local_time = excluded.local_time, timezone = excluded.timezone, rrule = excluded.rrule,
      next_fire_at = excluded.next_fire_at, is_urgent = excluded.is_urgent, nudge = excluded.nudge,
      snooze_at = null, nudge_at = null, fired_at = null, nudge_count = 0, status = 'active'
    where r.owner_id = v_owner and r.note_id = p_note_id
      -- A repeated request must not ring again.
      and (r.local_time, r.timezone, r.rrule, r.is_urgent, r.nudge) is distinct from
          (excluded.local_time, excluded.timezone, excluded.rrule, excluded.is_urgent, excluded.nudge);
  perform private.touch(v_owner, p_note_id);
end $$;

create function public.remove_reminder(p_note_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.owner_of_note(p_note_id);
begin
  delete from public.reminders where note_id = p_note_id;
  perform private.touch(v_owner, p_note_id);
end $$;

/** Done, or later when p_until is given. Names the occurrence, so an old button cannot answer a new one. */
create function public.answer_reminder(p_id uuid, p_occurrence timestamptz, p_until timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); r public.reminders;
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform 1 from private.sync_counters where owner_id = v_owner for update;
  select * into r from public.reminders where id = p_id and owner_id = v_owner and status = 'active' for update;
  if not found or r.fired_at > p_occurrence
     or (r.fired_at is null and coalesce(least(r.next_fire_at, r.snooze_at), 'infinity') > p_occurrence) then return; end if;
  -- The app may have shown it a moment before the scheduler came round.
  if r.next_fire_at <= p_occurrence then
    r.next_fire_at := private.next_occurrence(r.local_time, r.timezone, r.rrule, greatest(p_occurrence, now()));
  end if;
  update public.reminders set next_fire_at = r.next_fire_at, fired_at = null, nudge_at = null, nudge_count = 0,
      snooze_at = greatest(p_until, now()),
      status = case when p_until is null and r.next_fire_at is null then 'done' else 'active' end
    where id = p_id;
  update public.reminder_deliveries set status = 'cancelled' where reminder_id = p_id and status = 'pending';
  if p_until is null and r.next_fire_at is null then
    -- The app shows the warning now, so the day of notice starts now.
    update public.expiry_rules set delete_at = now() + interval '1 day', warned_at = now()
      where note_id = r.note_id and mode = 'after_done';
  end if;
  perform private.touch(v_owner, r.note_id);
end $$;

create function public.set_expiry(p_note_id uuid, p_mode text, p_delete_at timestamptz, p_days integer, p_permanent boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.owner_of_note(p_note_id);
begin
  if p_mode is null then
    delete from public.expiry_rules where note_id = p_note_id;
  else
    insert into public.expiry_rules as e (note_id, owner_id, mode, delete_at, unused_days, permanent)
      values (p_note_id, v_owner, p_mode,
        case p_mode when 'on_date' then p_delete_at when 'unused_for' then now() + p_days * interval '1 day' end,
        case p_mode when 'unused_for' then p_days end, p_permanent)
    on conflict (note_id) do update set mode = excluded.mode, delete_at = excluded.delete_at,
        unused_days = excluded.unused_days, permanent = excluded.permanent, warned_at = null
      where (e.mode, e.unused_days, e.permanent) is distinct from (excluded.mode, excluded.unused_days, excluded.permanent)
         or (excluded.mode = 'on_date' and e.delete_at <> excluded.delete_at);
  end if;
  perform private.touch(v_owner, p_note_id);
end $$;

create function public.extend_expiry(p_note_id uuid, p_to timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.owner_of_note(p_note_id);
begin
  update public.expiry_rules set delete_at = p_to, warned_at = null where note_id = p_note_id and p_to > delete_at;
  if found then perform private.touch(v_owner, p_note_id); end if;
end $$;

create function public.open_note(p_note_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.owner_of_note(p_note_id);
begin
  update public.notes set last_opened_at = now() where id = p_note_id;
  update public.expiry_rules set delete_at = greatest(delete_at, now() + unused_days * interval '1 day'), warned_at = null
    where note_id = p_note_id and mode = 'unused_for';
  if found then perform private.touch(v_owner, p_note_id); end if;
end $$;

/** p_move: 9:00 stays 9:00 in the new zone. Otherwise reminders keep the zone they were made in. */
create function public.set_timezone(p_timezone text, p_move boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); r record;
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform 1 from private.sync_counters where owner_id = v_owner for update;
  -- Fails here if the zone is not known.
  perform now() at time zone p_timezone;
  update public.profiles set timezone = p_timezone where owner_id = v_owner;
  if not p_move then return; end if;
  for r in select * from public.reminders where owner_id = v_owner and status = 'active' and next_fire_at > now() loop
    update public.reminders set timezone = p_timezone,
        next_fire_at = coalesce(private.next_occurrence(local_time, p_timezone, rrule, now()), now()) where id = r.id;
    perform private.touch(v_owner, r.note_id);
  end loop;
end $$;

-- ---------------------------------------------------------------- devices
create function private.secret(p_name text) returns text
language sql stable security definer set search_path = '' as
$$ select decrypted_secret from vault.decrypted_secrets where name = p_name $$;

/** The public half of the key that signs our notifications. Null until it is set up. */
create function public.push_key() returns text language sql stable security definer set search_path = '' as
$$ select private.secret('vapid_public') $$;

create function public.save_push_device(p_subscription jsonb, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_id uuid; v_endpoint text := p_subscription ->> 'endpoint';
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_endpoint is null or length(v_endpoint) > 1000 or length(p_subscription ->> 'expirationTime') > 40
     or coalesce(length(p_subscription #>> '{keys,p256dh}') not between 80 and 100, true)
     or coalesce(length(p_subscription #>> '{keys,auth}') not between 16 and 40, true)
     or not exists (select 1 from private.push_hosts where v_endpoint ~ pattern) then
    raise exception 'This is not a push service we know' using errcode = '22023';
  end if;
  -- The browser belongs to whoever is signed in now.
  delete from public.devices where push_subscription ->> 'endpoint' = v_endpoint and owner_id <> v_owner;
  if (select count(*) from public.devices where owner_id = v_owner and kind = 'web_push' and push_subscription ->> 'endpoint' <> v_endpoint)
      >= private.setting('max_push_devices') then
    raise exception 'You have reached the device limit' using errcode = 'KM001';
  end if;
  insert into public.devices (owner_id, kind, name, push_subscription, last_seen_at)
    values (v_owner, 'web_push', left(p_name, 80),
      jsonb_build_object('endpoint', v_endpoint, 'keys', jsonb_build_object('p256dh', p_subscription #>> '{keys,p256dh}', 'auth', p_subscription #>> '{keys,auth}')), now())
  on conflict ((push_subscription ->> 'endpoint')) do update set name = excluded.name, last_seen_at = now(),
    push_subscription = excluded.push_subscription, revoked_at = null
  returning id into v_id;
  return v_id;
end $$;

create function public.remove_push_device(p_id uuid default null, p_endpoint text default null) returns void
language sql security definer set search_path = '' as $$
  delete from public.devices where owner_id = auth.uid() and kind = 'web_push'
    and (id = p_id or push_subscription ->> 'endpoint' = p_endpoint)
$$;

-- ----------------------------------------------------- the clock, each minute
create function private.queue_push(p_owner uuid, p_reminder uuid, p_note uuid, p_occurrence timestamptz, p_at timestamptz) returns void
language sql security definer set search_path = '' as $$
  insert into public.reminder_deliveries (owner_id, reminder_id, note_id, occurrence_at, channel, next_attempt_at)
  select p_owner, p_reminder, p_note, p_occurrence, 'push:' || d.id, p_at
    from public.devices d where d.owner_id = p_owner and d.kind = 'web_push' and d.revoked_at is null
  on conflict do nothing
$$;

/** Everything about one occurrence happens in one transaction: it is recorded, queued, and the next one is set. */
create function private.fire_due(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; r public.reminders; v_occurrence timestamptz; v_push timestamptz; v_count integer := 0;
begin
  for v_owner in
    select c.owner_id from private.sync_counters c
     where c.owner_id in (select owner_id from public.reminders where status = 'active' and due_at <= p_now order by due_at limit 2000)
     for update skip locked
  loop
    begin
      for r in select * from public.reminders where owner_id = v_owner and status = 'active' and due_at <= p_now for update loop
        if exists (select 1 from public.notes where id = r.note_id and deleted_at is not null) then
          -- A note in the bin stays silent.
          update public.reminders set snooze_at = null, nudge_at = null, fired_at = null,
              next_fire_at = private.next_occurrence(local_time, timezone, rrule, p_now),
              status = case when rrule is null then 'cancelled' else 'active' end where id = r.id;
          continue;
        end if;
        v_push := case when r.is_urgent then p_now else private.after_quiet(v_owner, p_now) end;
        if least(r.next_fire_at, r.snooze_at) <= p_now then
          v_occurrence := case when r.next_fire_at <= p_now then r.next_fire_at else r.snooze_at end;
          update public.reminder_deliveries set status = 'cancelled' where reminder_id = r.id and status = 'pending';
          update public.reminders set fired_at = v_occurrence, snooze_at = null, nudge_count = 0,
              nudge_at = case when nudge then v_push + interval '1 hour' end,
              next_fire_at = case when next_fire_at <= p_now then private.next_occurrence(local_time, timezone, rrule, p_now) else next_fire_at end
            where id = r.id;
          insert into public.reminder_deliveries (owner_id, reminder_id, occurrence_at, channel, status)
            values (v_owner, r.id, v_occurrence, 'inbox', 'sent') on conflict do nothing;
          perform private.queue_push(v_owner, r.id, null, v_occurrence, v_push);
        else
          -- No answer for an hour: the same occurrence rings again, at most three times.
          update public.reminders set nudge_count = nudge_count + 1,
              nudge_at = case when nudge_count < 2 then v_push + interval '1 hour' end where id = r.id;
          update public.reminder_deliveries set status = 'pending', attempts = 0, next_attempt_at = v_push
            where reminder_id = r.id and occurrence_at = r.fired_at and channel like 'push:%';
        end if;
        perform private.touch(v_owner, r.note_id);
        v_count := v_count + 1;
      end loop;
    exception when others then
      -- One person's broken row must not silence everyone else.
      raise warning 'fire_due skipped a person: %', sqlerrm;
    end;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- deletion
/** Permanent deletion, in the caller's transaction. Returns the files that Storage still holds. */
create function private.purge(p_owner uuid, p_note uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_revision bigint := private.next_revision(p_owner); v_paths text[];
begin
  select coalesce(array_agg(storage_path), '{}') into v_paths from public.attachments where note_id = p_note;
  -- The browser may remove them first. This makes sure even if it closes.
  insert into private.file_deletions (path) select unnest(v_paths) on conflict do nothing;
  perform private.redact_note(p_note);
  delete from public.notes where id = p_note and owner_id = p_owner;
  delete from private.applied_edits where owner_id = p_owner and note_id = p_note;
  update public.share_links set note_ids = array_remove(note_ids, p_note) where owner_id = p_owner and p_note = any (note_ids);
  insert into public.note_tombstones (note_id, owner_id, revision) values (p_note, p_owner, v_revision) on conflict do nothing;
  return v_paths;
end $$;

create or replace function public.purge_note(p_note_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform 1 from private.sync_counters where owner_id = v_owner for update;
  if not exists (select 1 from public.notes where id = p_note_id and owner_id = v_owner) then return '{}'; end if;
  return private.purge(v_owner, p_note_id);
end $$;

/** Warns a day ahead, then deletes. Nothing goes by a rule without 24 hours of notice, whatever the clock did. */
create function private.expire_due(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; e record; v_count integer := 0; v_bin interval := private.setting('bin_days') * interval '1 day';
begin
  for v_owner in
    select c.owner_id from private.sync_counters c where c.owner_id in (
      select owner_id from public.expiry_rules where delete_at <= p_now + interval '1 day' and (warned_at is null or delete_at <= p_now)
      union select owner_id from public.notes where binned_at < p_now - v_bin) limit 2000
     for update skip locked
  loop
    begin
      -- Editing a note is using it.
      update public.expiry_rules x set delete_at = n.updated_at + x.unused_days * interval '1 day', warned_at = null
        from public.notes n where n.id = x.note_id and x.owner_id = v_owner and x.mode = 'unused_for'
         and n.updated_at + x.unused_days * interval '1 day' > x.delete_at;
      for e in select x.*, n.updated_at from public.expiry_rules x join public.notes n on n.id = x.note_id
        where x.owner_id = v_owner and n.deleted_at is null and x.delete_at <= p_now + interval '1 day' loop
        if e.warned_at is null then
          update public.expiry_rules set warned_at = p_now where note_id = e.note_id;
          perform private.queue_push(v_owner, null, e.note_id, p_now, private.after_quiet(v_owner, p_now));
          perform private.touch(v_owner, e.note_id);
        elsif e.delete_at <= p_now and e.warned_at <= p_now - interval '1 day' then
          if e.permanent then perform private.purge(v_owner, e.note_id);
          else
            delete from public.expiry_rules where note_id = e.note_id;
            update public.notes set deleted_at = p_now, edit_id = gen_random_uuid(),
                updated_at = greatest(p_now, updated_at + interval '1 millisecond'), revision = private.next_revision(v_owner)
              where id = e.note_id;
          end if;
          v_count := v_count + 1;
        end if;
      end loop;
      for e in select id from public.notes where owner_id = v_owner and binned_at < p_now - v_bin loop
        perform private.purge(v_owner, e.id);
        v_count := v_count + 1;
      end loop;
    exception when others then
      raise warning 'expire_due skipped a person: %', sqlerrm;
    end;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- sending
create function private.check_dispatcher(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if sha256(convert_to(p_secret, 'UTF8')) is distinct from sha256(convert_to(private.secret('dispatch_secret'), 'UTF8')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
end $$;

/** Hands out work for two minutes. If the sender dies, the same work is handed out again. */
create function public.claim_deliveries(p_secret text, p_limit integer default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_files jsonb;
begin
  perform private.check_dispatcher(p_secret);
  -- Half a day late is no longer a reminder. The app still shows it.
  update public.reminder_deliveries set status = 'failed'
    where status = 'pending' and next_attempt_at <= now() and occurrence_at < now() - interval '1 day';
  with mine as (
    update public.reminder_deliveries set next_attempt_at = now() + interval '2 minutes' where id in (
      select id from public.reminder_deliveries where status = 'pending' and next_attempt_at <= now()
       order by next_attempt_at limit least(p_limit, 100) for update skip locked)
    returning *
  )
  select jsonb_agg(jsonb_build_object('id', m.id, 'subscription', d.push_subscription, 'urgent', coalesce(r.is_urgent, false),
      -- A newer message about the same thing replaces one that the push service still holds.
      'topic', replace(coalesce(m.reminder_id, m.note_id)::text, '-', ''),
      'payload', jsonb_build_object(
        'tag', coalesce(m.reminder_id, m.note_id) || ':' || extract(epoch from m.occurrence_at)::bigint,
        'note', n.id, 'reminder', m.reminder_id, 'occurrence', m.occurrence_at,
        'title', case when s.id is null then 'You have a reminder'
          when m.reminder_id is null then format('“%s” will be deleted tomorrow', private.short_name(s.title, s.body_text, s.url))
          else private.short_name(s.title, s.body_text, s.url) end,
        'body', case when s.id is null then '' when m.reminder_id is null then 'Open it to keep it.' else 'Your reminder' end)))
    into v
    from mine m left join public.reminders r on r.id = m.reminder_id
    join public.notes n on n.id = coalesce(m.note_id, r.note_id)
    -- Privacy is read now, not when the reminder was made.
    left join private.shareable_notes s on s.id = n.id
    left join public.devices d on d.id = substring(m.channel from 6)::uuid and d.revoked_at is null;
  with mine as (
    update private.file_deletions set attempts = attempts + 1, next_attempt_at = now() + least(attempts + 1, 60) * interval '5 minutes'
     where path in (select path from private.file_deletions where next_attempt_at <= now() order by next_attempt_at limit 100 for update skip locked)
    returning path)
  select jsonb_agg(path) into v_files from mine;
  return jsonb_build_object('deliveries', coalesce(v, '[]'), 'files', coalesce(v_files, '[]'),
    'keys', jsonb_build_object('publicKey', private.secret('vapid_public'), 'privateKey', private.secret('vapid_private'), 'subject', private.secret('vapid_subject')));
end $$;

create function private.short_name(p_title text, p_text text, p_url text) returns text language sql immutable set search_path = '' as $$
  select left(coalesce(nullif(p_title, ''), nullif(split_part(p_text, E'\n', 1), ''), p_url, 'A picture'), 100)
$$;

/** p_results: [{id, status}] with the push service's HTTP status, 0 if it did not answer. */
create function public.finish_deliveries(p_secret text, p_results jsonb, p_files text[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_dispatcher(p_secret);
  delete from private.file_deletions where path = any (p_files);
  -- 404 and 410: that browser no longer wants notifications.
  delete from public.devices d using public.reminder_deliveries m, jsonb_to_recordset(p_results) as x(id uuid, status integer)
    where m.id = x.id and x.status in (404, 410) and d.id = substring(m.channel from 6)::uuid;
  update public.reminder_deliveries m set
      attempts = m.attempts + 1,
      status = case when x.status between 200 and 299 then 'sent' when x.status in (404, 410) or m.attempts >= 3 then 'failed' else 'pending' end,
      next_attempt_at = now() + (array[1, 5, 30])[least(m.attempts + 1, 3)] * interval '1 minute'
    from jsonb_to_recordset(p_results) as x(id uuid, status integer)
   where m.id = x.id and m.status = 'pending';
end $$;

/** Calls the sender only when there is something to send. Without its settings, the app's own inbox still works. */
create function private.wake_dispatcher() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.secret('dispatch_url') is null or not (
       exists (select 1 from public.reminder_deliveries where status = 'pending' and next_attempt_at <= now())
       or exists (select 1 from private.file_deletions where next_attempt_at <= now())) then return; end if;
  perform net.http_post(url := private.secret('dispatch_url'), body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-dispatch-secret', private.secret('dispatch_secret')),
    timeout_milliseconds := 55000);
end $$;

-- Separate jobs, so that trouble in one does not stop the other.
-- The sender is woken in the same job, after the work is recorded. As a job of its own it could look first,
-- find nothing, and leave that work for another minute. Two jobs, so a fault in one does not stop the other.
select cron.schedule('reminders', '* * * * *', 'select private.fire_due(); select private.wake_dispatcher()');
select cron.schedule('deletions', '* * * * *', 'select private.expire_due(); select private.wake_dispatcher()');

create or replace function private.clean_up() returns void
language sql security definer set search_path = '' as $$
  delete from public.note_versions where created_at < now() - interval '30 days';
  delete from private.applied_edits where applied_at < now() - interval '30 days';
  delete from public.reminder_deliveries where created_at < now() - interval '30 days' and status <> 'pending';
  delete from public.reminders where status <> 'active' and created_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days';
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
-- The upload rule and search run as the person, so these two stay open to them.
grant execute on function private.has_file_space, private.setting to authenticated;
revoke execute on function public.save_reminder, public.remove_reminder, public.answer_reminder, public.set_expiry, public.extend_expiry,
  public.open_note, public.set_timezone, public.push_key, public.save_push_device, public.remove_push_device,
  public.claim_deliveries, public.finish_deliveries from public, anon, authenticated;
grant execute on function public.save_reminder, public.remove_reminder, public.answer_reminder, public.set_expiry, public.extend_expiry,
  public.open_note, public.set_timezone, public.push_key, public.save_push_device, public.remove_push_device to authenticated;
-- The sender has no account. The secret is what lets it in.
grant execute on function public.claim_deliveries, public.finish_deliveries to anon;
