-- Stores what the server read from a saved page. Never overwrites the person's own words.
create function public.set_link_details(
  p_note_id uuid, p_url text, p_canonical_url text, p_site_name text, p_title text, p_summary text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_revision bigint;
begin
  if v_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_revision := private.next_revision(v_owner);
  update public.notes set
    canonical_url = left(p_canonical_url, 4000), site_name = left(p_site_name, 200),
    summary = left(p_summary, 500),
    title = case when title = '' then left(coalesce(p_title, ''), 500) else title end,
    revision = v_revision
  -- The address must still be the one that was fetched.
  where id = p_note_id and owner_id = v_owner and url = p_url;
end $$;
revoke execute on function public.set_link_details from public, anon;
grant execute on function public.set_link_details to authenticated;
