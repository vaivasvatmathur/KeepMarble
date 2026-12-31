begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000000', 'a@example.test'), ('bbbbbbbb-0000-4000-8000-000000000000', 'b@example.test');
create function pg_temp.be(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.save(p_id text, p_title text, p_private boolean default false, p_deleted boolean default false) returns void language sql as $$
  select public.push_note(p_id::uuid, gen_random_uuid(), (select edit_id from public.notes where id = p_id::uuid), now(),
    jsonb_build_object('title', p_title, 'is_private', p_private, 'deleted_at', case when p_deleted then now() end)) $$;
create function pg_temp.titles(p_token text) returns text[] language sql as $$
  select array_agg(n ->> 'title' order by n ->> 'title') from jsonb_array_elements(public.shared_topic(p_token) -> 'notes') n $$;
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set B '''bbbbbbbb-0000-4000-8000-000000000000'''
\set T '''30000000-0000-4000-8000-000000000001'''

-- Limits a minute.
select pg_temp.be(:A);
select is((select count(*) from generate_series(1, 20) where public.allow_request('ask')), 12::bigint, 'twelve questions a minute');
select ok(public.allow_request('web'), 'another kind has its own count');
select throws_ok('select public.allow_request(''nonsense'')', null, null, 'an unknown kind is an error, not a free pass');
select pg_temp.be(:B);
select ok(public.allow_request('ask'), 'one person''s use never limits another');
set local role postgres;
update private.request_counts set started_at = now() - interval '61 seconds' where owner_id = :A;
select pg_temp.be(:A);
select ok(public.allow_request('ask'), 'and it opens again after a minute');

-- Sync pages: every change once, in order, notes and deletions together.
select pg_temp.save('10000000-0000-4000-8000-00000000000' || n, 'N' || n) from generate_series(1, 5) n;
select public.purge_note('10000000-0000-4000-8000-000000000002');
create temp table seen (kind text, id text);
do $$
declare v_after bigint := 0; v jsonb;
begin
  loop
    v := public.pull_notes(v_after, 2);
    insert into seen select 'note', x ->> 'title' from jsonb_array_elements(v -> 'notes') x;
    insert into seen select 'purged', x from jsonb_array_elements_text(v -> 'purged') x;
    exit when (v ->> 'revision')::bigint = v_after;
    v_after := (v ->> 'revision')::bigint;
  end loop;
end $$;
select results_eq('select kind, id from seen order by 1, 2', $$ values ('note', 'N1'), ('note', 'N3'), ('note', 'N4'), ('note', 'N5'), ('purged', '10000000-0000-4000-8000-000000000002') $$, 'pages of two miss nothing and repeat nothing');

-- Shared topics.
insert into public.topics (id, owner_id, name, colour) values (:T, :A, 'Trip', 'leaf');
select throws_ok(format('select public.create_share(%L, 7)', :T), 'KM003', null, 'an empty topic is not shared');
select pg_temp.save('10000000-0000-4000-8000-000000000003', 'N3', true);
select public.set_note_topic(('10000000-0000-4000-8000-00000000000' || n)::uuid, :T) from unnest(array[1, 3, 4]) n;
select throws_ok(format('select public.create_share(%L, 365)', :T), null, null, 'a link cannot last a year');
create temp table link as select public.create_share(:T, 7) as token;
grant select on link to anon, authenticated;
select is((select count(*) from public.share_links where to_jsonb(share_links.note_ids)::text like '%000000000003%'), 0::bigint, 'a private note is not on the list');
select pg_temp.be(:B);
select throws_ok(format('select public.create_share(%L, 7)', :T), '42501', null, 'B cannot share A''s topic');
set local role anon;
select is(pg_temp.titles((select token from link)), array['N1', 'N4'], 'a visitor sees the open notes only');
select is(public.shared_topic((select token from link)) ? 'owner_id', false, 'and not who owns them');
select is(public.shared_topic('guess'), null, 'a wrong link shows nothing');
select pg_temp.be(:A);
select public.set_note_topic('10000000-0000-4000-8000-000000000005', :T);
select is(pg_temp.titles((select token from link)), array['N1', 'N4'], 'a note added to the topic later is not shared by itself');
select pg_temp.save('10000000-0000-4000-8000-000000000001', 'N1', true);
select is(pg_temp.titles((select token from link)), array['N4'], 'a note made private leaves the page at once');
select pg_temp.save('10000000-0000-4000-8000-000000000004', 'N4', false, true);
select is(pg_temp.titles((select token from link)), null, 'and so does one in the bin');
set local role postgres;
update public.share_links set expires_at = now() - interval '1 second' where owner_id = :A;
select is(public.shared_topic((select token from link)), null, 'an old link shows nothing');
select is((select count(*) from public.share_links where owner_id = :A and position(convert_to((select token from link), 'UTF8') in token_hash) > 0), 0::bigint, 'the link itself is not stored');

-- Leaving.
insert into storage.objects (bucket_id, name) values ('attachments', :A || '/one');
select pg_temp.be(:A);
select throws_ok('select public.delete_account()', 'KM002', null, 'files must go first, so none is left behind');
set local role postgres;
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name = :A || '/one';
select pg_temp.save('20000000-0000-4000-8000-000000000001', 'B note') from pg_temp.be(:B);
select pg_temp.be(:A);
select lives_ok('select public.delete_account()', 'a person can delete everything');
set local role postgres;
create function pg_temp.left_of(p_owner text) returns text[] language plpgsql as $$
declare r record; hit boolean; found text[] := '{}';
begin
  for r in select table_schema s, table_name n from information_schema.columns where column_name = 'owner_id' and table_schema in ('public', 'private') loop
    execute format('select exists (select 1 from %I.%I where owner_id = %L)', r.s, r.n, p_owner) into hit;
    if hit then found := found || (r.s || '.' || r.n); end if;
  end loop;
  return found;
end $$;
select is(pg_temp.left_of(:A), '{}'::text[], 'no table keeps a row of theirs');
select is((select title from public.notes where owner_id = :B), 'B note', 'other people are untouched');
set local role anon;
select ok(public.is_up(), 'the health check works signed out');
select throws_ok('select public.delete_account()', '42501', null, 'signed-out visitors delete nothing');
set local role postgres;
select * from finish();
rollback;
