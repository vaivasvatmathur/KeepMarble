create function private.setting(p_key text) returns integer
language sql stable security definer set search_path = '' as
$$ select value from private.settings where key = p_key $$;

create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (owner_id) values (new.id);
  insert into private.sync_counters (owner_id) values (new.id);
  return new;
end $$;
create trigger on_new_user after insert on auth.users
  for each row execute function private.on_new_user();

-- Holds the person's counter row until commit, so their writes run one at a time.
create function private.next_revision(p_owner uuid) returns bigint
language sql security definer set search_path = '' as $$
  update private.sync_counters set revision = revision + 1 where owner_id = p_owner returning revision
$$;

-- ------------------------------------------------------------ private notes
-- The one definition of what may leave our database.
create view private.shareable_notes with (security_invoker = false) as
  select * from public.notes where not is_private and deleted_at is null;

create function private.redact_note(p_note uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- An answer may repeat the note's words, so clear the answer, not only its citation.
  update public.messages m
     set content = '', redacted_at = now()
   where m.role = 'assistant'
     and exists (select 1 from public.citations c where c.message_id = m.id and c.note_id = p_note);
  delete from public.citations where note_id = p_note;
  delete from public.brief_items where reason_note_id = p_note;
end $$;

create function private.on_note_hidden() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.redact_note(new.id);
  return null;
end $$;
create trigger note_hidden after update of is_private on public.notes
  for each row when (new.is_private and not old.is_private) execute function private.on_note_hidden();

-- A last line of defence: these rows cannot name a private or binned note.
create function private.require_shareable() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_note uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
begin
  if v_note is not null
     and not exists (select 1 from private.shareable_notes n where n.id = v_note) then
    raise exception 'This note is private or in the bin' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger citation_shareable before insert or update of note_id on public.citations
  for each row execute function private.require_shareable('note_id');
create trigger brief_item_shareable before insert or update of reason_note_id on public.brief_items
  for each row execute function private.require_shareable('reason_note_id');

-- ------------------------------------------------------------------- sync
create function private.note_content(n public.notes) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('kind', n.kind, 'title', n.title, 'body_json', n.body_json,
    'body_text', n.body_text, 'url', n.url, 'is_pinned', n.is_pinned, 'is_private', n.is_private,
    'created_at', n.created_at, 'deleted_at', n.deleted_at)
$$;

/*
 * Applies one edit; the same rule as packages/core/src/sync.ts.
 * Returns status: applied | conflict_won | conflict_lost | repeated | purged.
 */
create function public.push_note(
  p_note_id uuid, p_edit_id uuid, p_base_edit_id uuid, p_edited_at timestamptz, p_content jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_revision bigint;
  v_current public.notes;
  v_exists boolean;
  v_base_time timestamptz;
  -- A clock that runs ahead must not win every future conflict.
  v_time timestamptz := least(p_edited_at, now() + interval '2 minutes');
  v_status text := 'applied';
  v_private boolean := coalesce((p_content ->> 'is_private')::boolean, false);
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_revision := private.next_revision(v_owner);

  if exists (select 1 from public.note_tombstones where note_id = p_note_id and owner_id = v_owner) then
    return jsonb_build_object('status', 'purged');
  end if;
  select * into v_current from public.notes where id = p_note_id and owner_id = v_owner;
  v_exists := found;
  if exists (select 1 from private.applied_edits where owner_id = v_owner and edit_id = p_edit_id) then
    return jsonb_build_object('status', 'repeated', 'note', to_jsonb(v_current) - 'search');
  end if;

  if not v_exists then
    if (select count(*) from public.notes where owner_id = v_owner) >= private.setting('max_notes') then
      raise exception 'You have reached the note limit' using errcode = 'KM001';
    end if;
  elsif v_current.edit_id is distinct from p_base_edit_id then
    -- The edit may continue a version that lost earlier; it replaces that version.
    delete from public.note_versions
      where owner_id = v_owner and edit_id = p_base_edit_id returning edited_at into v_base_time;
    v_time := greatest(v_time, v_base_time + interval '1 millisecond');
    -- A conflict never turns a private note public.
    v_private := v_private or v_current.is_private;
    if (v_time, p_edit_id) > (v_current.updated_at, v_current.edit_id) then
      v_status := 'conflict_won';
      insert into public.note_versions (owner_id, note_id, edit_id, content, edited_at)
        values (v_owner, p_note_id, v_current.edit_id, private.note_content(v_current), v_current.updated_at);
    else
      v_status := 'conflict_lost';
      insert into public.note_versions (owner_id, note_id, edit_id, content, edited_at)
        values (v_owner, p_note_id, p_edit_id, p_content, v_time);
      update public.notes set is_private = v_private, revision = v_revision
        where id = p_note_id returning * into v_current;
    end if;
  else
    v_time := greatest(v_time, v_current.updated_at + interval '1 millisecond');
  end if;

  if v_status <> 'conflict_lost' then
    insert into public.notes as n (id, owner_id, kind, title, body_json, body_text, url, is_pinned,
      is_private, created_at, updated_at, deleted_at, edit_id, revision)
    values (p_note_id, v_owner, coalesce(p_content ->> 'kind', 'text')::public.note_kind,
      coalesce(p_content ->> 'title', ''), nullif(p_content -> 'body_json', 'null'),
      coalesce(p_content ->> 'body_text', ''), p_content ->> 'url',
      coalesce((p_content ->> 'is_pinned')::boolean, false), v_private,
      coalesce((p_content ->> 'created_at')::timestamptz, now()), v_time,
      (p_content ->> 'deleted_at')::timestamptz, p_edit_id, v_revision)
    on conflict (id) do update set kind = excluded.kind, title = excluded.title,
      body_json = excluded.body_json, body_text = excluded.body_text, url = excluded.url,
      is_pinned = excluded.is_pinned, is_private = excluded.is_private, updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at, edit_id = excluded.edit_id, revision = excluded.revision
      where n.owner_id = v_owner
    returning * into v_current;
    if not found then raise exception 'That note ID is taken' using errcode = '42501'; end if;
  end if;

  insert into private.applied_edits (owner_id, edit_id, note_id) values (v_owner, p_edit_id, p_note_id);
  return jsonb_build_object('status', v_status, 'note', to_jsonb(v_current) - 'search');
end $$;

create function public.pull_notes(p_after bigint, p_limit integer default 200) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with changes as (
    select revision, to_jsonb(n) - 'search' as note, null::uuid as purged
      from public.notes n where owner_id = (select auth.uid()) and revision > p_after
    union all
    select revision, null, note_id
      from public.note_tombstones where owner_id = (select auth.uid()) and revision > p_after
    order by revision limit least(greatest(p_limit, 1), 500)
  )
  select jsonb_build_object(
    'notes', coalesce(jsonb_agg(note order by revision) filter (where note is not null), '[]'),
    'purged', coalesce(jsonb_agg(purged order by revision) filter (where purged is not null), '[]'),
    'revision', coalesce(max(revision), p_after)) from changes
$$;

-- Permanent deletion: one transaction. Returns the files to delete from Storage.
create function public.purge_note(p_note_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_revision bigint; v_paths text[];
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_revision := private.next_revision(v_owner);
  if not exists (select 1 from public.notes where id = p_note_id and owner_id = v_owner) then
    return '{}';
  end if;
  select coalesce(array_agg(storage_path), '{}') into v_paths from public.attachments where note_id = p_note_id;
  perform private.redact_note(p_note_id);
  delete from public.notes where id = p_note_id;
  delete from private.applied_edits where owner_id = v_owner and note_id = p_note_id;
  insert into public.note_tombstones (note_id, owner_id, revision) values (p_note_id, v_owner, v_revision);
  return v_paths;
end $$;

-- ------------------------------------------------------------------ search
-- Full-text and vector results merged by reciprocal rank fusion. Runs as the caller.
-- Private notes are included: nothing here leaves the database.
create function public.search_notes(
  p_query text, p_embedding extensions.halfvec default null, p_limit integer default 20
) returns table (note_id uuid, score double precision)
language sql stable security invoker set search_path = '' as $$
  with q as (select websearch_to_tsquery('english', p_query) || websearch_to_tsquery('simple', p_query) as tsq),
  words as (
    select n.id, row_number() over (order by ts_rank_cd(n.search, q.tsq) desc, n.id) as rank
      from public.notes n, q
     where n.owner_id = (select auth.uid()) and n.deleted_at is null and n.search @@ q.tsq
     order by rank limit 50
  ),
  nearest as (
    select c.note_id as id, min(c.embedding operator(extensions.<=>) p_embedding) as distance
      from public.note_chunks c join public.notes n on n.id = c.note_id
     where p_embedding is not null and c.embedding is not null
       and c.owner_id = (select auth.uid()) and n.deleted_at is null
     group by c.note_id order by distance limit 50
  ),
  meaning as (select id, row_number() over (order by distance, id) as rank from nearest)
  select id, sum(1.0::double precision / (60 + rank)) as score
    from (select id, rank from words union all select id, rank from meaning) ranked
   group by id order by score desc, id limit least(greatest(p_limit, 1), 50)
$$;

-- ------------------------------------------------------------------- usage
-- Counts one use if both the person and the app are under their caps.
create function public.consume_usage(p_owner uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'UTC')::date; v_ok boolean;
begin
  if p_kind not in ('ai_answers', 'web_lookups') then raise exception 'Unknown usage kind'; end if;
  insert into public.usage_daily values (p_owner, v_day, p_kind, 0) on conflict do nothing;
  insert into private.app_usage_daily values (v_day, p_kind, 0) on conflict do nothing;
  -- Always the app row first, so two calls cannot deadlock.
  select count < private.setting('app_' || p_kind || '_per_day') into v_ok
    from private.app_usage_daily where day = v_day and kind = p_kind for update;
  if not v_ok then return false; end if;
  update public.usage_daily set count = count + 1
   where owner_id = p_owner and day = v_day and kind = p_kind
     and count < private.setting(p_kind || '_per_day');
  if not found then return false; end if;
  update private.app_usage_daily set count = count + 1 where day = v_day and kind = p_kind;
  return true;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.push_note, public.pull_notes, public.purge_note, public.search_notes
  to authenticated;
grant execute on function public.consume_usage to service_role;
