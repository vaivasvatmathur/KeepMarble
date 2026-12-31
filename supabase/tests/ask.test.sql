begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000000', 'a@example.test'), ('bbbbbbbb-0000-4000-8000-000000000000', 'b@example.test');
create function pg_temp.be(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set B '''bbbbbbbb-0000-4000-8000-000000000000'''
create function pg_temp.vec(p_at integer) returns extensions.halfvec language sql as $$
  select ('[' || string_agg(case when i = p_at then '1' else '0.01' end, ',') || ']')::extensions.halfvec(384) from generate_series(1, 384) i $$;
create function pg_temp.save(p_id text, p_title text, p_body text, p_private boolean default false) returns void language sql as $$
  select public.push_note(p_id::uuid, gen_random_uuid(), (select edit_id from public.notes where id = p_id::uuid), now(),
    jsonb_build_object('title', p_title, 'body_text', p_body, 'is_private', p_private)) $$;
\set OPEN '''10000000-0000-4000-8000-000000000001'''
\set SECRET '''10000000-0000-4000-8000-000000000002'''
\set BINNED '''10000000-0000-4000-8000-000000000003'''
\set OTHER '''20000000-0000-4000-8000-000000000001'''

-- Splitting: every word is kept, and neighbours share 40.
select is((select count(*) from private.split_passages('')), 1::bigint, 'an empty note has one passage, so its title counts');
select is((select count(*) from private.split_passages(repeat('w ', 200))), 1::bigint, '200 words fit in one');
select is((select array_agg(array_length(string_to_array(passage, ' '), 1) order by n) from private.split_passages(repeat('w ', 201))), array[200, 41], '201 words make two that share 40');
select is((select count(*) from private.split_passages(repeat('w ', 100000))), 40::bigint, 'a huge note is capped');
set local statement_timeout = '2s';
select lives_ok($$ select count(*) from private.split_passages(repeat('w ', 100000)) $$, 'and does not hold the database up');
set local statement_timeout = 0;

select pg_temp.be(:B);
select pg_temp.save(:OTHER, 'Zebra plans of B', 'zebra');
select pg_temp.be(:A);
select pg_temp.save(:OPEN, 'Zebra crossing', 'zebra open words');
select pg_temp.save(:SECRET, 'Zebra secret', 'zebra hidden words', true);
select pg_temp.save(:BINNED, 'Zebra old', 'zebra binned words');
set local role postgres;
update public.notes set deleted_at = now() where id = :BINNED;
select pg_temp.be(:A);

-- The queue belongs to its owner.
select is((select count(*) from public.next_to_embed()), 2::bigint, 'two texts at a time');
set local role postgres;
update public.note_chunks set embedding = pg_temp.vec(1);
select pg_temp.be(:A);
select results_eq(format('select distinct note_id from public.passages_for_ai(''zebra'', %L)', pg_temp.vec(1)), format('values (%L::uuid)', :OPEN),
  'AI gets only the open note: not the private, binned or other person''s');
select results_eq('select distinct note_id from public.passages_for_ai(''zebra words'')', format('values (%L::uuid)', :OPEN), 'the same with words only');
select is((select count(*) from public.passages_for_ai('!!! & | ('' :*')), 0::bigint, 'odd characters are not an error');

-- Made private later: gone from AI, and answers that used it are cleared.
select lives_ok(format('select public.save_exchange(null, ''q'', ''zebra open words [1]'', ''[{"number":1,"noteId":"%s","quote":"zebra"}]'')', :OPEN), 'an answer is saved');
select throws_ok(format('select public.save_exchange(null, ''q'', ''x'', ''[{"number":1,"noteId":"%s"}]'')', :SECRET), '42501', null, 'an answer cannot cite a private note');
select throws_ok(format('select public.save_exchange(null, ''q'', ''x'', ''[{"number":1,"noteId":"%s"}]'')', :OTHER), null, null, 'nor another person''s note');
select is((select count(*) from public.messages), 2::bigint, 'a refused answer leaves nothing behind');
select lives_ok(format('select public.save_web_answer(%L, ''web'', ''[{"number":1,"url":"https://a.test","title":"T"}]'')', (select id from public.messages where owner_id = 'aaaaaaaa-0000-4000-8000-000000000000' and role = 'assistant')), 'a web part is kept apart');
select is((select content from public.messages where owner_id = 'aaaaaaaa-0000-4000-8000-000000000000' and web_content = 'web'), 'zebra open words [1]', 'the notes part is unchanged');
select pg_temp.save(:OPEN, 'Zebra crossing', 'zebra open words', true);
select is((select count(*) from public.passages_for_ai('zebra')), 0::bigint, 'a note made private leaves AI at once');
select is((select content from public.messages where owner_id = 'aaaaaaaa-0000-4000-8000-000000000000' and role = 'assistant'), '', 'and answers that used it are cleared');

-- Topics.
select pg_temp.save(:OPEN, 'Zebra crossing', 'zebra open words', false);
insert into public.topics (id, owner_id, name, colour) values ('30000000-0000-4000-8000-000000000001', :A, ' Animals ', 'leaf'), ('30000000-0000-4000-8000-000000000002', :A, 'Money', 'amber');
select is((select name from public.topics where owner_id = 'aaaaaaaa-0000-4000-8000-000000000000' and colour = 'leaf'), 'Animals', 'names are trimmed');
select throws_ok(format('insert into public.topics (owner_id, name, colour) values (%L, ''animals'', ''plum'')', :A), '23505', null, 'one topic for each name');
select public.save_embedding('topic', '30000000-0000-4000-8000-000000000001', pg_temp.vec(1));
select public.save_embedding('topic', '30000000-0000-4000-8000-000000000002', pg_temp.vec(9));
select is((select topic_id from public.note_topics where note_id = :SECRET), '30000000-0000-4000-8000-000000000001'::uuid, 'a close note joins the topic');
select public.set_note_topic(:SECRET, null);
select public.save_embedding('topic', '30000000-0000-4000-8000-000000000001', pg_temp.vec(1));
select is((select count(*) from public.note_topics where note_id = :SECRET), 0::bigint, 'a note the person cleared stays clear');
select public.set_note_topic(:SECRET, '30000000-0000-4000-8000-000000000002');
select is((select topic_id from public.note_topics where note_id = :SECRET), '30000000-0000-4000-8000-000000000002'::uuid, 'the person''s choice wins');
select pg_temp.be(:B);
select throws_ok(format('select public.set_note_topic(%L, null)', :SECRET), '42501', null, 'B cannot sort A''s note');
select lives_ok(format('select public.save_embedding(''topic'', %L, %L)', '30000000-0000-4000-8000-000000000001', pg_temp.vec(5)), 'a wrong owner is ignored');
select is((select count(*) from public.related_notes(:SECRET)), 0::bigint, 'B learns nothing about notes related to A''s');
select is((select count(*) from public.my_usage()), 2::bigint, 'B sees two counters');
select ok(public.use_allowance('ai_answers'), 'one answer is allowed');
select is((select used from public.my_usage() where kind = 'ai_answers'), 1, 'and counted');
set local role postgres;
insert into public.chats (id, owner_id) values ('40000000-0000-4000-8000-000000000001', :A);
select pg_temp.be(:B);
select throws_ok('select public.save_exchange(''40000000-0000-4000-8000-000000000001'', ''q'', ''x'', ''[]'')', '23503', null, 'B cannot write into A''s thread');
set local role postgres;
select is((select name_embedding from public.topics where owner_id = 'aaaaaaaa-0000-4000-8000-000000000000' and colour = 'leaf'), pg_temp.vec(1), 'A''s topic did not change');
set local role anon;
select throws_ok('select * from public.passages_for_ai(''zebra'')', '42501', null, 'signed-out visitors get no passages');
set local role postgres;
select * from finish();
rollback;
