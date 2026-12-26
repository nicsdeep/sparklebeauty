-- Rider or courier on the order, with proof of delivery (completeness gap D5).
-- Staff record who carries a delivery before it is dispatched (a rider's name, or the courier and
-- its waybill number) and who received it before it is marked delivered. advance_order_as() now
-- refuses those two steps without them; everything else in it is unchanged.

alter table public.orders
  add column delivered_by text,
  add column delivery_reference text,
  add column received_by text,
  add column received_at timestamptz;

create or replace function public.set_delivery_details(p_order_id uuid, p_delivered_by text, p_reference text, p_received_by text)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_by text := left(nullif(btrim(coalesce(p_delivered_by, '')), ''), 120);
  v_ref text := left(nullif(btrim(coalesce(p_reference, '')), ''), 120);
  v_received text := left(nullif(btrim(coalesce(p_received_by, '')), ''), 120);
begin
  if not public.is_admin() then
    raise exception 'Only staff can update orders.' using errcode = '42501';
  end if;
  -- Only what is given changes; the time of receipt is set when the receiver is first named.
  update public.orders
  set delivered_by = coalesce(v_by, delivered_by),
      delivery_reference = case when v_by is not null then v_ref else coalesce(v_ref, delivery_reference) end,
      received_at = case when v_received is not null and received_by is null then now() else received_at end,
      received_by = coalesce(v_received, received_by),
      updated_at = now()
  where id = p_order_id;
  if not found then
    raise exception 'Order not found.';
  end if;
end;
$function$;

revoke all on function public.set_delivery_details(uuid, text, text, text) from public, anon;
grant execute on function public.set_delivery_details(uuid, text, text, text) to authenticated;

CREATE OR REPLACE FUNCTION public.advance_order_as(p_order_id uuid, p_note text, p_actor uuid)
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

  -- Proof of delivery: who carries the order is recorded before it leaves, and who received it
  -- before it is marked delivered (set_delivery_details).
  if v_next = 'dispatched' and v_order.delivery_method <> 'pickup' and v_order.delivered_by is null then
    raise exception 'Enter the rider or courier taking order % before dispatching it.', v_order.order_number;
  end if;
  if v_next = 'delivered' and v_order.received_by is null then
    raise exception 'Enter who received order % before marking it delivered.', v_order.order_number;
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
    when 'completed' then 'Order ' || v_order.order_number || ' is complete.'
  end;
  perform public.notify_customer(p_order_id, 'Order update', v_msg);
  return v_next;
end;
$function$;
