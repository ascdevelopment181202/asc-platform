-- Lead flow (week 1 of the Surface Magic job flow): one record per enquiry, whatever the channel,
-- that moves New -> Needs info -> Ready to quote. Later weeks add Quoted, Won, Booked, Done.
-- Off for every client until seo_settings.config.leadFlow.enabled is true, so nothing changes for anyone else.

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  enquiry_id uuid references public.enquiries(id) on delete set null,
  -- Where it came from: website | whatsapp | email | text | messenger | instagram | phone
  channel text not null check (channel in ('website','whatsapp','email','text','messenger','instagram','phone')),
  -- Dedupe key for the thing that created it, e.g. "enquiry:<id>", "email:<message-id>", "reply:<id>"
  source_ref text,
  stage text not null default 'new' check (stage in ('new','needs_info','ready_to_quote','quoted','won','lost')),
  stage_changed_at timestamptz not null default now(),
  name text,
  phone text,
  email text,
  postcode text,
  address text,
  industry text,      -- brochure key: hotel | care_home | housebuilder | homeowner ...
  surface text,       -- "bath", "worktop", "uPVC door"
  sizes text,         -- "2 shower trays, 900 x 900"
  summary text,       -- one line for the board
  message text,       -- everything the customer has said, newest last
  photos text[] not null default '{}', -- storage paths in client-assets
  photo_count integer not null default 0, -- includes WhatsApp, MMS and email attachments we only counted
  missing text[] not null default '{}',   -- address | photos | sizes | surface
  checked_at timestamptz,
  check_attempts integer not null default 0,
  check_result jsonb,  -- what Claude read out of the enquiry, kept for the timeline
  check_error text,
  brochure_key text,
  brochure_sent_at timestamptz,
  info_requested_at timestamptz,
  chase_count integer not null default 0,
  last_chased_at timestamptz,
  handed_off_at timestamptz, -- the office was given a call task after the last chase
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists leads_source_ref_idx on public.leads (client_id, source_ref) where source_ref is not null;
create index if not exists leads_client_stage_idx on public.leads (client_id, stage, created_at desc);
create index if not exists leads_contact_idx on public.leads (contact_id);
create index if not exists leads_email_idx on public.leads (client_id, lower(email));
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;

-- Everything that happened to a lead, for the timeline on the board: messages in and out, checks, stage moves.
create table if not exists public.lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  kind text not null, -- created | inbound | brochure | asked | chase | checked | stage | handoff | alert | note | error
  body text,
  created_at timestamptz not null default now()
);
create index if not exists lead_events_lead_idx on public.lead_events (lead_id, created_at);
alter table public.lead_events enable row level security;
revoke all on public.lead_events from anon, authenticated;

-- The ask-for-info and chase texts are logged with the rest of a client's texts.
alter table public.sms_log drop constraint if exists sms_log_kind_check;
alter table public.sms_log add constraint sms_log_kind_check check (kind in ('missed_call','review','owner_forward','owner_confirm','test','manual','campaign','lead_thanks','lead_info'));
