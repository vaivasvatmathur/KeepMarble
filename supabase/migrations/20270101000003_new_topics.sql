-- A topic that holds only its name sits further from its notes than one with examples,
-- so it gets its own limit. Measured in decision 0008.
insert into private.settings values ('new_topic_distance_per_1000', 190);
update private.settings set value = 10 where key = 'topic_margin_per_1000';

create or replace function private.assign_topics(p_owner uuid, p_note uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.note_topics nt using public.topics t
   where nt.owner_id = p_owner and t.id = nt.topic_id and not nt.set_by_user and not t.is_locked
     and (p_note is null or nt.note_id = p_note);
  insert into public.note_topics (note_id, topic_id, owner_id)
  with limits as materialized (
    select t.id, t.centroid, private.setting(case when exists (
        select 1 from public.note_topics x where x.topic_id = t.id and x.set_by_user) then 'topic_distance_per_1000' else 'new_topic_distance_per_1000' end) / 1000.0 as far
      from public.topics t where t.owner_id = p_owner and t.centroid is not null and not t.is_locked)
  select m.note_id, near.id, p_owner
    from (select c.note_id, extensions.avg(c.embedding) as v from public.note_chunks c join public.notes n on n.id = c.note_id
           where c.owner_id = p_owner and c.embedding is not null and not n.topic_chosen
             and (p_note is null or c.note_id = p_note)
             and not exists (select 1 from public.note_topics x where x.note_id = c.note_id)
           group by c.note_id) m
    cross join lateral (
      -- Room: how far inside the topic's own limit the note is.
      select (array_agg(d.id order by d.room desc, d.id))[1] as id, max(d.room) as room,
             (array_agg(d.room order by d.room desc, d.id))[2] as second
        from (select l.id, l.far - (l.centroid operator(extensions.<=>) m.v) as room from limits l) d) near
   where near.room > 0
     and (near.second is null or near.room - near.second >= private.setting('topic_margin_per_1000') / 1000.0);
end $$;
