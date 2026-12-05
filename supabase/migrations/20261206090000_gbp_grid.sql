-- Google Profile manager: Maps rank grid, public profile snapshots and competitor history.
-- Data comes from DataForSEO (public Google Maps results), so none of it needs Google Business Profile API access.

-- The searches tracked on the grid for each client.
create table if not exists public.gbp_keywords (
  client_id uuid not null references public.clients(id) on delete cascade,
  keyword text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (client_id, keyword)
);
alter table public.gbp_keywords enable row level security;

-- One grid scan: one keyword, every point across the service area.
create table if not exists public.gbp_grid_scans (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  keyword text not null,
  scanned_on date not null,
  size smallint not null,                        -- 5 = 5x5 points
  radius_km numeric(6,2) not null,
  center_lat double precision not null,
  center_lng double precision not null,
  coverage numeric(5,4) not null default 0,      -- share of points where the client is top 3
  found numeric(5,4) not null default 0,         -- share of points where the client shows at all
  avg_rank numeric(5,2),                         -- average position where found
  points jsonb not null default '[]'::jsonb,     -- [{row, col, lat, lng, rank, top: [{name, cid}]}]
  cost_usd numeric(10,5) not null default 0,
  created_at timestamptz not null default now(),
  unique (client_id, keyword, scanned_on)
);
create index if not exists gbp_grid_scans_client on public.gbp_grid_scans (client_id, scanned_on desc);
alter table public.gbp_grid_scans enable row level security;

-- Public profile data for the client and its top competitors, one row per business per day.
-- Review and photo counts over time are what show momentum.
create table if not exists public.gbp_snapshots (
  client_id uuid not null references public.clients(id) on delete cascade,
  taken_on date not null,
  cid text not null,                             -- Google's id for the listing
  is_client boolean not null default false,
  name text not null,
  data jsonb not null,                           -- rating, reviews, photos, categories, description, hours, website, phone, claimed
  primary key (client_id, taken_on, cid)
);
create index if not exists gbp_snapshots_client on public.gbp_snapshots (client_id, cid, taken_on desc);
alter table public.gbp_snapshots enable row level security;
