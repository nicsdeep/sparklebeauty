-- Roles switch-over: every "any staff" rule and action now follows the ticks in role_permissions
-- (the owner's brief, 2026-12-27; Nicholas approved the build 2026-12-28).
--   * is_admin() means "a team member" (any internal role); it no longer grants anything by itself
--     beyond reading shared look-up data. What a person may do is has_permission('<key>').
--   * The old `staff` accounts become cashiers (least access; nobody is promoted).
--   * Completed sales are locked: no account can write orders, order_items or payments directly.
--     They change only through the recorded functions (cancel, refund, advance, POS sale).
--   * Changing a price needs products.price; a POS discount needs pos.discount and its limit.

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role <> 'customer');
$$;

create or replace function public.has_any_permission(p_keys text[])
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select exists (select 1 from unnest(p_keys) k where public.has_permission(k))
$$;
revoke all on function public.has_any_permission(text[]) from public, anon;
grant execute on function public.has_any_permission(text[]) to authenticated;

update public.profiles set role = 'cashier' where role = 'staff';

-- 1. Policies. Each table's read rule and write rule get the permission that governs them.
do $do$
declare
  m record; p record; v_using text; v_check text; v_old text;
begin
  for m in
    select * from (values
      ('activity_log', 'r', 'is_admin()', $$public.has_permission('settings.audit')$$),
      ('error_log', 'r', 'is_admin()', $$public.has_permission('settings.audit')$$),
      ('announcements', 'rw', 'is_role_admin()', $$public.has_permission('settings.content')$$),
      ('hero_banners', 'rw', 'is_role_admin()', $$public.has_permission('settings.content')$$),
      ('brands', 'w', 'is_admin()', $$public.has_permission('products.edit')$$),
      ('categories', 'w', 'is_admin()', $$public.has_permission('products.edit')$$),
      ('products', 'w', 'is_admin()', $$public.has_permission('products.edit')$$),
      ('product_variants', 'w', 'is_admin()', $$public.has_permission('products.edit')$$),
      ('product_label_audit', 'w', 'is_admin()', $$public.has_permission('products.edit')$$),
      ('product_label_audit', 'w', 'is_role_admin()', $$public.has_permission('products.edit')$$),
      ('product_reviews', 'w', 'is_admin()', $$public.has_permission('products.edit')$$),
      ('product_prices', 'w', 'is_admin()', $$public.has_any_permission(array['products.price','products.edit'])$$),
      ('pricing_tiers', 'w', 'is_admin()', $$public.has_permission('wholesale.manage')$$),
      ('customer_prices', 'r', 'is_admin()', $$public.has_any_permission(array['wholesale.view','customers.view'])$$),
      ('customer_prices', 'w', 'is_admin()', $$public.has_permission('wholesale.manage')$$),
      ('wholesale_accounts', 'r', 'is_admin()', $$public.has_any_permission(array['wholesale.view','customers.view','pos.sell'])$$),
      ('wholesale_accounts', 'w', 'is_admin()', $$public.has_permission('wholesale.manage')$$),
      ('promotions', 'r', 'is_admin()', $$public.has_permission('promotions.view')$$),
      ('promotions', 'w', 'is_admin()', $$public.has_permission('promotions.manage')$$),
      ('customer_addresses', 'r', 'is_admin()', $$public.has_any_permission(array['customers.view','orders.view'])$$),
      ('customer_notes', 'rw', 'is_admin()', $$public.has_permission('customers.manage')$$),
      ('profiles', 'w', 'is_admin()', $$public.has_permission('customers.manage')$$),
      ('inventory_levels', 'rw', 'is_admin()', $$public.has_permission('inventory.adjust')$$),
      ('inventory_locations', 'rw', 'is_admin()', $$public.has_permission('inventory.adjust')$$),
      ('stock_movements', 'rw', 'is_admin()', $$public.has_permission('inventory.adjust')$$),
      ('email_outbox', 'rw', 'is_admin()', $$public.is_role_admin()$$),
      ('payment_callbacks', 'r', 'is_admin()', $$public.has_permission('payments.view')$$),
      ('payment_transactions', 'r', 'is_admin()', $$public.has_permission('payments.view')$$),
      ('till_closes', 'r', 'is_role_admin()', $$public.has_permission('pos.view_all')$$),
      ('pos_suspensions', 'r', 'is_admin()', $$public.has_permission('pos.sell')$$),
      ('pos_suspension_items', 'r', 'is_admin()', $$public.has_permission('pos.sell')$$),
      ('pos_suspension_events', 'r', 'is_admin()', $$public.has_permission('pos.sell')$$),
      -- An order is read by people who work on orders, money or reports; a cashier reads only the sales they rang up.
      ('orders', 'r', 'is_admin()', $$(public.has_any_permission(array['orders.view','pos.view_all','reports.view','payments.view','invoices.view']) or (created_by = (select auth.uid()) and public.has_permission('pos.sell')))$$),
      -- Everything that hangs off an order is readable exactly when its order is (the orders rule applies inside).
      ('order_items', 'r', 'is_admin()', $$(public.is_admin() and exists (select 1 from public.orders o where o.id = order_id))$$),
      ('payments', 'r', 'is_admin()', $$(public.is_admin() and exists (select 1 from public.orders o where o.id = order_id))$$),
      ('order_events', 'r', 'is_admin()', $$(public.is_admin() and exists (select 1 from public.orders o where o.id = order_id))$$),
      ('order_refunds', 'r', 'is_admin()', $$(public.is_admin() and exists (select 1 from public.orders o where o.id = order_id))$$),
      ('return_requests', 'r', 'is_admin()', $$(public.is_admin() and exists (select 1 from public.orders o where o.id = order_id))$$),
      ('invoices', 'r', 'is_admin()', $$(public.is_admin() and exists (select 1 from public.orders o where o.id = order_id))$$)
    ) as t(tbl, kind, old_call, new_call)
  loop
    for p in
      select pol.polname, pol.polcmd, pg_get_expr(pol.polqual, pol.polrelid) as q, pg_get_expr(pol.polwithcheck, pol.polrelid) as c
      from pg_policy pol join pg_class cl on cl.oid = pol.polrelid join pg_namespace n on n.oid = cl.relnamespace
      where n.nspname = 'public' and cl.relname = m.tbl
        and ((m.kind like '%r%' and pol.polcmd = 'r') or (m.kind like '%w%' and pol.polcmd in ('a', 'w', 'd')) or (m.kind = 'rw' and pol.polcmd = '*'))
    loop
      -- pg_get_expr prints "( SELECT is_admin() AS is_admin)"; swap the call and its alias.
      v_old := replace(m.old_call, '()', '');
      -- Through a marker, so a new rule that itself calls is_admin() is not replaced a second time.
      v_using := replace(replace(replace(p.q, m.old_call || ' AS ' || v_old, '@@ AS allowed'), m.old_call, '@@'), '@@', m.new_call);
      v_check := replace(replace(replace(p.c, m.old_call || ' AS ' || v_old, '@@ AS allowed'), m.old_call, '@@'), '@@', m.new_call);
      if v_using is distinct from p.q or v_check is distinct from p.c then
        execute format('alter policy %I on public.%I %s %s', p.polname, m.tbl,
          case when v_using is not null then 'using (' || v_using || ')' else '' end,
          case when v_check is not null then 'with check (' || v_check || ')' else '' end);
      end if;
    end loop;
  end loop;
end
$do$;

-- 2. Completed sales are locked: only the recorded functions write these tables.
drop policy "orders insert (staff)" on public.orders;
drop policy "orders update (staff)" on public.orders;
drop policy "orders delete (staff)" on public.orders;
drop policy "order items insert (staff)" on public.order_items;
drop policy "order items update (staff)" on public.order_items;
drop policy "order items delete (staff)" on public.order_items;
drop policy "payments insert (staff)" on public.payments;
drop policy "payments update (staff)" on public.payments;
drop policy "payments delete (staff)" on public.payments;

-- 3. Reading, where the one old rule covered reading and writing together.
create policy "inventory levels read (team)" on public.inventory_levels for select to authenticated
  using ((select public.has_any_permission(array['inventory.view','products.view','orders.view','pos.sell'])));
create policy "inventory locations read (team)" on public.inventory_locations for select to authenticated
  using ((select public.is_admin()));
create policy "stock movements read (team)" on public.stock_movements for select to authenticated
  using ((select public.has_permission('inventory.view')));
create policy "customer notes read (team)" on public.customer_notes for select to authenticated
  using ((select public.has_permission('customers.view')));

-- 4. Functions: the guard at the top of each becomes the permission for that action.
do $do$
declare
  m record; v_def text; v_new text;
begin
  for m in
    select * from (values
      ('adjust_stock', 'is_admin()', $$has_permission('inventory.adjust')$$),
      ('admin_create_customer', 'is_admin()', $$has_any_permission(array['customers.lookup','customers.manage'])$$),
      ('admin_set_customer_login', 'is_admin()', $$has_permission('customers.manage')$$),
      ('admin_create_product', 'is_admin()', $$has_permission('products.edit')$$),
      ('admin_update_product', 'is_admin()', $$has_permission('products.edit')$$),
      ('advance_order', 'is_admin()', $$has_permission('orders.fulfil')$$),
      ('set_delivery_details', 'is_admin()', $$has_permission('orders.fulfil')$$),
      ('set_delivery_estimate', 'is_admin()', $$has_permission('orders.fulfil')$$),
      ('cancel_order', 'is_admin()', $$has_permission('orders.cancel')$$),
      ('decide_return', 'is_admin()', $$has_permission('orders.returns')$$),
      ('refund_order', 'is_role_admin()', $$has_permission('orders.refund')$$),
      ('payment_link', 'is_admin()', $$has_permission('payments.match')$$),
      ('payment_resolve', 'is_admin()', $$has_permission('payments.match')$$),
      ('pos_quote', 'is_admin()', $$has_permission('pos.sell')$$),
      ('pos_price_sheet', 'is_admin()', $$has_permission('pos.sell')$$),
      ('pos_complete_sale', 'is_admin()', $$has_permission('pos.sell')$$),
      ('pos_complete_suspended_sale', 'is_admin()', $$has_permission('pos.sell')$$),
      ('pos_suspend_sale', 'is_admin()', $$has_permission('pos.suspend')$$),
      ('pos_extend_suspension', 'is_admin()', $$has_permission('pos.suspend')$$),
      ('pos_release_suspension', 'is_admin()', $$has_permission('pos.suspend')$$),
      ('close_till', 'is_admin()', $$has_permission('pos.close_till')$$),
      ('till_summary', 'is_admin()', $$has_permission('pos.close_till')$$),
      ('till_summary', 'is_role_admin()', $$has_permission('pos.view_all')$$),
      ('admin_save_staff_user', $$if p_role not in ('staff', 'admin') then$$, $$if p_role not in ('admin', 'manager', 'associate_manager', 'cashier') then$$),
      ('admin_save_staff_user', 'Team members must be staff or admin.', 'Choose Admin, Manager, Associate Manager or Cashier.')
    ) as t(fn, old_text, new_text)
  loop
    select pg_get_functiondef(p.oid) into strict v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = m.fn;
    v_new := replace(v_def, m.old_text, m.new_text);
    if v_new = v_def then
      raise exception 'Nothing to replace in %: %', m.fn, m.old_text;
    end if;
    execute v_new;
  end loop;
end
$do$;

-- 5. A POS discount needs the permission, and stays within the limit the Admin typed.
create or replace function public.guard_order_discount()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_limit numeric;
begin
  if new.channel::text <> 'pos' or coalesce(new.discount_amount, 0) <= 0 or auth.uid() is null then
    return new;
  end if;
  if not public.has_permission('pos.discount') then
    raise exception 'You are not allowed to give a discount. Ask a manager.' using errcode = '42501';
  end if;
  v_limit := public.permission_limit('pos.discount');
  if v_limit is not null and new.discount_amount > round(new.subtotal * v_limit / 100, 2) + 1 then
    raise exception 'That discount is above your limit of % percent.', trim(to_char(v_limit, 'FM990.99'), '.') using errcode = '42501';
  end if;
  return new;
end;
$function$;
create trigger guard_order_discount before insert on public.orders
  for each row execute function public.guard_order_discount();

-- 6. Changing or removing a price needs products.price, whichever screen or function does it.
create or replace function public.guard_price_change()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if auth.uid() is null or public.has_permission('products.price') then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' or new.amount is distinct from old.amount or new.compare_at_amount is distinct from old.compare_at_amount then
    raise exception 'You are not allowed to change prices. Ask a manager.' using errcode = '42501';
  end if;
  return new;
end;
$function$;
create trigger guard_price_change before update or delete on public.product_prices
  for each row execute function public.guard_price_change();

-- 7. Only an Admin creates or changes a team role (unchanged), and the trigger now knows the new names.
--    (guard_profile_privileges already compares against 'customer' and is_role_admin(); nothing to change.)
