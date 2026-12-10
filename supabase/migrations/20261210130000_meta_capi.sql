-- Meta Conversions API: keep the ad click with each website lead, link it to its Monday item,
-- and log every event sent to Meta so a stage is only ever sent once per lead.
alter table public.enquiries add column if not exists monday_item_id text;
alter table public.enquiries add column if not exists meta jsonb;
create index if not exists enquiries_monday_item_idx on public.enquiries (client_id, monday_item_id) where monday_item_id is not null;

create table if not exists public.capi_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  enquiry_id uuid references public.enquiries(id) on delete set null,
  monday_item_id text,
  event_name text not null,
  event_id text not null,
  ok boolean not null default false,
  detail text,
  created_at timestamptz not null default now()
);
create unique index if not exists capi_events_once on public.capi_events (client_id, monday_item_id, event_name) where monday_item_id is not null and ok;
create index if not exists capi_events_client_idx on public.capi_events (client_id, created_at desc);
alter table public.capi_events enable row level security;
