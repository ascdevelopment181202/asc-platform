-- Links a website enquiry to the customer it created, for the CRM timeline.
alter table public.enquiries add column if not exists contact_id uuid references public.contacts(id) on delete set null;
create index if not exists enquiries_contact_idx on public.enquiries (contact_id);
