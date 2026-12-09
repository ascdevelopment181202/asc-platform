-- Instant WhatsApp replies to new leads are logged alongside texts.
alter table public.sms_log drop constraint if exists sms_log_channel_check;
alter table public.sms_log add constraint sms_log_channel_check check (channel in ('sms','messenger','instagram','whatsapp'));
