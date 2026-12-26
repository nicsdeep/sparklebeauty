-- Refunds and part refunds after an order has left the shop (completeness gap C8).
-- Before dispatch an order is cancelled (cancel_order), which credits it in full. After dispatch
-- an admin records a refund here: which items came back, whether they go back on the shelf, how
-- the money was returned and why. Each refund issues its own credit note for exactly what was
-- refunded, so an order can now have several credit notes (still one tax invoice).

alter table public.invoices drop constraint invoices_order_id_kind_key;
create unique index invoices_one_invoice_per_order on public.invoices (order_id) where kind = 'invoice';
create index invoices_order_id_idx on public.invoices (order_id);

create table public.order_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  credit_note_id uuid references public.invoices(id),
  amount numeric(12,2) not null check (amount > 0),
  delivery_amount numeric(12,2) not null default 0 check (delivery_amount >= 0),
  method public.payment_method not null,
  reference text,
  reason text not null,
  -- [{order_item_id, product_name, sku, quantity, amount, restocked}]
  items jsonb not null default '[]',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index order_refunds_order_id_idx on public.order_refunds (order_id);
alter table public.order_refunds enable row level security;
-- Read: staff, and the customer whose order it is. Written only by refund_order().
create policy "order refunds read" on public.order_refunds for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.orders o where o.id = order_refunds.order_id and o.customer_id = (select auth.uid())));

create or replace function public.refund_order(
  p_order_id uuid, p_items jsonb, p_delivery boolean, p_method public.payment_method, p_reference text, p_reason text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_invoice public.invoices%rowtype;
  v_item public.order_items%rowtype;
  v_in jsonb;
  v_qty int;
  v_before int;
  v_incl boolean;
  v_gross numeric(12,2);
  v_tax numeric(12,2);
  v_disc numeric(12,2);
  v_amount numeric(12,2) := 0;
  v_delivery numeric(12,2) := 0;
  v_fee_tax numeric(12,2) := 0;
  v_previous numeric(12,2);
  v_lines jsonb := '[]';
  v_items jsonb := '[]';
  v_summary jsonb;
  v_full boolean;
  v_credit_id uuid;
  v_credit_number text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can refund an order.' using errcode = '42501';
  end if;
  if v_reason is null then raise exception 'Say why the order is being refunded.'; end if;
  if p_method = 'mpesa' and v_reference is null then
    raise exception 'Enter the M-Pesa code of the money sent back to the customer.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status not in ('dispatched', 'delivered', 'completed') then
    raise exception 'Order % is % and cannot be refunded here. Cancel it instead if it has not left the shop.', v_order.order_number, v_order.status;
  end if;
  if v_order.payment_status not in ('paid', 'partially_refunded') then
    raise exception 'Order % is not paid, so there is nothing to refund.', v_order.order_number;
  end if;
  v_incl := v_order.prices_include_vat;
  select coalesce(sum(amount), 0) into v_previous from public.order_refunds where order_id = p_order_id;

  for v_in in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    v_qty := (v_in->>'quantity')::int;
    if v_qty is null or v_qty < 1 then continue; end if;
    select * into v_item from public.order_items where id = (v_in->>'order_item_id')::uuid and order_id = p_order_id;
    if not found then raise exception 'That item is not on order %.', v_order.order_number; end if;
    select coalesce(sum((i->>'quantity')::int), 0) into v_before
    from public.order_refunds r, jsonb_array_elements(r.items) i
    where r.order_id = p_order_id and i->>'order_item_id' = v_item.id::text;
    if v_qty > v_item.quantity - v_before then
      raise exception 'Only % of % can still be refunded.', v_item.quantity - v_before, v_item.product_name;
    end if;
    -- This refund's share of the line, so that refunding every unit adds up to the line exactly.
    v_disc := round(v_item.discount_amount * (v_before + v_qty) / v_item.quantity, 2) - round(v_item.discount_amount * v_before / v_item.quantity, 2);
    v_tax := round(coalesce(v_item.tax_amount, 0) * (v_before + v_qty) / v_item.quantity, 2) - round(coalesce(v_item.tax_amount, 0) * v_before / v_item.quantity, 2);
    v_gross := round(v_item.line_total * (v_before + v_qty) / v_item.quantity, 2) - round(v_item.line_total * v_before / v_item.quantity, 2);
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'name', v_item.product_name, 'sku', v_item.sku, 'quantity', v_qty, 'unit_price', v_item.unit_price, 'amount', v_gross,
      'discount', v_disc,
      'taxable', case when v_incl then v_gross - v_disc - v_tax else v_gross - v_disc end,
      'tax_type', v_item.tax_type, 'tax_rate', v_item.tax_rate, 'tax', v_tax,
      'total', case when v_incl then v_gross - v_disc else v_gross - v_disc + v_tax end));
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'order_item_id', v_item.id, 'product_name', v_item.product_name, 'sku', v_item.sku, 'quantity', v_qty,
      'amount', case when v_incl then v_gross - v_disc else v_gross - v_disc + v_tax end,
      'restocked', coalesce((v_in->>'restock')::boolean, false) and v_item.variant_id is not null));
    v_amount := v_amount + case when v_incl then v_gross - v_disc else v_gross - v_disc + v_tax end;

    if coalesce((v_in->>'restock')::boolean, false) and v_item.variant_id is not null then
      update public.inventory_levels set quantity = quantity + v_qty, updated_at = now()
      where variant_id = v_item.variant_id and location_id = public.main_location_id();
      insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
      values (v_item.variant_id, public.main_location_id(), 'return', v_qty, 'order', p_order_id, 'Refund on ' || v_order.order_number, v_uid);
    end if;
  end loop;

  if coalesce(p_delivery, false) then
    if v_order.delivery_amount <= 0 then raise exception 'This order had no delivery fee.'; end if;
    if exists (select 1 from public.order_refunds where order_id = p_order_id and delivery_amount > 0) then
      raise exception 'The delivery fee was already refunded.';
    end if;
    v_fee_tax := v_order.tax_amount - (select coalesce(sum(tax_amount), 0) from public.order_items where order_id = p_order_id);
    v_delivery := case when v_incl then v_order.delivery_amount else v_order.delivery_amount + v_fee_tax end;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'name', 'Delivery', 'sku', null, 'quantity', 1, 'unit_price', v_order.delivery_amount, 'amount', v_order.delivery_amount, 'discount', 0,
      'taxable', case when v_incl then v_order.delivery_amount - v_fee_tax else v_order.delivery_amount end,
      'tax_type', public.effective_tax_type('B'), 'tax_rate', public.tax_rate('B'), 'tax', v_fee_tax, 'total', v_delivery));
    v_amount := v_amount + v_delivery;
  end if;

  if v_amount <= 0 then raise exception 'Choose at least one item, or the delivery fee, to refund.'; end if;
  if v_previous + v_amount > v_order.total_amount + 0.01 then
    raise exception 'That is more than what is left to refund on order % (KES %).', v_order.order_number, v_order.total_amount - v_previous;
  end if;
  v_full := v_previous + v_amount >= v_order.total_amount - 0.01;

  -- The credit note is written before the order changes, so the trigger that credits a cancelled
  -- order in full (issue_tax_documents) sees it and adds nothing.
  select * into v_invoice from public.invoices where order_id = p_order_id and kind = 'invoice';
  if found then
    select jsonb_object_agg(t, jsonb_build_object('rate', rate, 'taxable', taxable, 'tax', tax)) into v_summary
    from (select l->>'tax_type' as t, max((l->>'tax_rate')::numeric) as rate,
                 sum((l->>'taxable')::numeric) as taxable, sum((l->>'tax')::numeric) as tax
          from jsonb_array_elements(v_lines) l group by 1) s;
    insert into public.invoices (kind, invoice_number, order_id, original_invoice_id, seller_name, seller_kra_pin, buyer_name,
                                 buyer_phone, buyer_kra_pin, lines, tax_summary, subtotal, discount_amount, delivery_amount,
                                 tax_amount, total_amount, prices_include_vat, is_test)
    select 'credit_note', 'CN-' || nextval('public.invoice_number_seq'), p_order_id, v_invoice.id, v_invoice.seller_name,
           v_invoice.seller_kra_pin, v_invoice.buyer_name, v_invoice.buyer_phone, v_invoice.buyer_kra_pin, v_lines,
           coalesce(v_summary, '{}'),
           coalesce(sum((l->>'amount')::numeric) filter (where l->>'name' <> 'Delivery' or l->>'sku' is not null), 0),
           coalesce(sum((l->>'discount')::numeric), 0),
           case when coalesce(p_delivery, false) then v_order.delivery_amount else 0 end,
           coalesce(sum((l->>'tax')::numeric), 0), v_amount, v_incl, v_order.is_test
    from jsonb_array_elements(v_lines) l
    returning id, invoice_number into v_credit_id, v_credit_number;
  end if;

  insert into public.order_refunds (order_id, credit_note_id, amount, delivery_amount, method, reference, reason, items, created_by)
  values (p_order_id, v_credit_id, v_amount, v_delivery, p_method, v_reference, v_reason, v_items, v_uid);

  if v_full then
    update public.payments set status = 'refunded' where order_id = p_order_id and status = 'paid';
  end if;
  update public.orders
  set payment_status = case when v_full then 'refunded' else 'partially_refunded' end::public.payment_status,
      status = case when v_full then 'refunded'::public.order_status else status end,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_events (order_id, status, note, created_by)
  values (p_order_id, case when v_full then 'refunded'::public.order_status else v_order.status end,
          'Refunded KES ' || to_char(v_amount, 'FM999,999,990.00') || ': ' || v_reason, v_uid);
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'order.refunded', 'order', p_order_id,
          jsonb_build_object('order_number', v_order.order_number, 'amount', v_amount, 'full', v_full, 'method', p_method,
                             'reference', v_reference, 'reason', v_reason, 'credit_note', v_credit_number));
  if not v_order.is_test then
    perform public.notify_customer(p_order_id, case when v_full then 'Order refunded' else 'Part of your order was refunded' end,
      'KES ' || to_char(v_amount, 'FM999,999,990.00') || ' was refunded on order ' || v_order.order_number || '.');
  end if;
  return jsonb_build_object('amount', v_amount, 'full', v_full, 'credit_note', v_credit_number);
end;
$function$;

revoke all on function public.refund_order(uuid, jsonb, boolean, public.payment_method, text, text) from public, anon;
grant execute on function public.refund_order(uuid, jsonb, boolean, public.payment_method, text, text) to authenticated;
