-- Phase 3: passages, topics, related notes, and what Ask may read.

-- ---------------------------------------------------------------- passages
-- About 200 words each, 40 shared with the next. Rows without an embedding are the queue.
create function private.split_passages(p_text text) returns table (n integer, passage text)
language sql immutable set search_path = '' as $$
  with w as (select regexp_split_to_array(btrim(p_text), '\s+') as words),
  s as (select words, generate_series(0, greatest(0, ceil((cardinality(words) - 200) / 160.0)::integer)) as i from w)
  select i, array_to_string(words[i * 160 + 1 : i * 160 + 200], ' ') from s where i < 40
$$;

create function private.rebuild_passages(p_note public.notes) returns void
language sql security definer set search_path = '' as $$
  delete from public.note_chunks where note_id = p_note.id;
  insert into public.note_chunks (owner_id, note_id, position, text)
    select p_note.owner_id, p_note.id, n, passage
      from private.split_passages(concat_ws(E'\n', nullif(p_note.body_text, ''), p_note.summary));
$$;
create function private.on_note_text() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.rebuild_passages(new);
  return null;
end $$;
create trigger note_text_added after insert on public.notes
  for each row execute function private.on_note_text();
create trigger note_text_changed after update of title, body_text, summary on public.notes
  for each row when ((old.title, old.body_text, old.summary) is distinct from (new.title, new.body_text, new.summary))
  execute function private.on_note_text();
select private.rebuild_passages(n) from public.notes n;

-- ------------------------------------------------------------------ topics
alter table public.topics add column name_embedding extensions.halfvec(384);
alter table public.notes add column topic_chosen boolean not null default false;
insert into private.settings values ('max_topics', 30) on conflict do nothing;

create function private.on_topic() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.topics where owner_id = new.owner_id) >= private.setting('max_topics') then
    raise exception 'You have reached the topic limit' using errcode = 'KM001';
  end if;
  new.name := btrim(new.name);
  if tg_op = 'UPDATE' and new.name <> old.name then
    new.name_embedding := null;
    new.centroid := null;
  end if;
  return new;
end $$;
create trigger topic_written before insert or update of name on public.topics
  for each row execute function private.on_topic();
create unique index on public.topics (owner_id, lower(name));

-- The topic's own name, together with the notes the person put there.
create function private.refresh_centroid(p_topic uuid) returns void
language sql security definer set search_path = '' as $$
  update public.topics t set centroid = (
    select extensions.avg(v) from (
      select t.name_embedding as v where t.name_embedding is not null
      union all
      select extensions.avg(c.embedding) from public.note_topics nt join public.note_chunks c on c.note_id = nt.note_id
       where nt.topic_id = t.id and nt.set_by_user and c.embedding is not null group by nt.note_id
    ) parts)
  where t.id = p_topic
$$;

-- A note joins its nearest topic only when that is close, and clearly closer than the second. Measured in
-- decision 0008: better no topic than a wrong one.
insert into private.settings values ('topic_distance_per_1000', 150), ('topic_margin_per_1000', 15), ('related_distance_per_1000', 170) on conflict do nothing;

-- Nearest topic for notes the person has not placed. One note, or all of them.
create function private.assign_topics(p_owner uuid, p_note uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.note_topics nt using public.topics t
   where nt.owner_id = p_owner and t.id = nt.topic_id and not nt.set_by_user and not t.is_locked
     and (p_note is null or nt.note_id = p_note);
  insert into public.note_topics (note_id, topic_id, owner_id)
  select m.note_id, near.id, p_owner
    from (select c.note_id, extensions.avg(c.embedding) as v from public.note_chunks c join public.notes n on n.id = c.note_id
           where c.owner_id = p_owner and c.embedding is not null and not n.topic_chosen
             and (p_note is null or c.note_id = p_note)
             and not exists (select 1 from public.note_topics x where x.note_id = c.note_id)
           group by c.note_id) m
    cross join lateral (
      select (array_agg(d.id order by d.distance, d.id))[1] as id, min(d.distance) as distance,
             (array_agg(d.distance order by d.distance, d.id))[2] as second
        from (select t.id, t.centroid operator(extensions.<=>) m.v as distance from public.topics t
               where t.owner_id = p_owner and t.centroid is not null and not t.is_locked) d) near
   where near.distance < private.setting('topic_distance_per_1000') / 1000.0
     and (near.second is null or near.second - near.distance >= private.setting('topic_margin_per_1000') / 1000.0);
end $$;

-- null: the person wants no topic on this note.
create function public.set_note_topic(p_note_id uuid, p_topic_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_old uuid;
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  update public.notes set topic_chosen = true where id = p_note_id and owner_id = v_owner;
  if not found then raise exception 'Unknown note' using errcode = '42501'; end if;
  select topic_id into v_old from public.note_topics where note_id = p_note_id and set_by_user;
  delete from public.note_topics where note_id = p_note_id;
  if p_topic_id is not null then
    insert into public.note_topics (note_id, topic_id, owner_id, set_by_user) values (p_note_id, p_topic_id, v_owner, true);
    perform private.refresh_centroid(p_topic_id);
  end if;
  if v_old is not null then perform private.refresh_centroid(v_old); end if;
  perform private.assign_topics(v_owner);
end $$;

-- --------------------------------------------------------------- embedding
-- Called by the embed function as the signed-in person. Two at a time (decision 0004).
create function public.next_to_embed() returns table (kind text, id text, input text)
language sql stable security definer set search_path = '' as $$
  (select 'topic', t.id::text, t.name from public.topics t
    where t.owner_id = auth.uid() and t.name_embedding is null order by t.created_at limit 2)
  union all
  (select 'passage', c.id::text, btrim(n.title || E'\n' || c.text) from public.note_chunks c join public.notes n on n.id = c.note_id
    where c.owner_id = auth.uid() and c.embedding is null order by c.id desc limit 2)
  limit 2
$$;

create function public.save_embedding(p_kind text, p_id text, p_embedding extensions.halfvec) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_note uuid;
begin
  if p_kind = 'topic' then
    update public.topics set name_embedding = p_embedding where id = p_id::uuid and owner_id = v_owner;
    if not found then return; end if;
    perform private.refresh_centroid(p_id::uuid);
    perform private.assign_topics(v_owner);
    return;
  end if;
  -- A changed note has new passages with new IDs, so a late result finds nothing.
  update public.note_chunks set embedding = p_embedding where id = p_id::bigint and owner_id = v_owner returning note_id into v_note;
  if v_note is null or exists (select 1 from public.note_chunks where note_id = v_note and embedding is null) then return; end if;
  perform private.refresh_centroid(topic_id) from public.note_topics where note_id = v_note and set_by_user;
  perform private.assign_topics(v_owner, v_note);
end $$;

-- Private notes may appear: this stays between the person and our database.
create function public.related_notes(p_note_id uuid, p_limit integer default 3) returns table (note_id uuid, distance double precision)
language sql stable security invoker set search_path = '' as $$
  with me as (select extensions.avg(embedding) as v from public.note_chunks where note_id = p_note_id and embedding is not null),
  others as (
    select c.note_id, extensions.avg(c.embedding) as v from public.note_chunks c join public.notes n on n.id = c.note_id
     where c.owner_id = (select auth.uid()) and c.note_id <> p_note_id and c.embedding is not null and n.deleted_at is null
     group by c.note_id)
  select o.note_id, o.v operator(extensions.<=>) me.v as distance from others o, me
   where me.v is not null and o.v operator(extensions.<=>) me.v < private.setting('related_distance_per_1000') / 1000.0
   order by distance, o.note_id limit least(greatest(p_limit, 1), 10)
$$;

-- --------------------------------------------------------------------- ask
-- The only source of note text for a model. Reads the shareable view, never the notes table.
create function public.passages_for_ai(p_query text, p_embedding extensions.halfvec default null, p_limit integer default 8)
returns table (note_id uuid, title text, passage text, distance double precision, score double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    -- Any word may match; ranking decides. The parser has already removed the operators.
    select nullif(replace(plainto_tsquery('english', left(p_query, 500))::text, '&', '|'), '')::tsquery as tsq),
  mine as (
    select c.id, c.note_id, n.title, c.text, c.embedding,
           setweight(to_tsvector('english', n.title), 'A') || setweight(c.search, 'B') as words
      from public.note_chunks c join private.shareable_notes n on n.id = c.note_id
     where c.owner_id = auth.uid() and n.owner_id = auth.uid()),
  by_word as (
    select m.id, row_number() over (order by ts_rank_cd(m.words, q.tsq) desc, m.id) as rank
      from mine m, q where m.words @@ q.tsq order by rank limit 30),
  by_meaning as (
    select m.id, row_number() over (order by m.embedding operator(extensions.<=>) p_embedding, m.id) as rank
      from mine m where p_embedding is not null and m.embedding is not null order by rank limit 30),
  merged as (
    select id, sum(1.0::double precision / (60 + rank)) as score
      from (select * from by_word union all select * from by_meaning) r group by id)
  select m.note_id, m.title, m.text, (m.embedding operator(extensions.<=>) p_embedding)::double precision, g.score
    from merged g join mine m on m.id = g.id
   order by g.score desc, m.id limit least(greatest(p_limit, 1), 20)
$$;

create function public.use_allowance(p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return public.consume_usage(auth.uid(), p_kind);
end $$;

create function public.my_usage() returns table (kind text, used integer, per_day integer)
language sql stable security definer set search_path = '' as $$
  select k, coalesce((select u.count from public.usage_daily u where u.owner_id = auth.uid()
      and u.kind = k and u.day = (now() at time zone 'UTC')::date), 0), private.setting(k || '_per_day')
    from unnest(array['ai_answers', 'web_lookups']) k where auth.uid() is not null
$$;

-- One exchange, all or nothing. The citation trigger refuses private and binned notes.
create function public.save_exchange(p_chat_id uuid, p_question text, p_answer text, p_sources jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_chat uuid := p_chat_id; v_message uuid; v_now timestamptz := clock_timestamp();
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_chat is null then
    insert into public.chats (owner_id, title) values (v_owner, left(p_question, 120)) returning id into v_chat;
  end if;
  insert into public.messages (owner_id, chat_id, role, content, created_at) values (v_owner, v_chat, 'user', left(p_question, 500), v_now);
  insert into public.messages (owner_id, chat_id, role, content, created_at)
    values (v_owner, v_chat, 'assistant', p_answer, v_now + interval '1 millisecond') returning id into v_message;
  insert into public.citations (owner_id, message_id, number, source, note_id, quote)
    select v_owner, v_message, (s ->> 'number')::smallint, 'note', (s ->> 'noteId')::uuid, left(s ->> 'quote', 300)
      from jsonb_array_elements(p_sources) s;
  return jsonb_build_object('chatId', v_chat, 'messageId', v_message);
end $$;

create function public.save_web_answer(p_message_id uuid, p_answer text, p_sources jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  update public.messages set web_content = p_answer where id = p_message_id and owner_id = v_owner and role = 'assistant';
  if not found then raise exception 'Unknown answer' using errcode = '42501'; end if;
  delete from public.citations where message_id = p_message_id and source = 'web';
  insert into public.citations (owner_id, message_id, number, source, url, quote)
    select v_owner, p_message_id, (s ->> 'number')::smallint, 'web', s ->> 'url', left(s ->> 'title', 300)
      from jsonb_array_elements(p_sources) s;
end $$;

revoke execute on function private.split_passages, private.rebuild_passages, private.on_note_text, private.on_topic,
  private.refresh_centroid, private.assign_topics from public, anon, authenticated;
revoke execute on function public.set_note_topic, public.next_to_embed, public.save_embedding, public.related_notes,
  public.passages_for_ai, public.use_allowance, public.my_usage, public.save_exchange, public.save_web_answer from public, anon;
grant execute on function public.set_note_topic, public.next_to_embed, public.save_embedding, public.related_notes,
  public.passages_for_ai, public.use_allowance, public.my_usage, public.save_exchange, public.save_web_answer to authenticated;
-- related_notes runs as the caller and reads one number.
grant execute on function private.setting to authenticated;
