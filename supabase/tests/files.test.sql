begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000000', 'a@example.test'), ('bbbbbbbb-0000-4000-8000-000000000000', 'b@example.test');
\set A '''aaaaaaaa-0000-4000-8000-000000000000'''
\set N '''11111111-0000-4000-8000-000000000000'''
insert into public.notes (id, owner_id, edit_id, revision, updated_at) values (:N, :A, gen_random_uuid(), 1, now());
insert into storage.objects (bucket_id, name, metadata) values ('attachments', :A || '/one', '{"size": 1000, "mimetype": "image/webp"}');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000000","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from storage.objects), 1::bigint, 'A sees their file');
select lives_ok(format('insert into public.attachments (owner_id, note_id, storage_path, bytes, mime) values (%L, %L, %L, 1, ''text/html'')', :A, :N, :A || '/one'), 'A records it');
select results_eq('select bytes, mime from public.attachments', $$ values (1000, 'image/webp') $$, 'the real size and type are stored, not the claimed ones');
select throws_ok(format('insert into public.attachments (owner_id, note_id, storage_path, bytes, mime) values (%L, %L, %L, 1, ''image/webp'')', :A, :N, :A || '/none'), '23503', null, 'a file that was never uploaded is refused');
select throws_ok(format('insert into public.attachments (owner_id, note_id, storage_path, bytes, mime) values (%L, %L, %L, 1, ''image/webp'')', :A, :N, 'bbbbbbbb-0000-4000-8000-000000000000/x'), null, null, 'another person''s folder is refused');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('attachments', 'aaaaaaaa-0000-4000-8000-000000000000/two') $$, 'A can upload under the limit');
set local role postgres;
update private.settings set value = 1000 where key = 'max_file_bytes';
set local role authenticated;
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('attachments', 'aaaaaaaa-0000-4000-8000-000000000000/three') $$, '42501', null, 'and not over it');
select throws_ok('select * from private.settings', '42501', null, 'private tables stay closed');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000000","role":"authenticated"}', true);
select is((select count(*) from storage.objects), 0::bigint, 'B sees none of A''s files');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('attachments', 'aaaaaaaa-0000-4000-8000-000000000000/four') $$, '42501', null, 'B cannot write to A''s folder');

set local role postgres;
insert into public.note_versions (owner_id, note_id, edit_id, content, edited_at, created_at) values
  (:A, :N, gen_random_uuid(), '{}', now(), now() - interval '31 days'), (:A, :N, gen_random_uuid(), '{}', now(), now() - interval '29 days');
select private.clean_up();
select is((select count(*) from public.note_versions where note_id = :N), 1::bigint, 'versions older than 30 days go');
select is((select count(*) from cron.job where jobname = 'clean-up'), 1::bigint, 'and that runs every day');
select * from finish();
rollback;
