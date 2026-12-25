-- Placeholder previous prices and stock (Nicholas, 2026-12-25): until the real price list is loaded
-- at the custom-domain launch, every retail price gets a previous price so each product card shows
-- a struck-through price and a discount badge. The selling price (amount) is not changed.
-- These previous prices are NOT real: replace or clear them with the real pricing before go-live
-- (docs/PROJECT_STATE.md, Known issues).
--
-- The discount is 10–30%, picked from the option's id so it is the same on every run, and the
-- previous price is rounded up to a shelf-style figure (KES 50, 10, 5 or 1 by size of price).
update public.product_prices pp
set compare_at_amount = x.compare_at
from (
  select pp2.id,
         ceil(pp2.amount / (1 - (abs(hashtext(pp2.variant_id::text)) % 21 + 10) / 100.0) / s.step) * s.step as compare_at
  from public.product_prices pp2
  join public.pricing_tiers t on t.id = pp2.tier_id and not t.is_wholesale
  cross join lateral (select case when pp2.amount >= 1000 then 50 when pp2.amount >= 100 then 10
                                  when pp2.amount >= 20 then 5 else 1 end as step) s
  where pp2.amount > 0 and (pp2.compare_at_amount is null or pp2.compare_at_amount <= pp2.amount)
) x
where x.id = pp.id;

-- Options on sale in the shop that show as out of stock get the same 10 units of demo stock every
-- other option has (not a real count; the stock count before go-live replaces all of them).
with fixed as (
  update public.inventory_levels il
  set quantity = il.reserved + 10, updated_at = now()
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where v.id = il.variant_id and v.is_active and p.is_active and il.quantity - il.reserved <= 0
  returning il.variant_id, il.location_id
)
insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, notes)
select variant_id, location_id, 'adjustment', 10, 'manual', 'Demo stock (placeholder until the stock count)'
from fixed;
