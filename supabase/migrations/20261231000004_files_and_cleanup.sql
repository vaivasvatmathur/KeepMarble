update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg'] where id = 'attachments';

-- Counts what is really stored, not what the browser says it sent.
create function private.has_file_space() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata ->> 'size')::bigint), 0) < private.setting('max_file_bytes')
    from storage.objects
   where bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text
$$;
grant usage on schema private to authenticated;
revoke execute on function private.has_file_space from public, anon;
grant execute on function private.has_file_space to authenticated;
drop policy attachment_insert on storage.objects;
create policy attachment_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.has_file_space());

create function private.on_attachment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is distinct from auth.uid() then
    raise exception 'Not your note' using errcode = '42501';
  end if;
  select (metadata ->> 'size')::integer, metadata ->> 'mimetype' into new.bytes, new.mime
    from storage.objects where bucket_id = 'attachments' and name = new.storage_path;
  if new.bytes is null then raise exception 'Upload the file first' using errcode = '23503'; end if;
  return new;
end $$;
create trigger attachment_real_size before insert on public.attachments
  for each row when (current_user = 'authenticated') execute function private.on_attachment();

-- The losing side of a conflict is kept for 30 days.
create extension if not exists pg_cron;
create function private.clean_up() returns void
language sql security definer set search_path = '' as $$
  delete from public.note_versions where created_at < now() - interval '30 days';
  delete from private.applied_edits where applied_at < now() - interval '30 days';
$$;
revoke execute on function private.clean_up from public, anon, authenticated;
select cron.schedule('clean-up', '17 3 * * *', 'select private.clean_up()');
