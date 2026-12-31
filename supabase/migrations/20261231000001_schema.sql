-- Keepmarble schema. Every user table has owner_id, row-level security and four policies.
-- Child rows reference (note_id, owner_id), so they cannot point at another person's note.
create extension if not exists vector with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.note_kind as enum ('text', 'link', 'image', 'checklist', 'voice');

-- Limits come from environment variables; a deploy script writes them here.
create table private.settings (key text primary key, value integer not null check (value >= 0));
insert into private.settings values
  ('max_notes', 500), ('max_file_bytes', 20971520),
  ('ai_answers_per_day', 10), ('web_lookups_per_day', 3),
  ('app_ai_answers_per_day', 500), ('app_web_lookups_per_day', 30);

create table public.profiles (
  owner_id uuid primary key references auth.users on delete cascade,
  timezone text not null default 'UTC',
  quiet_start time, quiet_end time,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  motion text not null default 'system' check (motion in ('system', 'reduced', 'full')),
  tour_step smallint not null default 0 check (tour_step between 0 and 7),
  brief_enabled boolean not null default false,
  brief_settings jsonb not null default '{}',
  smart_time_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

-- One counter per person. Its row lock makes commit order equal revision order,
-- so a pull can never skip a change that committed late.
create table private.sync_counters (
  owner_id uuid primary key references auth.users on delete cascade,
  revision bigint not null default 0
);

create table public.notes (
  id uuid primary key,
  owner_id uuid not null references auth.users on delete cascade,
  kind public.note_kind not null default 'text',
  title text not null default '' check (length(title) <= 500),
  body_json jsonb,
  body_text text not null default '' check (length(body_text) <= 200000),
  url text check (length(url) <= 4000 and url ~* '^https?://'),
  canonical_url text, site_name text, summary text,
  is_pinned boolean not null default false,
  is_private boolean not null default false,
  last_opened_at timestamptz,
  edit_id uuid not null,
  revision bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('english', title), 'A') ||
    setweight(to_tsvector('english', body_text), 'B') ||
    setweight(to_tsvector('simple', coalesce(site_name, '') || ' ' || coalesce(url, '')), 'C')
  ) stored,
  unique (id, owner_id)
);
create index on public.notes (owner_id, revision);
create index on public.notes using gin (search);

-- Tells other devices that a note is gone for good. Holds no content.
create table public.note_tombstones (
  note_id uuid primary key,
  owner_id uuid not null references auth.users on delete cascade,
  revision bigint not null,
  purged_at timestamptz not null default now()
);
create index on public.note_tombstones (owner_id, revision);

-- Edits already applied, so a repeated request changes nothing.
create table private.applied_edits (
  owner_id uuid not null references auth.users on delete cascade,
  edit_id uuid not null,
  note_id uuid not null,
  applied_at timestamptz not null default now(),
  primary key (owner_id, edit_id)
);

create table public.note_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  note_id uuid not null,
  edit_id uuid not null,
  content jsonb not null,
  edited_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  unique (owner_id, edit_id)
);
create index on public.note_versions (note_id);

-- No vector index: see docs/decisions. Filter by owner, then scan exactly.
create table public.note_chunks (
  id bigint generated always as identity primary key,
  owner_id uuid not null,
  note_id uuid not null,
  position integer not null,
  text text not null,
  embedding extensions.halfvec(384),
  search tsvector generated always as (to_tsvector('english', text)) stored,
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  unique (note_id, position)
);
create index on public.note_chunks (owner_id);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  colour text not null check (colour in ('cobalt', 'tangerine', 'cherry', 'leaf', 'amber', 'plum')),
  icon text not null default 'circle',
  centroid extensions.halfvec(384),
  is_locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index on public.topics (owner_id);

create table public.note_topics (
  note_id uuid not null, topic_id uuid not null, owner_id uuid not null,
  set_by_user boolean not null default false,
  primary key (note_id, topic_id),
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  foreign key (topic_id, owner_id) references public.topics (id, owner_id) on delete cascade
);
create index on public.note_topics (owner_id);
create index on public.note_topics (topic_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, note_id uuid not null,
  storage_path text not null unique,
  bytes integer not null check (bytes > 0),
  mime text not null, extracted_text text,
  created_at timestamptz not null default now(),
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  check (split_part(storage_path, '/', 1) = owner_id::text)
);
create index on public.attachments (note_id);
create index on public.attachments (owner_id);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, note_id uuid not null,
  local_time timestamp not null, timezone text not null, rrule text,
  next_fire_at timestamptz,
  is_urgent boolean not null default false,
  nudge_count smallint not null default 0 check (nudge_count between 0 and 3),
  status text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  unique (id, owner_id)
);
create index on public.reminders (next_fire_at) where status = 'active';
create index on public.reminders (note_id);
create index on public.reminders (owner_id);

create table public.reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, reminder_id uuid not null,
  occurrence_at timestamptz not null, channel text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'cancelled')),
  attempts smallint not null default 0, next_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (reminder_id, owner_id) references public.reminders (id, owner_id) on delete cascade,
  unique (reminder_id, occurrence_at, channel)
);
create index on public.reminder_deliveries (next_attempt_at) where status = 'pending';
create index on public.reminder_deliveries (owner_id);

create table public.expiry_rules (
  note_id uuid primary key, owner_id uuid not null,
  mode text not null check (mode in ('on_date', 'after_done', 'unused_for')),
  delete_at timestamptz, unused_days integer check (unused_days between 1 and 3650),
  warned_at timestamptz, permanent boolean not null default false,
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  check (mode <> 'on_date' or delete_at is not null),
  check (mode <> 'unused_for' or unused_days is not null)
);
create index on public.expiry_rules (owner_id);

create table public.chats (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  title text not null default '', created_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index on public.chats (owner_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, chat_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null, web_content text, redacted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (chat_id, owner_id) references public.chats (id, owner_id) on delete cascade,
  unique (id, owner_id)
);
create index on public.messages (chat_id);
create index on public.messages (owner_id);

create table public.citations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, message_id uuid not null,
  number smallint not null check (number > 0),
  source text not null check (source in ('note', 'web')),
  note_id uuid, url text, quote text not null default '',
  foreign key (message_id, owner_id) references public.messages (id, owner_id) on delete cascade,
  foreign key (note_id, owner_id) references public.notes (id, owner_id) on delete cascade,
  check ((source = 'note') = (note_id is not null)),
  check ((source = 'web') = (url is not null)),
  unique (message_id, source, number)
);
create index on public.citations (note_id);
create index on public.citations (owner_id);

-- Shared public news. No owner; only the server writes it.
create table public.feed_items (
  id bigint generated always as identity primary key,
  feed_id text not null, publisher text not null, title text not null,
  description text not null default '' check (length(description) <= 200),
  url text not null unique, published_at timestamptz not null,
  embedding extensions.halfvec(384), fetched_at timestamptz not null default now()
);

create table public.briefs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  local_date date not null,
  status text not null default 'queued' check (status in ('queued', 'ready', 'empty', 'cancelled')),
  tip text, created_at timestamptz not null default now(),
  unique (owner_id, local_date), unique (id, owner_id)
);

create table public.brief_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, brief_id uuid not null,
  kind text not null check (kind in ('news', 'forgotten')),
  feed_item_id bigint references public.feed_items on delete cascade,
  reason_note_id uuid, source_url text,
  feedback smallint check (feedback in (-1, 1)),
  foreign key (brief_id, owner_id) references public.briefs (id, owner_id) on delete cascade,
  foreign key (reason_note_id, owner_id) references public.notes (id, owner_id) on delete cascade
);
create index on public.brief_items (brief_id);
create index on public.brief_items (reason_note_id);
create index on public.brief_items (owner_id);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('web_push', 'desktop', 'extension', 'shortcut')),
  name text not null default '', token_hash bytea unique, push_subscription jsonb,
  scopes text[] not null default '{}', last_seen_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.devices (owner_id);

create table public.usage_daily (
  owner_id uuid not null references auth.users on delete cascade,
  day date not null, kind text not null, count integer not null default 0,
  primary key (owner_id, day, kind)
);
create table private.app_usage_daily (
  day date not null, kind text not null, count integer not null default 0,
  primary key (day, kind)
);

create table public.ai_keys (
  owner_id uuid not null references auth.users on delete cascade,
  provider text not null, ciphertext bytea not null, nonce bytea not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, provider)
);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, topic_id uuid not null,
  token_hash bytea not null unique, expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (topic_id, owner_id) references public.topics (id, owner_id) on delete cascade
);
create index on public.share_links (owner_id);

-- ---------------------------------------------------------------- access rules
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'notes', 'note_tombstones', 'note_versions', 'note_chunks', 'topics', 'note_topics',
    'attachments', 'reminders', 'reminder_deliveries', 'expiry_rules', 'chats', 'messages', 'citations',
    'briefs', 'brief_items', 'devices', 'usage_daily', 'ai_keys', 'share_links']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_select on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t);
    execute format('create policy owner_insert on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)', t);
    execute format('create policy owner_update on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t);
    execute format('create policy owner_delete on public.%I for delete to authenticated using ((select auth.uid()) = owner_id)', t);
  end loop;
end $$;

alter table public.feed_items enable row level security;
create policy feed_read on public.feed_items for select to authenticated using (true);

-- Policies say whose rows; grants say which actions the browser may do at all.
-- Notes are written only through push_note, and server records only by the server.
grant select on public.notes, public.note_tombstones, public.note_versions, public.note_chunks,
  public.reminder_deliveries, public.citations, public.briefs, public.brief_items,
  public.usage_daily, public.feed_items to authenticated;
grant select on public.profiles to authenticated;
grant update (timezone, quiet_start, quiet_end, theme, motion, tour_step, brief_enabled,
  brief_settings, smart_time_enabled) on public.profiles to authenticated;
grant select, insert, update, delete on public.topics, public.note_topics, public.reminders,
  public.expiry_rules to authenticated;
grant select, insert, delete on public.attachments to authenticated;
grant select, delete on public.chats, public.messages to authenticated;
grant delete on public.note_versions to authenticated;
grant update (feedback) on public.brief_items to authenticated;
-- Token hashes, push endpoints and encrypted keys never reach the browser.
grant select (id, owner_id, kind, name, scopes, last_seen_at, revoked_at, created_at),
  update (name, revoked_at) on public.devices to authenticated;
grant select (owner_id, provider, created_at), delete on public.ai_keys to authenticated;
grant select (id, owner_id, topic_id, expires_at, created_at), delete on public.share_links to authenticated;
grant all on all tables in schema public to service_role;

insert into storage.buckets (id, name, public) values ('attachments', 'attachments', false);
create policy attachment_select on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachment_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachment_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
