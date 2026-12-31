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
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set B '''bbbbbbbb-0000-4000-8000-000000000000'''
\set N '''11111111-0000-4000-8000-000000000001'''
\set P '''11111111-0000-4000-8000-000000000002'''
\set R '''33333333-0000-4000-8000-000000000001'''
\set R2 '''33333333-0000-4000-8000-000000000002'''
create temp table saved as select '{"endpoint":"https://fcm.googleapis.com/fcm/send/abc","keys":{"p256dh":"BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM","auth":"tBHItJI5svbpez7KI4CCXg"}}'::jsonb as s;
grant select on saved to authenticated;
-- The keys the sender needs. Rolled back with the rest.
delete from vault.secrets where name in ('dispatch_secret', 'dispatch_url', 'vapid_public', 'vapid_private', 'vapid_subject');
select vault.create_secret('right', 'dispatch_secret');
-- Other people's waiting work on this PC is not part of these tests.
update public.reminder_deliveries set status = 'cancelled' where status = 'pending';
delete from public.reminders;
delete from public.expiry_rules;
delete from private.file_deletions;

-- The schedule
select is((select count(*) from cron.job where command ~ 'private\.(fire_due|expire_due)\(\); select private\.wake_dispatcher\(\)$' and schedule = '* * * * *'), 2::bigint, 'the sender is woken after the work is recorded');
select is((select count(*) from cron.job where command ~ '^select private\.wake_dispatcher'), 0::bigint, 'and never beside it');

select pg_temp.be(:A);
select lives_ok(format('select public.push_note(%L, gen_random_uuid(), null, now(), ''{"title":"Dentist"}'')', :N), 'a note');
select lives_ok(format('select public.push_note(%L, gen_random_uuid(), null, now(), ''{"title":"Walnut secret","is_private":true}'')', :P), 'a private note');
select lives_ok('select public.save_push_device(s, ''Edge'') from saved', 'a browser asks for notifications');
select lives_ok('select public.save_push_device(s, ''Edge'') from saved', 'twice is one device');
select is((select count(*) from public.devices), 1::bigint, 'one device');
select throws_ok($$ select public.save_push_device(jsonb_set(s, '{endpoint}', '"https://169.254.169.254/latest"'), 'x') from saved $$, '22023', null, 'an address that is not a push service is refused');
select throws_ok($$ select public.save_push_device(jsonb_set(s, '{endpoint}', '"https://evil.example/https://fcm.googleapis.com/"'), 'x') from saved $$, '22023', null, 'also when it hides a real one inside');
select throws_ok($$ select public.save_push_device(jsonb_set(s, '{endpoint}', '"https://fcm.googleapis.com.evil.example/"'), 'x') from saved $$, '22023', null, 'and one that only starts like it');

-- Saving
select throws_ok(format('insert into public.reminders (owner_id, note_id, local_time, timezone) values (%L, %L, now(), ''UTC'')', :A, :N), '42501', null, 'reminders are written only through the function');
select throws_ok(format('select public.save_reminder(%L, %L, ''2027-01-01 09:00'', ''Mars/Base'', null, false, false)', :R, :N), '22023', null, 'an unknown time zone is refused');
select throws_ok(format('select public.save_reminder(%L, %L, ''2027-01-01 09:00'', ''UTC'', ''FREQ=SECONDLY'', false, false)', :R, :N), '23514', null, 'an unknown repeat is refused');
select public.save_reminder(:R, :N, (now() at time zone 'UTC' - interval '1 minute')::timestamp, 'UTC', null, false, true);
select public.save_reminder(:R2, :P, (now() at time zone 'UTC' - interval '1 minute')::timestamp, 'UTC', 'FREQ=DAILY', true, false);
select cmp_ok((select next_fire_at from public.reminders where id = :R), '<', now(), 'a time that has just passed is still due');
select cmp_ok((select next_fire_at from public.reminders where id = :R2), '>', now(), 'a repeat goes on to its next time');
set local role postgres;
update public.reminders set next_fire_at = now() - interval '1 minute' where id = :R2;

-- Firing
select private.fire_due();
select results_eq('select channel ~ ''^push'', status, count(*) from public.reminder_deliveries where owner_id = ''aaaaaaaa-0000-4000-8000-000000000000'' group by 1, 2 order by 1',
  $$ values (false, 'sent', 2::bigint), (true, 'pending', 2::bigint) $$, 'each occurrence is recorded and queued');
select private.fire_due();
select is((select count(*) from public.reminder_deliveries where owner_id = :A), 4::bigint, 'and only once');
select is((select next_fire_at from public.reminders where id = :R), null, 'a single reminder does not come back');
select cmp_ok((select next_fire_at from public.reminders where id = :R2), '>', now(), 'a repeat is set again');

-- Sending
set local role anon;
select throws_ok($$ select public.claim_deliveries('wrong') $$, '42501', null, 'a stranger gets no work');
select throws_ok($$ select public.claim_deliveries(null) $$, '42501', null, 'nor without a secret');
set local role postgres;
create temp table work as select x.* from jsonb_array_elements(public.claim_deliveries('right') -> 'deliveries') j, jsonb_to_record(j) as x(id uuid, subscription jsonb, payload jsonb, urgent boolean);
select results_eq('select payload ->> ''title'', payload ->> ''body'' from work order by 1', $$ values ('Dentist', 'Your reminder'), ('You have a reminder', '') $$, 'a private note says only that there is a reminder');
select ok(not exists (select 1 from work where payload::text ilike '%walnut%'), 'its words are nowhere in the message');
select is(jsonb_array_length(public.claim_deliveries('right') -> 'deliveries'), 0, 'work is handed out once');
update public.reminder_deliveries set next_attempt_at = now() where status = 'pending';
select is(jsonb_array_length(public.claim_deliveries('right') -> 'deliveries'), 2, 'if the sender died, it is handed out again');
select public.finish_deliveries('right', jsonb_agg(jsonb_build_object('id', id, 'status', 500))) from work;
select results_eq($$ select status, attempts, next_attempt_at - now() from public.reminder_deliveries where id in (select id from work) $$, $$ values ('pending', 1::smallint, interval '1 minute'), ('pending', 1::smallint, interval '1 minute') $$, 'a failure waits a minute');
select public.finish_deliveries('right', jsonb_agg(jsonb_build_object('id', id, 'status', 0))) from work;
select is((select max(next_attempt_at) - now() from public.reminder_deliveries where id in (select id from work)), interval '5 minutes', 'then five');
select public.finish_deliveries('right', jsonb_agg(jsonb_build_object('id', id, 'status', 429))) from work;
select is((select max(next_attempt_at) - now() from public.reminder_deliveries where id in (select id from work)), interval '30 minutes', 'then thirty');
select public.finish_deliveries('right', jsonb_agg(jsonb_build_object('id', id, 'status', 500))) from work;
select is((select count(*) from public.reminder_deliveries where id in (select id from work) and status = 'failed'), 2::bigint, 'then it stops');

-- No answer: at most three nudges
select is((select nudge_at from public.reminders where id = :R), now() + interval '1 hour', 'a nudge is planned');
do $$ begin for i in 1..5 loop update public.reminders set nudge_at = now() where nudge_at is not null; perform private.fire_due(); end loop; end $$;
select results_eq($$ select nudge_count, nudge_at from public.reminders where id = '33333333-0000-4000-8000-000000000001' $$, $$ values (3::smallint, null::timestamptz) $$, 'three nudges, then silence');
select is((select count(*) from public.reminder_deliveries where reminder_id = :R), 2::bigint, 'and no second row for the occurrence');
select is((select count(*) from public.reminder_deliveries where reminder_id = :R and status = 'pending'), 1::bigint, 'a nudge is sent again');

-- Answering
select pg_temp.be(:B);
select public.answer_reminder(:R, now());
select throws_ok(format('select public.set_expiry(%L, ''on_date'', now(), null, true)', :N), '42501', null, 'B cannot set a deletion rule on A''s note');
select throws_ok(format('select public.save_reminder(gen_random_uuid(), %L, now()::timestamp, ''UTC'', null, false, false)', :N), '42501', null, 'nor a reminder');
select throws_ok(format('select public.open_note(%L)', :N), '42501', null, 'nor open it');
select pg_temp.be(:A);
select is((select status from public.reminders where id = :R), 'active', 'B''s answer changed nothing');
select public.set_expiry(:N, 'after_done', null, null, false);
select public.answer_reminder(:R, (select fired_at from public.reminders where id = :R) - interval '1 day');
select isnt((select fired_at from public.reminders where id = :R), null, 'an answer to an older occurrence does nothing');
select public.answer_reminder(:R, (select fired_at from public.reminders where id = :R), now() + interval '10 minutes');
select results_eq($$ select fired_at, snooze_at, status from public.reminders where id = '33333333-0000-4000-8000-000000000001' $$, $$ values (null::timestamptz, now() + interval '10 minutes', 'active') $$, 'snoozed');
select is((select count(*) from public.reminder_deliveries where reminder_id = :R and status = 'pending'), 0::bigint, 'nothing more is sent for it');
set local role postgres;
update public.reminders set snooze_at = now() - interval '1 second' where id = :R;
select private.fire_due();
select pg_temp.be(:A);
select isnt((select fired_at from public.reminders where id = :R), null, 'it comes back');
select public.answer_reminder(:R, (select fired_at from public.reminders where id = :R));
select is((select status from public.reminders where id = :R), 'done', 'done');
select results_eq($$ select delete_at, warned_at from public.expiry_rules where note_id = '11111111-0000-4000-8000-000000000001' $$, $$ values (now() + interval '1 day', now()) $$, 'and its note goes a day later');
select public.answer_reminder(:R2, now());
select results_eq($$ select status, fired_at from public.reminders where id = '33333333-0000-4000-8000-000000000002' $$, $$ values ('active', null::timestamptz) $$, 'a repeat stays');
select public.save_reminder(:R2, :P, '2027-06-01 09:00', 'UTC', 'FREQ=DAILY', true, false);
select public.answer_reminder(:R2, '2027-06-01 09:00Z');
select is((select next_fire_at from public.reminders where id = :R2), '2027-06-02 09:00Z', 'an answer just before the scheduler counts for that occurrence');

-- Quiet hours
set local role postgres;
update public.profiles set quiet_start = '22:00', quiet_end = '07:00', timezone = 'Asia/Kolkata' where owner_id = :A;
select is(private.after_quiet(:A, '2027-01-01 17:00Z'), '2027-01-02 01:30Z', 'late evening waits for the morning');
select is(private.after_quiet(:A, '2027-01-01 20:00Z'), '2027-01-02 01:30Z', 'so does the night');
select is(private.after_quiet(:A, '2027-01-02 01:30Z'), '2027-01-02 01:30Z', 'at the end it rings');
select is(private.after_quiet(:A, '2027-01-01 10:00Z'), '2027-01-01 10:00Z', 'by day it rings');
update public.profiles set quiet_start = '12:00', quiet_end = '14:00' where owner_id = :A;
select is(private.after_quiet(:A, '2027-01-01 07:00Z'), '2027-01-01 08:30Z', 'quiet hours in one day work too');
update public.profiles set quiet_start = '00:00', quiet_end = '23:59:59', timezone = 'UTC' where owner_id = :A;
update public.reminders set next_fire_at = now() where id = :R2;
select pg_temp.be(:A);
select public.save_reminder(:R, :N, now()::timestamp, 'UTC', null, false, false);
set local role postgres;
select private.fire_due();
select results_eq($$ select r.is_urgent, d.next_attempt_at = now() from public.reminder_deliveries d join public.reminders r on r.id = d.reminder_id where d.status = 'pending' order by 1 $$, $$ values (false, false), (true, true) $$, 'quiet hours delay a normal reminder and never an urgent one');
update public.profiles set quiet_start = null where owner_id = :A;

-- Changing time zone
select pg_temp.be(:A);
select throws_ok($$ select public.set_timezone('Nowhere', true) $$, '22023', null, 'an unknown zone is refused');
select public.save_reminder(:R, :N, '2027-06-01 09:00', 'Asia/Kolkata', 'FREQ=DAILY', false, false);
select public.set_timezone('Europe/Paris', false);
select is((select next_fire_at from public.reminders where id = :R), '2027-06-01 03:30Z', 'a reminder never moves by itself');
select public.set_timezone('Europe/Paris', true);
select is((select next_fire_at from public.reminders where id = :R), '2027-06-01 07:00Z', '9:00 stays 9:00 when asked to move');

-- One person's broken row
set local role postgres;
update public.reminders set timezone = 'Broken/Zone', next_fire_at = now() where id = :R;
insert into public.notes (id, owner_id, title, edit_id, revision, updated_at) values ('11111111-0000-4000-8000-00000000000b', :B, 'B note', gen_random_uuid(), 1, now());
insert into public.reminders (owner_id, note_id, local_time, timezone, next_fire_at) values (:B, '11111111-0000-4000-8000-00000000000b', now(), 'UTC', now());
select private.fire_due();
select isnt((select fired_at from public.reminders where owner_id = :B), null, 'does not silence anyone else');
delete from public.reminders where owner_id = :A;

-- ------------------------------------------------------------- deletion rules
select pg_temp.be(:A);
select public.set_expiry(:N, 'on_date', now() + interval '3 days', null, false);
set local role postgres;
select is(private.expire_due(now() + interval '1 day'), 0, 'nothing is deleted early');
select is((select warned_at from public.expiry_rules where note_id = :N), null, 'nor warned about early');
select private.expire_due(now() + interval '2 days');
select is((select warned_at from public.expiry_rules where note_id = :N), now() + interval '2 days', 'a warning comes a day ahead');
select ok((select d.occurrence_at = now() + interval '2 days' from public.reminder_deliveries d where d.note_id = :N and d.channel like 'push:%'), 'also as a notification');
select private.expire_due(now() + interval '2 days 23 hours');
select is((select deleted_at from public.notes where id = :N), null, 'the note is still there');
select private.expire_due(now() + interval '3 days');
select is((select deleted_at from public.notes where id = :N), now() + interval '3 days', 'then it goes to the bin');
select is((select count(*) from public.expiry_rules where note_id = :N), 0::bigint, 'and the rule is used up');

-- The clock stood still for a week: still a day of notice.
update public.notes set deleted_at = null where id = :N;
insert into public.expiry_rules (note_id, owner_id, mode, delete_at, permanent) values (:N, :A, 'on_date', now() - interval '7 days', true);
select private.expire_due();
select private.expire_due(now() + interval '23 hours');
select is((select count(*) from public.notes where id = :N), 1::bigint, 'an overdue rule warns first');
select pg_temp.be(:A);
select public.extend_expiry(:N, now() + interval '8 days');
select results_eq('select delete_at, warned_at from public.expiry_rules where note_id = ''11111111-0000-4000-8000-000000000001''', $$ values (now() + interval '8 days', null::timestamptz) $$, 'Extend gives another week');

-- Not opened
select public.set_expiry(:N, 'unused_for', null, 10, false);
set local role postgres;
update public.expiry_rules set delete_at = now() + interval '1 hour', warned_at = now() - interval '1 day' where note_id = :N;
update public.notes set updated_at = now() - interval '30 days' where id = :N;
select pg_temp.be(:A);
select public.open_note(:N);
select results_eq('select delete_at, warned_at from public.expiry_rules where note_id = ''11111111-0000-4000-8000-000000000001''', $$ values (now() + interval '10 days', null::timestamptz) $$, 'opening starts the days again');
set local role postgres;
update public.notes set updated_at = now() + interval '5 days' where id = :N;
select private.expire_due(now() + interval '9 days 1 hour');
select results_eq('select delete_at, warned_at from public.expiry_rules where note_id = ''11111111-0000-4000-8000-000000000001''', $$ values (now() + interval '15 days', null::timestamptz) $$, 'so does an edit');
select pg_temp.be(:A);
select public.set_expiry(:N, null, null, null, false);
select is((select count(*) from public.expiry_rules), 0::bigint, 'Keep removes the rule');

-- The bin
set local role postgres;
update public.notes set deleted_at = '2001-01-01' where id = :N;
select private.expire_due(now() + interval '6 days');
select is((select count(*) from public.notes where id = :N), 1::bigint, 'a wrong clock on a device does not empty the bin early');
select private.expire_due(now() + interval '7 days 1 minute');
select is((select count(*) from public.notes where id = :N), 0::bigint, 'after 7 days it is gone');
select is((select count(*) from public.note_tombstones where note_id = :N), 1::bigint, 'and other devices are told');

-- ------------------------------------------------- proof: the words are nowhere
\set Z '''11111111-0000-4000-8000-00000000000f'''
select pg_temp.be(:A);
select public.push_note(:Z, '44444444-0000-4000-8000-000000000001', null, now(), '{"title":"Zanzibarquokka plan","body_text":"zanzibarquokka again"}');
select public.push_note(:Z, gen_random_uuid(), null, now() - interval '1 hour', '{"title":"Older zanzibarquokka"}');
select public.save_reminder(gen_random_uuid(), :Z, now()::timestamp, 'UTC', null, false, false);
set local role postgres;
insert into public.topics (id, owner_id, name, colour) values ('22222222-0000-4000-8000-000000000001', :A, 'Trips', 'leaf');
insert into public.note_topics values (:Z, '22222222-0000-4000-8000-000000000001', :A);
insert into public.share_links (owner_id, topic_id, token_hash, expires_at, note_ids) values (:A, '22222222-0000-4000-8000-000000000001', '\x02', now() + interval '1 day', array[:Z]::uuid[]);
insert into public.attachments (owner_id, note_id, storage_path, bytes, mime, extracted_text) values (:A, :Z, :A || '/z', 1, 'image/png', 'zanzibarquokka sign');
insert into public.chats (id, owner_id) values ('22222222-0000-4000-8000-000000000001', :A);
insert into public.messages (id, owner_id, chat_id, role, content) values ('22222222-0000-4000-8000-000000000001', :A, '22222222-0000-4000-8000-000000000001', 'assistant', 'Go to zanzibarquokka');
insert into public.citations (owner_id, message_id, number, source, note_id, quote) values (:A, '22222222-0000-4000-8000-000000000001', 1, 'note', :Z, 'zanzibarquokka');
insert into public.briefs (id, owner_id, local_date) values ('22222222-0000-4000-8000-000000000001', :A, current_date);
insert into public.brief_items (owner_id, brief_id, kind, reason_note_id) values (:A, '22222222-0000-4000-8000-000000000001', 'forgotten', :Z);
select private.fire_due();
insert into public.expiry_rules (note_id, owner_id, mode, delete_at, warned_at, permanent) values (:Z, :A, 'on_date', now(), now() - interval '1 day', true);

-- Every table is searched, so a new one cannot be forgotten.
create function pg_temp.where_is(p_word text) returns text[] language plpgsql as $$
declare t record; v_found text[] := '{}'; v boolean;
begin
  for t in select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname in ('public', 'private', 'net') loop
    execute format('select exists (select 1 from %s x where x::text ilike %L)', t.name, '%' || p_word || '%') into v;
    if v then v_found := v_found || t.name; end if;
  end loop;
  return v_found;
end $$;
select ok(pg_temp.where_is('zanzibarquokka') @> array['public.notes', 'public.note_chunks', 'public.note_versions', 'public.messages', 'public.citations', 'public.attachments'], 'before: the words are in many places');
select is(private.expire_due(), 1, 'the rule deletes it for good');
select is(pg_temp.where_is('zanzibarquokka'), '{}'::text[], 'after: no table holds the words');
select is(pg_temp.where_is('11111111-0000-4000-8000-00000000000f'), array['public.note_tombstones'], 'and only the marker for other devices names the note');
select is((select count(*) from private.file_deletions where path = :A || '/z'), 1::bigint, 'its file is queued for removal');
select pg_temp.be(:A);
select is((select count(*) from public.search_notes('zanzibarquokka')), 0::bigint, 'search finds nothing');
select is((select count(*) from public.passages_for_ai('zanzibarquokka')), 0::bigint, 'Ask finds nothing');
select ok(public.pull_notes(0) -> 'purged' ? :Z, 'every device drops it at the next sync');
set local role postgres;
select ok(public.claim_deliveries('right') -> 'files' ? (:A || '/z'), 'the sender gets the file to remove');
select public.finish_deliveries('right', '[]', array[:A || '/z']);
select is((select count(*) from private.file_deletions where path = :A || '/z'), 0::bigint, 'and reports it done');

-- A browser that is gone, or that changes hands
select pg_temp.be(:B);
select public.save_push_device(s, 'Shared PC') from saved;
set local role postgres;
select results_eq('select owner_id from public.devices where owner_id in (''aaaaaaaa-0000-4000-8000-000000000000'', ''bbbbbbbb-0000-4000-8000-000000000000'')', array[:B]::uuid[], 'a shared browser belongs to whoever signed in last');
insert into public.reminder_deliveries (id, owner_id, note_id, occurrence_at, channel, next_attempt_at)
  select '55555555-0000-4000-8000-000000000001', :B, '11111111-0000-4000-8000-00000000000b', now(), 'push:' || id, now() from public.devices where owner_id = :B;
select public.finish_deliveries('right', '[{"id":"55555555-0000-4000-8000-000000000001","status":410}]');
select is((select count(*) from public.devices where owner_id = :B), 0::bigint, 'a browser that said 410 is forgotten');
select * from finish();
rollback;
