-- Blog posts written for client websites and served on their own domain under /blog (see src/lib/blog.ts).
create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  slug text not null,
  title text not null,
  description text not null,
  body_html text not null,
  topic text,
  status text not null default 'live' check (status in ('live', 'hidden')),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (client_id, slug)
);
create index if not exists blog_posts_client_idx on public.blog_posts (client_id, published_at desc);
alter table public.blog_posts enable row level security;
