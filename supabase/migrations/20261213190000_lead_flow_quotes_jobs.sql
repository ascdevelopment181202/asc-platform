-- Lead flow weeks 2 and 3: price list, Claude draft quotes, Monday approval, follow-ups to day 30,
-- booking, the technician job link (photos, issues, signature) and invoicing. Still off for every client
-- until seo_settings.config.leadFlow.enabled is true.

-- The client's price list, as line items Claude picks from. Paul edits it in the CRM.
create table if not exists public.price_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  label text not null,             -- "Anti-slip treatment, shower tray"
  unit text not null default 'each', -- each | m² | visit | job
  price_pence integer not null check (price_pence >= 0),
  keywords text[] not null default '{}',
  always boolean not null default false, -- added to every quote, e.g. call-out
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists price_items_client_idx on public.price_items (client_id, sort);
alter table public.price_items enable row level security;
revoke all on public.price_items from anon, authenticated;

-- Two more stages: booked and done.
alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads add constraint leads_stage_check check (stage in ('new','needs_info','ready_to_quote','quoted','won','booked','done','lost'));

alter table public.leads
  add column if not exists quote_doc_id uuid references public.documents(id) on delete set null,
  add column if not exists quoted_at timestamptz,
  add column if not exists followup_count integer not null default 0,
  add column if not exists last_followup_at timestamptz,
  add column if not exists lost_reason text,
  add column if not exists won_at timestamptz,
  add column if not exists appointment_id uuid references public.appointments(id) on delete set null,
  add column if not exists tech_name text,
  add column if not exists job_token text unique,
  add column if not exists job_photos jsonb not null default '[]', -- [{ path, kind: before|after }]
  add column if not exists job_issues text,
  add column if not exists signature_path text,
  add column if not exists job_done_at timestamptz,
  add column if not exists invoice_doc_id uuid references public.documents(id) on delete set null,
  add column if not exists invoiced_at timestamptz;
create index if not exists leads_quote_doc_idx on public.leads (quote_doc_id);
