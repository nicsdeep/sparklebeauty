-- Test orders' tax documents. The checkout smoke test pays for an order (simulated M-Pesa) and staff
-- cancel it as a test (orders.is_test, 2026-12-14), but paying issued a real tax invoice and the
-- refund a credit note, both waiting to be sent to KRA eTIMS. They are now marked as test documents:
-- the eTIMS sender must skip them (when it is built), and the invoice list leaves them out.
--   * invoices.is_test, default false; existing documents of test orders are marked;
--   * cancel_order(..., p_is_test => true) marks the order's documents (otherwise unchanged; copied
--     from the live definition).

alter table public.invoices add column is_test boolean not null default false;

update public.invoices i set is_test = true
from public.orders o
where o.id = i.order_id and o.is_test;

create index invoices_is_test_idx on public.invoices (is_test) where is_test;

CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id uuid, p_reason text DEFAULT NULL::text, p_is_test boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_item record;
begin
  if not public.is_admin() then
    raise exception 'Only staff can cancel orders.' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.status not in ('pending', 'confirmed', 'paid', 'processing', 'packed') then
    raise exception 'Order % is % and can no longer be cancelled.', v_order.order_number, v_order.status;
  end if;
  for v_item in select variant_id, quantity from public.order_items where order_id = p_order_id and variant_id is not null loop
    update public.inventory_levels set reserved = greatest(reserved - v_item.quantity, 0), updated_at = now()
    where variant_id = v_item.variant_id and location_id = public.main_location_id();
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
    values (v_item.variant_id, public.main_location_id(), 'release', -v_item.quantity, 'order', p_order_id, 'Cancelled ' || v_order.order_number, v_uid);
  end loop;
  update public.payments set status = case when status = 'paid' then 'refunded'::public.payment_status else 'failed'::public.payment_status end
  where order_id = p_order_id;
  update public.orders
  set status = 'cancelled', payment_status = case when payment_status = 'paid' then 'refunded'::public.payment_status else payment_status end,
      is_test = is_test or coalesce(p_is_test, false),
      updated_at = now()
  where id = p_order_id;
  insert into public.order_events (order_id, status, note, created_by) values (p_order_id, 'cancelled', nullif(trim(p_reason), ''), v_uid);
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'order.cancelled', 'order', p_order_id,
          jsonb_build_object('order_number', v_order.order_number, 'reason', p_reason, 'test', coalesce(p_is_test, false)));
  -- A test order's tax invoice and credit note (issued when it was paid and refunded) are test
  -- documents too: never reported to KRA eTIMS, and left out of the invoice list.
  if coalesce(p_is_test, false) then
    update public.invoices set is_test = true where order_id = p_order_id;
  end if;
  if not coalesce(p_is_test, false) then
    perform public.notify_customer(p_order_id, 'Order cancelled', 'Your order ' || v_order.order_number || ' was cancelled.');
  end if;
end;
$function$;
