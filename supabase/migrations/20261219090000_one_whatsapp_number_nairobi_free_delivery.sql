-- Nicholas, 2026-12-19:
--   1. One WhatsApp number for everything customers see: 0702 388 724 (wa.me/254702388724).
--      store_settings.whatsapp_number replaces the whatsapp_contacts list (Support, Admin, Sales);
--      the list is dropped in 20261219091000 once the app no longer reads it.
--   2. Free delivery over the threshold (KES 10,000) is for Nairobi only. Countrywide delivery is
--      available; outside Nairobi the normal fee applies whatever the order value. Free delivery
--      areas (e.g. CBD) are Nairobi areas, so they too apply only to a Nairobi address.
--      lib/format.ts deliveryFee() mirrors delivery_fee().

alter table public.store_settings
  add column whatsapp_number text
  check (whatsapp_number is null or length(regexp_replace(whatsapp_number, '\D', '', 'g')) >= 9);

comment on column public.store_settings.whatsapp_number is
  'The shop''s one WhatsApp number: chat button, footer, contact page, invoices, every customer-facing WhatsApp link and admin support.';

update public.store_settings set whatsapp_number = '0702 388 724';

create or replace function public.delivery_fee(p_method text, p_delivery jsonb, p_amount numeric)
returns numeric
language sql
stable
set search_path to 'public'
as $$
  with a as (
    select lower(trim(p_delivery->>'county')) = 'nairobi' or lower(trim(p_delivery->>'city')) = 'nairobi' as nairobi
  )
  select case
    when p_method = 'pickup' then 0
    when not a.nairobi then s.delivery_fee_other
    when p_amount >= s.free_delivery_threshold then 0
    when exists (
      select 1 from unnest(s.free_delivery_areas) area
      where trim(area) <> ''
        and lower(concat_ws(' ', p_delivery->>'address_line1', p_delivery->>'address_line2', p_delivery->>'city'))
            like '%' || lower(trim(area)) || '%'
    ) then 0
    else s.delivery_fee_nairobi end
  from public.store_settings s, a;
$$;

-- The announcement bar says where free delivery applies.
update public.announcements
set text = 'Free delivery over *KES {free_threshold}* within Nairobi · Countrywide delivery available',
    mobile_text = 'Free delivery over *KES {free_threshold}* in Nairobi'
where text = 'Free delivery on orders over *KES {free_threshold}*';
