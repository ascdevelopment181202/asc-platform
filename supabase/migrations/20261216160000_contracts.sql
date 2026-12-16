-- E-signing: contracts sent for signature, who signs them, and an audit trail of everything that happened.
create table if not exists contracts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  client_id uuid references clients(id) on delete set null,
  message text,
  original_path text not null,
  original_sha256 text not null,
  original_pages int not null default 1,
  signed_path text,
  signed_sha256 text,
  status text not null default 'draft' check (status in ('draft','sent','completed','declined','void')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  completed_at timestamptz
);

create table if not exists contract_signers (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts(id) on delete cascade,
  position int not null,
  name text not null,
  email text not null,
  token text not null unique,
  status text not null default 'waiting' check (status in ('waiting','sent','viewed','signed','declined')),
  sent_at timestamptz,
  viewed_at timestamptz,
  signed_at timestamptz,
  typed_name text,
  signature_path text,
  ip text,
  user_agent text,
  decline_reason text,
  unique (contract_id, position)
);

create table if not exists contract_events (
  id bigint generated always as identity primary key,
  contract_id uuid not null references contracts(id) on delete cascade,
  signer_id uuid references contract_signers(id) on delete set null,
  kind text not null,
  detail text,
  ip text,
  at timestamptz not null default now()
);

create index if not exists contract_signers_contract on contract_signers(contract_id);
create index if not exists contract_events_contract on contract_events(contract_id, at);

alter table contracts enable row level security;
alter table contract_signers enable row level security;
alter table contract_events enable row level security;
revoke all on contracts, contract_signers, contract_events from anon, authenticated;
