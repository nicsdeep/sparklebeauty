-- Test orders (Nicholas, 2026-12-14). The checkout smoke test places a real order on the live site
-- (payment is simulated), and staff can do the same to try the shop. Staff mark such an order as a
-- test when they cancel it: it is then cancelled like any other order (reserved stock released,
-- payment marked refunded), the customer gets no "Order cancelled" notification, and order lists
-- leave it out. Sales figures already leave out cancelled orders.

alter table public.orders add column is_test boolean not null default false;
comment on column public.orders.is_test is 'A test order (e.g. the checkout smoke test), cancelled and left out of order lists. Staff set it when they cancel an order as a test (cancel_order p_is_test).';

-- Partial index: lists filter on is_test = false, and test orders are few.
create index orders_is_test_idx on public.orders (created_at desc) where is_test;

drop function public.cancel_order(uuid, text);

create function public.cancel_order(p_order_id uuid, p_reason text default null, p_is_test boolean default false)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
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
  if not coalesce(p_is_test, false) then
    perform public.notify_customer(p_order_id, 'Order cancelled', 'Your order ' || v_order.order_number || ' was cancelled.');
  end if;
end;
$$;
revoke execute on function public.cancel_order(uuid, text, boolean) from public, anon;
grant execute on function public.cancel_order(uuid, text, boolean) to authenticated;
