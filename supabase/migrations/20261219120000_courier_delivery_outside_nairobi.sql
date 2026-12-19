-- Delivery, as Nicholas set it on 2026-12-19: within Nairobi the shop delivers by bike for
-- store_settings.delivery_fee_nairobi (KES 300), free over free_delivery_threshold or to a free
-- area. The rest of Kenya goes by the customer's preferred courier, at the courier's charges,
-- so the shop adds nothing to the order and the customer names the courier at checkout
-- (kept in orders.shipping_address->>'courier'). delivery_fee_other is no longer read; the
-- next migration drops it once the app that reads it is gone.

create or replace function public.in_nairobi(p_delivery jsonb)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select coalesce(lower(trim(p_delivery->>'county')) = 'nairobi', false)
      or coalesce(lower(trim(p_delivery->>'city')) = 'nairobi', false);
$$;

create or replace function public.delivery_fee(p_method text, p_delivery jsonb, p_amount numeric)
returns numeric
language sql
stable
set search_path to 'public'
as $$
  select case
    when p_method = 'pickup' then 0
    when not public.in_nairobi(p_delivery) then 0
    when p_amount >= s.free_delivery_threshold then 0
    when exists (
      select 1 from unnest(s.free_delivery_areas) area
      where trim(area) <> ''
        and lower(concat_ws(' ', p_delivery->>'address_line1', p_delivery->>'address_line2', p_delivery->>'city'))
            like '%' || lower(trim(area)) || '%'
    ) then 0
    else s.delivery_fee_nairobi end
  from public.store_settings s;
$$;

-- place_order(): unchanged except that a delivery outside Nairobi must name its courier.
CREATE OR REPLACE FUNCTION public.place_order(p_items jsonb, p_contact jsonb, p_delivery jsonb, p_payment_method payment_method, p_promo_code text DEFAULT NULL::text, p_client_ref text DEFAULT NULL::text)
 RETURNS TABLE(order_id uuid, order_number text, total_amount numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_tier uuid;
  v_wholesale_account boolean;
  v_loc uuid := public.main_location_id();
  v_order uuid;
  v_number text;
  v_sub numeric(12,2) := 0;
  v_disc numeric(12,2) := 0;
  v_fee numeric(12,2) := 0;
  v_total numeric(12,2);
  v_method text := coalesce(p_delivery->>'method', 'delivery');
  v_promo public.promotions%rowtype;
  v_line record;
  v_info record;
  v_price record;
  v_avail integer;
  v_existing public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'Please sign in to place your order.' using errcode = '28000';
  end if;
  -- The same checkout sent again (its reply was lost): return the order it already placed.
  if p_client_ref is not null then
    if length(p_client_ref) > 64 then
      raise exception 'Invalid checkout reference.';
    end if;
    select * into v_existing from public.orders where client_ref = p_client_ref;
    if found then
      if v_existing.customer_id is distinct from v_uid then
        raise exception 'Invalid checkout reference.';
      end if;
      return query select v_existing.id, v_existing.order_number, v_existing.total_amount;
      return;
    end if;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if p_payment_method not in ('mpesa', 'cash', 'card') then
    raise exception 'Choose M-Pesa, card or cash on delivery.';
  end if;
  if coalesce(trim(p_contact->>'full_name'), '') = '' or coalesce(trim(p_contact->>'phone'), '') = '' then
    raise exception 'Please enter your name and phone number.';
  end if;
  if v_method not in ('delivery', 'pickup') then
    raise exception 'Invalid delivery option.';
  end if;
  if v_method = 'delivery' and (coalesce(trim(p_delivery->>'address_line1'), '') = '' or coalesce(trim(p_delivery->>'city'), '') = '') then
    raise exception 'Please enter your delivery address and town.';
  end if;
  if v_method = 'delivery' and not public.in_nairobi(p_delivery) and coalesce(trim(p_delivery->>'courier'), '') = '' then
    raise exception 'Please name your preferred courier for delivery outside Nairobi.';
  end if;

  select pricing_tier_id into v_tier from public.wholesale_accounts where profile_id = v_uid;
  v_wholesale_account := v_tier is not null;
  if v_tier is null then
    select id into v_tier from public.pricing_tiers where code = 'retail';
  end if;
  v_number := 'SPK-' || nextval('public.order_number_seq');

  insert into public.orders (order_number, customer_id, channel, status, payment_status, pricing_tier_id,
                             shipping_address, delivery_method, customer_name, customer_phone, customer_email, notes, client_ref)
  values (v_number, v_uid, case when v_wholesale_account then 'wholesale' else 'online' end::public.sales_channel, 'pending', 'pending', v_tier,
          case when v_method = 'delivery' then p_delivery - 'save' - 'method' else null end,
          v_method, trim(p_contact->>'full_name'), trim(p_contact->>'phone'), nullif(trim(p_contact->>'email'), ''),
          nullif(trim(p_delivery->>'notes'), ''), p_client_ref)
  returning id into v_order;

  for v_line in
    select (e->>'variant_id')::uuid as variant_id, sum((e->>'quantity')::int)::int as qty
    from jsonb_array_elements(p_items) e
    group by 1
  loop
    if v_line.qty is null or v_line.qty < 1 or v_line.qty > 500 then
      raise exception 'Invalid quantity in cart.';
    end if;

    select v.sku, p.id as product_id, p.name || coalesce(' – ' || v.name, '') as name
      into v_info
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = v_line.variant_id and v.is_active and p.is_active;
    if not found then
      raise exception 'An item in your cart is no longer available.';
    end if;
    select * into v_price from public.price_line(v_uid, v_line.variant_id, v_line.qty);
    if v_price.unit_price is null then
      raise exception 'An item in your cart is no longer available.';
    end if;

    -- Row lock: two checkouts for the last items are served one after the other.
    select quantity - reserved into v_avail
    from public.inventory_levels where variant_id = v_line.variant_id and location_id = v_loc
    for update;
    if coalesce(v_avail, 0) < v_line.qty then
      raise exception 'Only % left of %. Please update your cart.', coalesce(v_avail, 0), v_info.name;
    end if;

    update public.inventory_levels set reserved = reserved + v_line.qty, updated_at = now()
    where variant_id = v_line.variant_id and location_id = v_loc;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
    values (v_line.variant_id, v_loc, 'reservation', v_line.qty, 'order', v_order, 'Reserved for ' || v_number, v_uid);

    insert into public.order_items (order_id, variant_id, product_id, product_name, sku, quantity, unit_price, line_total, price_rule)
    values (v_order, v_line.variant_id, v_info.product_id, v_info.name, v_info.sku, v_line.qty, v_price.unit_price,
            v_price.unit_price * v_line.qty, v_price.rule);
    v_sub := v_sub + v_price.unit_price * v_line.qty;
  end loop;

  if nullif(trim(p_promo_code), '') is not null then
    select * into v_promo from public.promotions
    where upper(code) = upper(trim(p_promo_code)) and is_active
      and starts_at <= now() and (ends_at is null or ends_at > now());
    if not found then
      raise exception 'Promo code % is not valid.', upper(trim(p_promo_code));
    end if;
    if v_sub < v_promo.minimum_order_amount then
      raise exception 'Promo code % needs a minimum order of KES %.', v_promo.code, to_char(v_promo.minimum_order_amount, 'FM999,999');
    end if;
    v_disc := least(v_sub, case when v_promo.discount_type = 'percentage'
                                 then round(v_sub * v_promo.discount_value / 100)
                                 else v_promo.discount_value end);
  end if;

  v_fee := public.delivery_fee(v_method, p_delivery, v_sub - v_disc);
  v_total := v_sub - v_disc + v_fee;

  update public.orders
  set subtotal = v_sub, discount_amount = v_disc, delivery_amount = v_fee, total_amount = v_total,
      promotion_id = case when v_disc > 0 then v_promo.id end
  where id = v_order;
  v_total := public.apply_order_tax(v_order);

  insert into public.payments (order_id, method, status, amount) values (v_order, p_payment_method, 'pending', v_total);
  insert into public.order_events (order_id, status, note, created_by) values (v_order, 'pending', 'Order placed online', v_uid);

  update public.profiles
  set full_name = coalesce(nullif(full_name, ''), trim(p_contact->>'full_name')),
      phone = coalesce(nullif(phone, ''), trim(p_contact->>'phone'))
  where id = v_uid;
  if v_method = 'delivery' and coalesce((p_delivery->>'save')::boolean, false)
     and not exists (select 1 from public.customer_addresses
                     where user_id = v_uid and lower(address_line1) = lower(trim(p_delivery->>'address_line1'))) then
    insert into public.customer_addresses (user_id, label, recipient_name, phone, address_line1, address_line2, city, county,
                                           is_default)
    values (v_uid, 'Home', trim(p_contact->>'full_name'), trim(p_contact->>'phone'), trim(p_delivery->>'address_line1'),
            nullif(trim(p_delivery->>'address_line2'), ''), trim(p_delivery->>'city'), nullif(trim(p_delivery->>'county'), ''),
            not exists (select 1 from public.customer_addresses where user_id = v_uid));
  end if;

  perform public.notify_customer(v_order, 'Order received', 'We have received order ' || v_number || '.');
  return query select v_order, v_number, v_total;
end;
$function$;
