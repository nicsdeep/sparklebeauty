-- A suspended sale that is opened, changed and suspended again stays the same suspended sale
-- (Nicholas, 2027-01-02). Until now the POS released the old one and made a new one, so the
-- sale showed twice (once as Released, once as Active) under two references.
--
-- pos_resuspend_sale() changes the one suspension in place, in one transaction: it locks the
-- suspension, locks every stock row it touches in id order, gives back the old hold, holds the
-- new cart, and replaces the items, customer, discount and name. The reference stays the same.
-- If the new cart cannot be held (not enough stock), nothing changes and the old hold stands.

create or replace function public.pos_resuspend_sale(
  p_id uuid,
  p_customer_id uuid,
  p_items jsonb,
  p_discount_pct numeric default 0,
  p_notes text default null
)
returns table (id uuid, reference text, expires_at timestamptz)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_loc uuid := public.main_location_id();
  v_s public.pos_suspensions%rowtype;
  v_expires timestamptz;
  v_customer public.profiles%rowtype;
  v_item record;
  v_line record;
  v_name text;
  v_avail integer;
  v_price numeric;
begin
  if not public.has_permission('pos.suspend') then
    raise exception 'Only staff can use the POS.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'The cart is empty.';
  end if;

  select * into v_s from public.pos_suspensions s where s.id = p_id for update;
  if not found or v_s.status <> 'active' then
    raise exception 'This suspension has already ended.';
  end if;
  -- Held for 24 hours from now, or until its own later time if it was extended.
  v_expires := greatest(v_s.expires_at, now() + interval '24 hours');

  if p_customer_id is not null then
    select * into v_customer from public.profiles where profiles.id = p_customer_id;
  end if;

  -- Every stock row of the old and the new cart, locked in id order.
  perform 1 from public.inventory_levels l
  where l.location_id = v_loc and l.variant_id in (
    select i.variant_id from public.pos_suspension_items i where i.suspension_id = p_id
    union
    select (x->>'variant_id')::uuid from jsonb_array_elements(p_items) x)
  order by l.variant_id for update;

  -- Give back the old hold.
  for v_item in select i.variant_id, i.quantity from public.pos_suspension_items i where i.suspension_id = p_id order by i.variant_id loop
    update public.inventory_levels set reserved = greatest(reserved - v_item.quantity, 0), updated_at = now()
    where variant_id = v_item.variant_id and location_id = v_loc;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
    values (v_item.variant_id, v_loc, 'release', -v_item.quantity, 'pos_suspension', p_id, 'Changed ' || v_s.reference, v_uid);
  end loop;
  delete from public.pos_suspension_items i where i.suspension_id = p_id;

  -- Hold the new cart.
  for v_line in
    select (x->>'variant_id')::uuid as variant_id, sum((x->>'quantity')::integer)::integer as qty
    from jsonb_array_elements(p_items) x group by 1 order by 1
  loop
    if v_line.qty is null or v_line.qty <= 0 then
      raise exception 'Invalid quantity in the cart.';
    end if;
    select p.name || coalesce(' – ' || v.name, '') into v_name
    from public.product_variants v join public.products p on p.id = v.product_id
    where v.id = v_line.variant_id and v.is_active and p.is_active;
    if not found then
      raise exception 'An item in the cart is no longer available.';
    end if;

    select quantity - reserved into v_avail
    from public.inventory_levels where variant_id = v_line.variant_id and location_id = v_loc
    for update;
    if coalesce(v_avail, 0) < v_line.qty then
      raise exception 'Only % left of %.', coalesce(v_avail, 0), v_name;
    end if;
    update public.inventory_levels set reserved = reserved + v_line.qty, updated_at = now()
    where variant_id = v_line.variant_id and location_id = v_loc;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
    values (v_line.variant_id, v_loc, 'reservation', v_line.qty, 'pos_suspension', p_id, 'Suspended ' || v_s.reference, v_uid);

    select pl.unit_price into v_price from public.price_line(p_customer_id, v_line.variant_id, v_line.qty) pl;
    insert into public.pos_suspension_items (suspension_id, variant_id, name, quantity, unit_price)
    values (p_id, v_line.variant_id, v_name, v_line.qty, coalesce(v_price, 0));
  end loop;

  update public.pos_suspensions s set
    customer_id = p_customer_id,
    customer_name = coalesce((select w.business_name from public.wholesale_accounts w where w.profile_id = p_customer_id), v_customer.full_name),
    customer_phone = v_customer.phone,
    discount_pct = coalesce(p_discount_pct, 0),
    notes = nullif(trim(p_notes), ''),
    expires_at = v_expires
  where s.id = p_id;

  insert into public.pos_suspension_events (suspension_id, action, expires_at, created_by) values (p_id, 'suspended', v_expires, v_uid);
  return query select p_id, v_s.reference, v_expires;
end;
$$;

revoke all on function public.pos_resuspend_sale(uuid, uuid, jsonb, numeric, text) from public, anon;
grant execute on function public.pos_resuspend_sale(uuid, uuid, jsonb, numeric, text) to authenticated, service_role;
