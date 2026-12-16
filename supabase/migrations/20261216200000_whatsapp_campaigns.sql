-- WhatsApp campaigns: drafted by ASC, nothing is queued until someone approves it in /admin/campaigns.
alter table public.campaigns add column if not exists channel text not null default 'sms';
alter table public.campaigns drop constraint if exists campaigns_channel_check;
alter table public.campaigns add constraint campaigns_channel_check check (channel in ('sms','whatsapp'));
alter table public.campaigns add column if not exists status text not null default 'queued';
alter table public.campaigns drop constraint if exists campaigns_status_check;
alter table public.campaigns add constraint campaigns_status_check check (status in ('awaiting_approval','queued','cancelled'));
alter table public.campaigns add column if not exists per_hour integer not null default 100;
alter table public.campaigns add column if not exists approved_at timestamptz;
alter table public.campaigns add column if not exists cancelled_at timestamptz;

alter table public.outbox add column if not exists channel text not null default 'sms';
alter table public.outbox drop constraint if exists outbox_channel_check;
alter table public.outbox add constraint outbox_channel_check check (channel in ('sms','whatsapp'));
alter table public.outbox add column if not exists error text;

create index if not exists campaigns_awaiting_idx on public.campaigns (created_at desc) where status = 'awaiting_approval';

-- Drip mode: send to N past customers a day, picking up new past customers as they are added, until stopped.
alter table public.campaigns add column if not exists per_day integer;
alter table public.campaigns add column if not exists last_batch_on date;
