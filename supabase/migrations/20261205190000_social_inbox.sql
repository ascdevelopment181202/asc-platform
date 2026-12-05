-- Facebook Messenger and Instagram DMs in the same inbox as texts.
-- Social contacts have no phone number, so their key in contacts.phone is "fb:<page-scoped id>" or "ig:<instagram-scoped id>".
alter table public.contacts add column if not exists channel text not null default 'sms' check (channel in ('sms','messenger','instagram'));
alter table public.replies add column if not exists channel text not null default 'sms' check (channel in ('sms','messenger','instagram'));
alter table public.replies add column if not exists meta_message_id text unique;
alter table public.sms_log add column if not exists channel text not null default 'sms' check (channel in ('sms','messenger','instagram'));

-- One row per connected Facebook Page (and its linked Instagram account, if any).
create table if not exists public.meta_pages (
  page_id text primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  page_name text,
  page_token text not null,
  ig_user_id text unique,
  ig_username text,
  connected_at timestamptz not null default now()
);
create index if not exists meta_pages_client_idx on public.meta_pages (client_id);
alter table public.meta_pages enable row level security;
