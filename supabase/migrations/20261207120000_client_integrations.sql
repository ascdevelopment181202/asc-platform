-- Per-client connections to outside tools (first: Monday.com). Holds access tokens, so it is
-- server-only: RLS on with no policies, read and written only with the service role.
create table if not exists public.client_integrations (
  client_id uuid primary key references public.clients(id) on delete cascade,
  monday jsonb,
  updated_at timestamptz not null default now()
);
alter table public.client_integrations enable row level security;
revoke all on public.client_integrations from anon, authenticated;
