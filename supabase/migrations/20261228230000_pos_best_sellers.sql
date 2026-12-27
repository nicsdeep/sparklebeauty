-- POS Quick Picks and Fast-Moving are the shop's best sellers. Since the roles switch-over a
-- cashier reads only their own sales, so their Quick Picks showed only what they had sold.
-- This returns the ranking alone (no quantities, amounts, customers or orders) to anyone who may
-- sell at the POS. Cancelled and test orders are left out, as everywhere.
create or replace function public.pos_best_sellers()
returns table (variant_id uuid, rank_90 integer, rank_7 integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission('pos.sell') then
    raise exception 'Only staff can use the POS.' using errcode = '42501';
  end if;
  return query
  with sold as (
    select i.variant_id as vid, sum(i.quantity) as q90,
           coalesce(sum(i.quantity) filter (where o.created_at >= now() - interval '7 days'), 0) as q7
    from public.order_items i join public.orders o on o.id = i.order_id
    where o.created_at >= now() - interval '90 days' and o.status <> 'cancelled' and not o.is_test and i.variant_id is not null
    group by i.variant_id
  )
  select s.vid, (row_number() over (order by s.q90 desc, s.vid))::integer,
         case when s.q7 > 0 then (row_number() over (order by s.q7 desc, s.vid))::integer end
  from sold s;
end;
$$;
revoke all on function public.pos_best_sellers() from public, anon;
grant execute on function public.pos_best_sellers() to authenticated;
