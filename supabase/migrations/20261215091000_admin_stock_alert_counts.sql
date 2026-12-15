-- The admin bell's stock counts, counted in the database. Every admin page (and every background
-- prefetch of one) read all inventory_levels rows to count them in the app.
-- Same rule as before: out = nothing left after reservations; low = some left, at or under the
-- reorder level. Staff only (is_admin(): staff and admins).

create function public.admin_stock_alert_counts()
returns table (out_of_stock integer, low_stock integer)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  return query
    select count(*) filter (where l.quantity - l.reserved <= 0)::integer,
           count(*) filter (where l.quantity - l.reserved > 0 and l.quantity - l.reserved <= l.reorder_level)::integer
    from public.inventory_levels l;
end;
$$;

revoke execute on function public.admin_stock_alert_counts() from public;
grant execute on function public.admin_stock_alert_counts() to authenticated;
