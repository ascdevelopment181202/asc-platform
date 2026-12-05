-- Click tracking on client sites: WhatsApp, email, booking, quote buttons, social links and any [data-track] element.
alter table public.seo_events drop constraint if exists seo_events_kind_check;
alter table public.seo_events add constraint seo_events_kind_check check (kind in ('view','call','form','directions','whatsapp','email','book','quote','social','click'));

-- Instant thank-you text to someone who sends the website quote form.
alter table public.sms_log drop constraint if exists sms_log_kind_check;
alter table public.sms_log add constraint sms_log_kind_check check (kind in ('missed_call','review','owner_forward','owner_confirm','test','manual','campaign','lead_thanks'));

-- Photos sent with a quote request (storage paths in the client-assets bucket).
alter table public.enquiries add column if not exists photos text[] not null default '{}';
