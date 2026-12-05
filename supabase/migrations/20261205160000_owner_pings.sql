-- Owner pings: every notification can also reach the owner on WhatsApp (or by text).
-- Off for existing clients until switched on, so nothing changes for them.
alter table public.clients
  add column if not exists owner_ping text not null default 'off' check (owner_ping in ('off', 'whatsapp', 'sms'));

-- Leads from websites we don't host (their own Vercel site) have no sites row.
alter table public.enquiries alter column site_id drop not null;

create table if not exists public.owner_pings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  channel text not null, -- whatsapp | sms | none
  title text not null,
  body text,
  status text not null, -- sent | failed | skipped
  error text,
  twilio_sid text
);
create index if not exists owner_pings_client_idx on public.owner_pings (client_id, created_at desc);
alter table public.owner_pings enable row level security;
