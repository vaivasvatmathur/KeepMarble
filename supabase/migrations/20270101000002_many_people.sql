-- For many people at once: request limits, a cheaper sync query, shared topics, names, and leaving.

-- --------------------------------------------------------- limits a minute
-- Kept in the database, so every server process shares them. Unlogged: losing them in a crash is harmless.
create unlogged table private.request_counts (
  owner_id uuid not null references auth.users on delete cascade,
  kind text not null, started_at timestamptz not null default now(), count integer not null default 1,
  primary key (owner_id, kind)
);
insert into private.settings values
  ('ask_per_minute', 12), ('web_per_minute', 6), ('enrich_per_minute', 40), ('capture_per_minute', 60),
  ('embed_per_minute', 300), ('share_per_minute', 10), ('max_shares', 20), ('search_distance_per_1000', 185);

create function public.allow_request(p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_count integer; v_max integer := private.setting(p_kind || '_per_minute');
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_max is null then raise exception 'Unknown request kind'; end if;
  insert into private.request_counts as r (owner_id, kind) values (v_owner, p_kind)
    on conflict (owner_id, kind) do update set
      count = case when r.started_at < now() - interval '1 minute' then 1 else r.count + 1 end,
      started_at = case when r.started_at < now() - interval '1 minute' then now() else r.started_at end
    returning count into v_count;
  return v_count <= v_max;
end $$;

-- For uptime checks. Says only that the database answers.
create function public.is_up() returns boolean language sql stable security invoker set search_path = '' as 'select true';

-- -------------------------------------------------------------------- sync
-- Each side reads at most one page from its index, however many notes there are.
create or replace function public.pull_notes(p_after bigint, p_limit integer default 200) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with size as (select least(greatest(p_limit, 1), 500) as n),
  changes as (
    (select revision, to_jsonb(x) - 'search' as note, null::uuid as purged
       from public.notes x where owner_id = (select auth.uid()) and revision > p_after order by revision limit (select n from size))
    union all
    (select revision, null, note_id
       from public.note_tombstones where owner_id = (select auth.uid()) and revision > p_after order by revision limit (select n from size))
    order by revision limit (select n from size)
  )
  select jsonb_build_object(
    'notes', coalesce(jsonb_agg(note order by revision) filter (where note is not null), '[]'),
    'purged', coalesce(jsonb_agg(purged order by revision) filter (where purged is not null), '[]'),
    'revision', coalesce(max(revision), p_after)) from changes
$$;
create index note_chunks_waiting on public.note_chunks (owner_id, id desc) where embedding is null;
create index on public.chats (owner_id, created_at desc);

-- ------------------------------------------------------------------ search
-- As before, but a note must be near in meaning. The nearest of unrelated notes is still unrelated.
create or replace function public.search_notes(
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
     group by c.note_id
    having min(c.embedding operator(extensions.<=>) p_embedding) < private.setting('search_distance_per_1000') / 1000.0
     order by distance limit 50
  ),
  meaning as (select id, row_number() over (order by distance, id) as rank from nearest)
  select id, sum(1.0::double precision / (60 + rank)) as score
    from (select id, rank from words union all select id, rank from meaning) ranked
   group by id order by score desc, id limit least(greatest(p_limit, 1), 50)
$$;

-- ------------------------------------------------------------------ people
alter table public.profiles add column display_name text not null default '' check (length(display_name) <= 40),
  add column welcomed boolean not null default false;
-- Whoever is here already knows the app.
update public.profiles set welcomed = true;
grant update (display_name, welcomed) on public.profiles to authenticated;

-- Everything a person has hangs on this row. Files go first, through the Storage API.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text) then
    raise exception 'Remove the files first' using errcode = 'KM002';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ----------------------------------------------------------- shared topics
-- The list is fixed when the link is made: a note that is sorted into the topic later must not
-- become public without anyone deciding so.
alter table public.share_links add column note_ids uuid[] not null default '{}';
grant select (note_ids) on public.share_links to authenticated;

create function public.create_share(p_topic_id uuid, p_days integer) returns text
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_token text; v_ids uuid[];
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_days not in (1, 7, 30) then raise exception 'Choose 1, 7 or 30 days'; end if;
  if not exists (select 1 from public.topics where id = p_topic_id and owner_id = v_owner) then
    raise exception 'Unknown topic' using errcode = '42501';
  end if;
  delete from public.share_links where owner_id = v_owner and expires_at < now();
  if (select count(*) from public.share_links where owner_id = v_owner) >= private.setting('max_shares') then
    raise exception 'You have reached the link limit' using errcode = 'KM001';
  end if;
  select coalesce(array_agg(n.id), '{}') into v_ids from public.note_topics nt join private.shareable_notes n on n.id = nt.note_id
   where nt.topic_id = p_topic_id and nt.owner_id = v_owner;
  if v_ids = '{}' then raise exception 'There is nothing to share' using errcode = 'KM003'; end if;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
  -- Only the hash is kept, so a copy of the database opens no link.
  insert into public.share_links (owner_id, topic_id, token_hash, expires_at, note_ids)
    values (v_owner, p_topic_id, sha256(convert_to(v_token, 'UTF8')), now() + p_days * interval '1 day', v_ids);
  return v_token;
end $$;

-- Anyone with the link may call this. Reads the shareable view, so a note made private or binned is gone at once.
create function public.shared_topic(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', t.name, 'colour', t.colour, 'expiresAt', s.expires_at, 'notes', coalesce((
      select jsonb_agg(jsonb_build_object('title', n.title, 'text', left(n.body_text, 5000), 'url', n.url,
          'siteName', n.site_name, 'summary', n.summary) order by n.updated_at desc)
        from private.shareable_notes n join public.note_topics nt on nt.note_id = n.id and nt.topic_id = s.topic_id
       where n.id = any (s.note_ids) and n.owner_id = s.owner_id), '[]'))
    from public.share_links s join public.topics t on t.id = s.topic_id
   where s.token_hash = sha256(convert_to(p_token, 'UTF8')) and s.expires_at > now()
$$;

revoke execute on function public.allow_request, public.is_up, public.delete_account, public.create_share, public.shared_topic from public, anon, authenticated;
grant execute on function public.allow_request, public.delete_account, public.create_share to authenticated;
grant execute on function public.is_up, public.shared_topic to anon, authenticated;
