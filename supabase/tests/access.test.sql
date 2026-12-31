begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Two people. A owns one row in every table; B must see and change none of it.
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000000', 'a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000000', 'b@example.test');

create function pg_temp.be(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set B '''bbbbbbbb-0000-4000-8000-000000000000'''
\set N '''11111111-0000-4000-8000-000000000000'''
\set X '''22222222-0000-4000-8000-000000000000'''

insert into public.notes (id, owner_id, title, edit_id, revision, updated_at) values (:N, :A, 'A note', gen_random_uuid(), 1, now());
insert into public.note_tombstones values (gen_random_uuid(), :A, 2);
insert into public.note_versions (owner_id, note_id, edit_id, content, edited_at) values (:A, :N, gen_random_uuid(), '{}', now());
-- Saving the note made its passage.
insert into public.topics (id, owner_id, name, colour) values (:X, :A, 'Garden', 'leaf');
insert into public.note_topics values (:N, :X, :A);
insert into public.attachments (owner_id, note_id, storage_path, bytes, mime) values (:A, :N, :A || '/f', 1, 'image/png');
insert into public.reminders (id, owner_id, note_id, local_time, timezone) values (:X, :A, :N, now(), 'UTC');
insert into public.reminder_deliveries (owner_id, reminder_id, occurrence_at, channel) values (:A, :X, now(), 'push');
insert into public.expiry_rules (note_id, owner_id, mode) values (:N, :A, 'after_done');
insert into public.chats (id, owner_id) values (:X, :A);
insert into public.messages (id, owner_id, chat_id, role, content) values (:X, :A, :X, 'assistant', 'answer');
insert into public.citations (owner_id, message_id, number, source, note_id) values (:A, :X, 1, 'note', :N);
insert into public.briefs (id, owner_id, local_date) values (:X, :A, current_date);
insert into public.brief_items (owner_id, brief_id, kind, reason_note_id) values (:A, :X, 'forgotten', :N);
insert into public.devices (owner_id, kind) values (:A, 'desktop');
insert into public.usage_daily values (:A, current_date, 'ai_answers', 1);
insert into public.ai_keys values (:A, 'groq', '\x00', '\x00');
insert into public.share_links (owner_id, topic_id, token_hash, expires_at) values (:A, :X, '\x01', now());

-- Tables are found from the catalogue, so a new table cannot be forgotten.
create temp table t as select c.relname::text as name from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'feed_items';
grant select on t to authenticated;

create function pg_temp.rows_of_a(p_table text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I where owner_id = %L', p_table, 'aaaaaaaa-0000-4000-8000-000000000000') into n;
  return n;
end $$;
-- Rows changed. A refusal counts as none; any other error got past the rules, so it counts as one.
create function pg_temp.try(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql; get diagnostics n = row_count; return n;
exception when insufficient_privilege then return 0; when others then return 1;
end $$;

select has_column('public', name, 'owner_id', name || ' has owner_id') from t;
select ok((select relrowsecurity from pg_class where oid = ('public.' || name)::regclass), name || ' has row security') from t;
select is((select count(distinct cmd) from pg_policies where schemaname = 'public' and tablename = name and cmd <> 'ALL'),
  4::bigint, name || ' has four policies') from t;
select cmp_ok(pg_temp.rows_of_a(name), '>=', 1::bigint, name || ' is seeded') from t;

-- First with the real grants, then with every action granted, so the policies are tested alone.
create function pg_temp.attack(p_label text) returns setof text language plpgsql as $$
declare r record; v_sql text;
begin
  perform pg_temp.be('bbbbbbbb-0000-4000-8000-000000000000');
  for r in select name from t order by name loop
    return next is(pg_temp.try(format('select 1 from public.%I', r.name) || case r.name when 'profiles' then ' where owner_id <> auth.uid()' else '' end),
      0::bigint, p_label || ': B reads nothing in ' || r.name);
    return next is(pg_temp.try(format('update public.%I set owner_id = owner_id where owner_id = %L', r.name, 'aaaaaaaa-0000-4000-8000-000000000000')),
      0::bigint, p_label || ': B updates nothing in ' || r.name);
    return next is(pg_temp.try(format('delete from public.%I where owner_id = %L', r.name, 'aaaaaaaa-0000-4000-8000-000000000000')),
      0::bigint, p_label || ': B deletes nothing in ' || r.name);
    -- These have generated columns, so they need their columns named.
    v_sql := case r.name
      when 'notes' then $q$insert into public.notes (id, owner_id, edit_id, revision, updated_at)
        values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000000', gen_random_uuid(), 9, now())$q$
      when 'note_chunks' then $q$insert into public.note_chunks (owner_id, note_id, position, text)
        values ('aaaaaaaa-0000-4000-8000-000000000000', '11111111-0000-4000-8000-000000000000', 9, 'x')$q$
      when 'reminders' then $q$insert into public.reminders (owner_id, note_id, local_time, timezone)
        values ('aaaaaaaa-0000-4000-8000-000000000000', '11111111-0000-4000-8000-000000000000', now(), 'UTC')$q$
      else format('insert into public.%1$I select * from jsonb_populate_record(null::public.%1$I, %2$L)',
        r.name, '{"owner_id": "aaaaaaaa-0000-4000-8000-000000000000"}') end;
    return next is(pg_temp.try(v_sql), 0::bigint, p_label || ': B inserts nothing for A in ' || r.name);
  end loop;
  perform set_config('role', 'postgres', true);
end $$;
select * from pg_temp.attack('real grants');
grant all on all tables in schema public to authenticated;
select * from pg_temp.attack('policies alone');
select is(pg_temp.rows_of_a(name), 1::bigint, name || ' is untouched') from t;

-- Even with every grant, B cannot hang a row on A's note.
select pg_temp.be(:B);
select throws_ok(format('insert into public.reminders (owner_id, note_id, local_time, timezone) values (%L, %L, now(), ''UTC'')', :B, :N),
  '23503', null, 'B cannot attach a reminder to A''s note');
select throws_ok(format('select public.push_note(%L, gen_random_uuid(), null, now(), ''{"title":"mine"}'')', :N),
  '42501', null, 'B cannot overwrite A''s note through push_note');
select is(public.purge_note(:N), '{}'::text[], 'B cannot purge A''s note');
select is(public.pull_notes(0) -> 'notes', '[]'::jsonb, 'B pulls nothing of A''s');
select is((select count(*) from public.search_notes('note')), 0::bigint, 'B finds nothing of A''s');
set local role anon;
select throws_ok('select * from public.notes', '42501', null, 'signed-out visitors read no notes');
set local role postgres;
select is((select title from public.notes where id = :N), 'A note', 'A''s note is unchanged');

select * from finish();
rollback;
