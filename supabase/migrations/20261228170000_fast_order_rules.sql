-- The switch-over wrote the order rules so that the permission was worked out again for every
-- row, which made every page that reads orders slow (the live checks took 18 minutes, not 4).
-- Same rules, written so the permission is worked out once per query:
--   * people who work on orders, money or reports read every order;
--   * a cashier reads the sales they rang up; a customer reads their own;
--   * whatever hangs off an order is readable exactly when its order is.

alter policy "orders read" on public.orders using (
  customer_id = (select auth.uid())
  or (select public.has_any_permission(array['orders.view', 'pos.view_all', 'reports.view', 'payments.view', 'invoices.view']))
  or (created_by = (select auth.uid()) and (select public.has_permission('pos.sell')))
);

do $do$
declare
  t record;
begin
  for t in select * from (values
    ('order_items', 'order items read'), ('payments', 'payments read'), ('order_events', 'order events read'),
    ('order_refunds', 'order refunds read'), ('return_requests', 'return requests read'), ('invoices', 'invoices read')) as x(tbl, pol)
  loop
    execute format($f$alter policy %I on public.%I using (
      (select public.has_any_permission(array['orders.view', 'pos.view_all', 'reports.view', 'payments.view', 'invoices.view']))
      or exists (select 1 from public.orders o where o.id = %I.order_id))$f$, t.pol, t.tbl, t.tbl);
  end loop;
end
$do$;
