begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000000', 'a@example.test'), ('bbbbbbbb-0000-4000-8000-000000000000', 'b@example.test');
create function pg_temp.be(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
/** The desktop app: no session at all. */
create function pg_temp.desk() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.key_hash(p_key text) returns text language sql as $$ select encode(sha256(convert_to(p_key, 'UTF8')), 'hex') $$;
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set B '''bbbbbbbb-0000-4000-8000-000000000000'''
\set N '''11111111-0000-4000-8000-000000000001'''
\set P '''11111111-0000-4000-8000-000000000002'''
\set Q '''11111111-0000-4000-8000-000000000003'''
\set O '''11111111-0000-4000-8000-000000000004'''
\set D '''11111111-0000-4000-8000-000000000005'''
create temp table code (v jsonb); grant all on code to authenticated, anon;

select pg_temp.be(:A);
select public.push_note(:N, gen_random_uuid(), null, now(), '{"title":"Dentist","is_pinned":true}');
select public.push_note(:P, gen_random_uuid(), null, now(), '{"title":"Walnut secret","is_private":true}');
select public.push_note(:Q, gen_random_uuid(), null, now(), '{"title":"Quiet note"}');
select public.push_note(:D, gen_random_uuid(), null, now(), '{"title":"Marmalade","is_pinned":true}');
select public.save_reminder(gen_random_uuid(), :P, (now() at time zone 'UTC') + interval '1 hour', 'UTC', null, false, false);
select pg_temp.be(:B);
select public.push_note(:O, gen_random_uuid(), null, now(), '{"title":"Other person","is_pinned":true}');

-- Pairing
select pg_temp.desk();
select throws_ok('select public.start_pairing()', '42501', null, 'a code needs a signed-in person');
select throws_ok('select public.desktop_sync(''key-one'')', '42501', null, 'an unknown key opens nothing');
select pg_temp.be(:A);
insert into code select public.start_pairing();
select matches((select v ->> 'code' from code), '^[A-HJ-NP-Z2-9]{8}$', 'the code is short and has no look-alikes');
select pg_temp.desk();
select is(public.claim_pairing('AAAAAAAA', pg_temp.key_hash('key-one'), 'PC'), false, 'a wrong code is refused');
select is((select public.claim_pairing(lower(substr(v ->> 'code', 1, 4)) || '-' || substr(v ->> 'code', 5), pg_temp.key_hash('key-one'), 'Desk PC') from code), true, 'small letters and a dash are fine');
select is((select public.claim_pairing(v ->> 'code', pg_temp.key_hash('key-two'), 'Thief') from code), false, 'a code works once');
select throws_ok('select public.desktop_sync(''key-one'')', '42501', null, 'the key does nothing before it is confirmed');
select pg_temp.be(:B);
select is(public.pairing_state(), null, 'nobody else sees the waiting computer');
select is(public.confirm_pairing(true), null, 'nobody else can confirm it');
select pg_temp.be(:A);
select is(public.pairing_state() ->> 'device', 'Desk PC', 'the web app shows which computer asks');
select isnt(public.confirm_pairing(true), null, 'confirmed');
select pg_temp.desk();
select lives_ok('select public.desktop_sync(''key-one'')', 'now the key works');

select pg_temp.be(:A);
delete from code; insert into code select public.start_pairing();
reset role; update private.pairings set expires_at = now() - interval '1 second';
select pg_temp.desk();
select is((select public.claim_pairing(v ->> 'code', pg_temp.key_hash('key-late'), 'PC') from code), false, 'after five minutes the code has ended');
select pg_temp.be(:A);
delete from code; insert into code select public.start_pairing();
select pg_temp.desk();
select public.claim_pairing(v ->> 'code', pg_temp.key_hash('key-no'), 'PC') from code;
select pg_temp.be(:A);
select is(public.confirm_pairing(false), null, 'refused');
select pg_temp.desk();
select throws_ok('select public.desktop_sync(''key-no'')', '42501', null, 'a refused computer stays out');

-- What the widget gets
create temp table got (v jsonb); grant all on got to anon;
insert into got select public.desktop_sync('key-one');
select is((select array_agg(n ->> 'title' order by n ->> 'title') from got, jsonb_array_elements(v -> 'notes') n), array['Dentist', 'Marmalade', 'Walnut secret'], 'pins and notes with a reminder, and nothing else');
select is((select (n ->> 'is_private')::boolean from got, jsonb_array_elements(v -> 'notes') n where n ->> 'title' = 'Walnut secret'), true, 'a private note says so');
select is((select r ->> 'title' from got, jsonb_array_elements(v -> 'reminders') r), 'You have a reminder', 'and its reminder does not say what it is about');
select throws_ok('select * from public.notes', '42501', null, 'the key does not open the tables');

select is((select jsonb_array_length(r -> 'times') from got, jsonb_array_elements(v -> 'reminders') r), 1, 'a single reminder rings once');

-- Saving
select is(public.desktop_capture('key-one', '11111111-0000-4000-8000-000000000009', '99999999-0000-4000-8000-000000000001', now(), '{"title":"Milk","owner_id":"bbbbbbbb-0000-4000-8000-000000000000","is_pinned":true}'), 'applied', 'a note is saved');
select is(public.desktop_capture('key-one', '11111111-0000-4000-8000-000000000009', '99999999-0000-4000-8000-000000000001', now(), '{"title":"Milk"}'), 'repeated', 'sent twice, it is saved once');
select is(public.desktop_capture('key-one', :N, gen_random_uuid(), now(), '{"title":"Changed"}'), 'exists', 'it cannot change a note that exists');
select is(public.desktop_capture('key-one', :O, gen_random_uuid(), now(), '{"title":"Changed"}'), 'exists', 'nor someone else''s');
select throws_ok('select public.desktop_capture(''key-one'', gen_random_uuid(), gen_random_uuid(), now(), ''{}'')', '22023', null, 'an empty note is refused');
reset role;
select is((select owner_id::text || ' ' || title || ' ' || is_pinned from public.notes where id = '11111111-0000-4000-8000-000000000009'), 'aaaaaaaa-0000-4000-8000-000000000000 Milk false', 'it belongs to the owner of the key, whatever the message said');

-- Reminders answered on the computer
update public.reminders set next_fire_at = null, fired_at = now() - interval '1 minute' where note_id = :P;
select pg_temp.desk();
select lives_ok(format('select public.desktop_answer(''key-one'', %L, now())', (select r ->> 'id' from got, jsonb_array_elements(v -> 'reminders') r)), 'done');
reset role;
select is((select status from public.reminders where note_id = :P), 'done', 'the web app knows it is done');

-- Deleted for good
select pg_temp.be(:A);
select public.purge_note(:D);
select pg_temp.desk();
select ok(public.desktop_sync('key-one')::text not like '%Marmalade%', 'a note deleted for good is gone from the widget');

-- Disconnecting
select pg_temp.be(:B);
select public.remove_desktop_device(id) from public.devices;
select pg_temp.desk();
select lives_ok('select public.desktop_sync(''key-one'')', 'someone else cannot disconnect it');
select pg_temp.be(:A);
select public.remove_desktop_device(id) from public.devices where kind = 'desktop';
select pg_temp.desk();
select throws_ok('select public.desktop_sync(''key-one'')', '42501', null, 'a disconnected computer is out at once');
select * from finish();
rollback;
