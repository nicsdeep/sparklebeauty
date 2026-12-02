-- Homepage "Popular Now": the shop's best sellers.
-- Visitors can't read other customers' orders (RLS), so this returns only product ids, ranked by
-- units sold in the last p_days days (cancelled orders and hidden products left out), and nothing
-- about orders or customers. Inputs are capped (1–48 ids, 1–365 days).

create function public.popular_product_ids(p_limit integer default 24, p_days integer default 90)
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select oi.product_id
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  join public.products p on p.id = oi.product_id
  where o.status <> 'cancelled'
    and o.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 365))
    and p.is_active
  group by oi.product_id
  order by sum(oi.quantity) desc, oi.product_id
  limit least(greatest(coalesce(p_limit, 24), 1), 48);
$$;

revoke execute on function public.popular_product_ids(integer, integer) from public;
grant execute on function public.popular_product_ids(integer, integer) to anon, authenticated;
