begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000000', 'a@example.test');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000000","role":"authenticated"}', true);
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set N '''11111111-0000-4000-8000-000000000000'''
\set E1 '''e0000000-0000-4000-8000-000000000001'''
\set E2 '''e0000000-0000-4000-8000-000000000002'''
\set E3 '''e0000000-0000-4000-8000-000000000003'''
\set E4 '''e0000000-0000-4000-8000-000000000004'''
set local role authenticated;

select is(public.push_note(:N, :E1, null, now() - interval '9 min', '{"title":"walnut bread"}') ->> 'status', 'applied', 'saves a note');
select is(public.push_note(:N, :E1, null, now() - interval '9 min', '{"title":"other"}') ->> 'status', 'repeated', 'a repeat changes nothing');
select is(public.push_note(:N, :E2, :E1, now() - interval '5 min', '{"title":"walnut bread, laptop"}') ->> 'status', 'applied', 'a follow-up applies');
select is(public.push_note(:N, :E3, :E1, now() - interval '7 min', '{"title":"walnut phone","is_private":true}') ->> 'status', 'conflict_lost', 'the earlier conflicting edit loses');
select is((select title from public.notes), 'walnut bread, laptop', 'the later text stays');
select ok((select is_private from public.notes), 'a conflict never makes a private note public');
select is((select content ->> 'title' from public.note_versions), 'walnut phone', 'the losing side is kept');
select is(public.push_note(:N, :E4, :E3, now() - interval '1 min', '{"title":"walnut final"}') ->> 'status', 'conflict_won', 'continuing the losing side later wins');
select is((select array_agg(content ->> 'title') from public.note_versions), array['walnut bread, laptop'], 'only the open conflict is kept');
select is(jsonb_array_length(public.pull_notes(0) -> 'notes'), 1, 'pull returns the note once');
select is((select count(*) from public.search_notes('walnut')), 1::bigint, 'search finds a private note');
select lives_ok($$ select public.push_note(gen_random_uuid(), gen_random_uuid(), null, now() + interval '9 years', '{"title":"fast clock"}') $$, 'a fast clock is accepted');
select ok((select updated_at < now() + interval '3 min' from public.notes where title = 'fast clock'), 'but limited');

-- Private notes cannot be cited or briefed, and hiding a note clears earlier answers.
set local role postgres;
insert into public.chats (id, owner_id) values (:E1, :A);
insert into public.messages (id, owner_id, chat_id, role, content) values (:E1, :A, :E1, 'assistant', 'You baked walnut bread');
select throws_ok(format('insert into public.citations (owner_id, message_id, number, source, note_id) values (%L, %L, 1, ''note'', %L)', :A, :E1, :N), '42501', null, 'a private note cannot be cited');
insert into public.briefs (id, owner_id, local_date) values (:E1, :A, current_date);
select throws_ok(format('insert into public.brief_items (owner_id, brief_id, kind, reason_note_id) values (%L, %L, ''forgotten'', %L)', :A, :E1, :N), '42501', null, 'a private note cannot be in a brief');
select is((select count(*) from private.shareable_notes where id = :N), 0::bigint, 'a private note is not shareable');
update public.notes set is_private = false where id = :N;
insert into public.citations (owner_id, message_id, number, source, note_id) values (:A, :E1, 1, 'note', :N);
update public.notes set is_private = true where id = :N;
select is((select content from public.messages where owner_id = :A), '', 'hiding a note clears answers that used it');
select is((select count(*) from public.citations where owner_id = :A), 0::bigint, 'and its citations');

-- Permanent deletion leaves no copy of the words anywhere in the database.
update public.notes set is_private = false where id = :N;
update public.messages set content = 'walnut again' where id = :E1;
insert into public.citations (owner_id, message_id, number, source, note_id, quote) values (:A, :E1, 1, 'note', :N, 'walnut');
insert into public.note_chunks (owner_id, note_id, position, text) values (:A, :N, 1, 'walnut chunk');
set local role authenticated;
select lives_ok(format('select public.purge_note(%L)', :N), 'purges');
set local role postgres;
create function pg_temp.tables_with(p_word text) returns text[] language plpgsql as $$
declare r record; hit boolean; found text[] := '{}';
begin
  for r in select schemaname s, tablename n from pg_tables where schemaname in ('public', 'private') loop
    execute format('select exists (select 1 from %I.%I x where x::text ilike %L)', r.s, r.n, '%' || p_word || '%') into hit;
    if hit then found := found || (r.s || '.' || r.n); end if;
  end loop;
  return found;
end $$;
select is(pg_temp.tables_with('walnut'), '{}'::text[], 'the deleted word is in no table');
select is(pg_temp.tables_with('fast clock'), array['public.notes'], 'and that check can find a word that exists');
set local role authenticated;
select is(public.pull_notes(0) -> 'purged', format('["%s"]', :N)::jsonb, 'other devices are told');
select is(public.push_note(:N, gen_random_uuid(), :E4, now(), '{"title":"walnut"}') ->> 'status', 'purged', 'a late edit does not bring it back');

-- Limits.
set local role postgres;
update private.settings set value = 1 where key = 'max_notes';
set local role authenticated;
select throws_ok($$ select public.push_note(gen_random_uuid(), gen_random_uuid(), null, now(), '{}') $$, 'KM001', null, 'the note limit holds');
select throws_ok(format('select public.consume_usage(%L, ''ai_answers'')', :A), '42501', null, 'the browser cannot touch usage');
set local role postgres;
select is((select count(*) from generate_series(1, 15) where public.consume_usage(:A, 'ai_answers')), 10::bigint, 'ten answers a day');
-- Two more than anyone has used today, so other rows in the database do not matter.
update private.settings set value = 2 + (select coalesce(sum(count), 0) from public.usage_daily where kind = 'web_lookups' and day = (now() at time zone 'UTC')::date)
 where key = 'app_web_lookups_per_day';
select is((select count(*) from generate_series(1, 5) where public.consume_usage(:A, 'web_lookups')), 2::bigint, 'the app-wide cap holds too');
select * from finish();
rollback;
