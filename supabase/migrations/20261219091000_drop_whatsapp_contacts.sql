-- The WhatsApp contacts list is replaced by store_settings.whatsapp_number (20261219090000).
-- Applied after the app that reads whatsapp_number is live.
alter table public.store_settings drop column whatsapp_contacts;
