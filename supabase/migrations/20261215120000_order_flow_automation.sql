-- Fewer manual steps for orders (Nicholas, 2026-12-15: "simplify admin workflows ... fully automate").
--   1. An order paid at checkout skips "Confirm Order" and "Mark as Paid": its first step is "Start
--      Processing". A paid online order now takes 4 clicks (processing, packed, dispatched,
--      delivered) instead of 7. Unpaid orders (cash on delivery, pay at the shop) keep both steps.
--   2. A delivered order completes by itself 3 days after delivery, which awards its loyalty points
--      (until now an order nobody marked complete never earned them). Runs hourly with pg_cron.
-- advance_order() keeps its staff check and now calls advance_order_as(), which holds the steps
-- (copied from the live advance_order(), plus the skip) so the scheduled job can use them too.

create function public.advance_order_as(p_order_id uuid, p_note text, p_actor uuid)
 RETURNS order_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := p_actor;
  v_flow public.order_status[] := array['pending', 'confirmed', 'paid', 'processing', 'packed', 'dispatched', 'delivered', 'completed']::public.order_status[];
  v_order public.orders%rowtype;
  v_pos integer;
  v_next public.order_status;
  v_item record;
  v_points integer;
  v_msg text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  v_pos := array_position(v_flow, v_order.status);
  if v_pos is null or v_pos = array_length(v_flow, 1) then
    raise exception 'Order % is % and cannot move forward.', v_order.order_number, v_order.status;
  end if;
  v_next := v_flow[v_pos + 1];
  -- An order that is already paid (M-Pesa or card at checkout) needs no "confirm" or "mark as paid"
  -- step: the next step is preparing it.
  if v_order.payment_status = 'paid' and v_next in ('confirmed', 'paid') then
    v_next := 'processing';
  end if;

  if v_next = 'paid' and v_order.payment_status <> 'paid' then
    -- Staff confirm a cash payment (e.g. cash on delivery collected in advance or at the shop).
    update public.payments
    set status = 'paid', paid_at = now(),
        provider_reference = coalesce(provider_reference,
          case when method = 'mpesa' then public.mpesa_reference() else 'CASH-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)) end)
    where order_id = p_order_id and status = 'pending';
    update public.orders set payment_status = 'paid' where id = p_order_id;
  end if;

  if v_next = 'dispatched' then
    for v_item in select variant_id, quantity from public.order_items where order_id = p_order_id and variant_id is not null loop
      update public.inventory_levels
      set quantity = quantity - v_item.quantity, reserved = greatest(reserved - v_item.quantity, 0), updated_at = now()
      where variant_id = v_item.variant_id and location_id = public.main_location_id();
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
      values (v_item.variant_id, public.main_location_id(), 'sale', -v_item.quantity, 'order', p_order_id, 'Dispatched ' || v_order.order_number, v_uid);
    end loop;
  end if;

  if v_next = 'completed' and v_order.customer_id is not null then
    v_points := floor(v_order.total_amount / 100);
    if v_points > 0 then
      insert into public.loyalty_transactions (customer_id, order_id, points, reason)
      values (v_order.customer_id, p_order_id, v_points, 'Earned on order ' || v_order.order_number);
      update public.profiles set loyalty_points = loyalty_points + v_points, updated_at = now() where id = v_order.customer_id;
    end if;
  end if;

  update public.orders set status = v_next, updated_at = now() where id = p_order_id;
  insert into public.order_events (order_id, status, note, created_by) values (p_order_id, v_next, nullif(trim(p_note), ''), v_uid);
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'order.' || v_next, 'order', p_order_id, jsonb_build_object('order_number', v_order.order_number));

  v_msg := case v_next
    when 'confirmed' then 'Your order ' || v_order.order_number || ' has been confirmed.'
    when 'paid' then 'Payment for ' || v_order.order_number || ' is confirmed.'
    when 'processing' then 'We are preparing your order ' || v_order.order_number || '.'
    when 'packed' then 'Your order ' || v_order.order_number || ' is packed.'
    when 'dispatched' then case when v_order.delivery_method = 'pickup'
                                then 'Your order ' || v_order.order_number || ' is ready for pickup at the shop.'
                                else 'Your order ' || v_order.order_number || ' is on its way.' end
    when 'delivered' then 'Your order ' || v_order.order_number || ' has been delivered.'
    when 'completed' then 'Order ' || v_order.order_number || ' is complete'
                          || case when coalesce(v_points, 0) > 0 then '. You earned ' || v_points || ' loyalty points!' else '.' end
  end;
  perform public.notify_customer(p_order_id, 'Order update', v_msg);
  return v_next;
end;
$function$;

revoke execute on function public.advance_order_as(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.advance_order(p_order_id uuid, p_note text default null)
returns public.order_status
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'Only staff can update orders.' using errcode = '42501';
  end if;
  return public.advance_order_as(p_order_id, p_note, auth.uid());
end;
$$;

-- Delivered (or collected) at least 3 days ago: complete it. Returns how many were completed.
create function public.complete_delivered_orders()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
  v_n integer := 0;
begin
  for v_id in
    select o.id from public.orders o
    where o.status = 'delivered'
      and coalesce((select max(e.created_at) from public.order_events e where e.order_id = o.id and e.status = 'delivered'), o.updated_at)
          < now() - interval '3 days'
    order by o.created_at
  loop
    perform public.advance_order_as(v_id, 'Completed automatically 3 days after delivery', null);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke execute on function public.complete_delivered_orders() from public, anon, authenticated;

do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('complete-delivered-orders', '17 * * * *', 'select public.complete_delivered_orders()');
exception when others then
  raise notice 'pg_cron not available (%); delivered orders are completed by staff.', sqlerrm;
end
$cron$;
