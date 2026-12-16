-- The Nairobi delivery fee applies when the county is Nairobi, not only when the town is typed
-- exactly "Nairobi". Until now an address in "Westlands" or "Nairobi CBD" was charged the fee for
-- the rest of Kenya. Checkout now picks the county from Kenya's 47 (lib/kenya.ts), so it is
-- reliable. Copied from the live delivery_fee(); only the Nairobi line changes. lib/format.ts
-- deliveryFee() mirrors it for the estimate shown before the order is placed.

create or replace function public.delivery_fee(p_method text, p_delivery jsonb, p_amount numeric)
returns numeric
language sql
stable
set search_path to 'public'
as $$
  select case
    when p_method = 'pickup' then 0
    when p_amount >= s.free_delivery_threshold then 0
    when exists (
      select 1 from unnest(s.free_delivery_areas) a
      where trim(a) <> ''
        and lower(concat_ws(' ', p_delivery->>'address_line1', p_delivery->>'address_line2', p_delivery->>'city'))
            like '%' || lower(trim(a)) || '%'
    ) then 0
    when lower(trim(p_delivery->>'county')) = 'nairobi' or lower(trim(p_delivery->>'city')) = 'nairobi' then s.delivery_fee_nairobi
    else s.delivery_fee_other end
  from public.store_settings s;
$$;
