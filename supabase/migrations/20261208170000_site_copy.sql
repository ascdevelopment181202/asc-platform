-- Website copy editor: clients edit their own site text from the CRM and publish it.
alter table client_integrations add column if not exists site jsonb;

create table if not exists site_copy_edits (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  path text not null,
  kind text not null check (kind in ('title','description','text')),
  find text not null,        -- the original text as it appears in the built page (HTML-encoded)
  replace text not null,     -- the client's latest wording (HTML-encoded), maybe not yet live
  live text,                 -- the wording that is published; null until first publish
  status text not null default 'draft' check (status in ('draft','published')),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, path, kind, find)
);
create index if not exists site_copy_edits_client on site_copy_edits (client_id, status);
alter table site_copy_edits enable row level security;

create table if not exists site_publishes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  requested_at timestamptz not null default now(),
  deployment_id text,
  status text not null default 'requested',
  message text
);
create index if not exists site_publishes_client on site_publishes (client_id, requested_at desc);
alter table site_publishes enable row level security;
