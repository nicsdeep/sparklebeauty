-- Outside Nairobi the customer's courier charges apply (20261219120000), so the shop's
-- "rest of Kenya" fee is no longer used anywhere.
alter table public.store_settings drop column delivery_fee_other;
