-- A real M-Pesa request from the POS (C6). Until now a cashier typed the code from the customer's
-- message, checked only for its shape and for reuse. Now the POS sends the same M-Pesa Express
-- request as checkout, and the sale is recorded only after Safaricom confirms the money.
--
-- 1. The server checks the cashier and the sale (payment_pos_stk_check), sends the request and
--    records it (payment_pos_stk_record): a payment_transactions row with pos_client_ref, the
--    sale's one reference (orders.client_ref), and no order yet.
-- 2. Safaricom's answer goes through payment_stk_result() like every other request: the same
--    checks, the same audit trail. A confirmed POS request is held as 'unmatched' ("Paid at the
--    POS. Waiting for the sale to be recorded."), so it is visible under Needs matching until used.
-- 3. pos_complete_sale() takes it as that sale's M-Pesa payment: confirmed by Safaricom, same
--    sale reference, same amount, not used before. It locks the row, records the payment with
--    Safaricom's receipt code and links the two. Nothing in the browser marks anything paid.
-- 4. The cashier's screen reads its own request with pos_mpesa_status().
--
-- Real requests are sent only while store_settings.mpesa_live is on. A typed code still works
-- for a customer who paid the shop's number directly (confirmed later by C2B, as before).

alter table public.payment_transactions add column pos_client_ref text;
comment on column public.payment_transactions.pos_client_ref is
  'Set for a request sent from the POS: the reference of the sale it pays for (orders.client_ref).';
create index payment_transactions_pos_ref_idx on public.payment_transactions (pos_client_ref) where pos_client_ref is not null;

-- May this cashier send a request for this sale now? Server only.
create or replace function public.payment_pos_stk_check(p_user uuid, p_client_ref text, p_phone text, p_amount numeric)
returns table (amount numeric, existing_id uuid, existing_status text)
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_role text;
  v_tx public.payment_transactions%rowtype;
begin
  select role::text into v_role from public.profiles where id = p_user;
  if v_role is null or not (v_role = 'admin' or coalesce((select rp.allowed from public.role_permissions rp
       where rp.role::text = v_role and rp.permission = 'pos.sell'), false)) then
    raise exception 'Only staff can use the POS.' using errcode = '42501';
  end if;
  if not coalesce((select mpesa_live from public.store_settings), false) then
    raise exception 'Real M-Pesa is not switched on yet. Enter the customer''s M-Pesa code instead.';
  end if;
  if p_client_ref is null or length(p_client_ref) not between 8 and 64 then
    raise exception 'This sale has no reference. Refresh the page and try again.';
  end if;
  if exists (select 1 from public.orders where client_ref = p_client_ref) then
    raise exception 'This sale was already recorded.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount <> ceil(p_amount) then
    raise exception 'An M-Pesa request is for whole shillings, KES 1 or more.';
  end if;
  if p_amount > 250000 then
    raise exception 'M-Pesa takes at most KES 250,000 in one payment. Split the sale.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stk:' || p_client_ref, 0));
  -- Money already received for this sale and amount, or a request still on the phone: hand that
  -- one back instead of asking the customer to pay twice.
  select * into v_tx from public.payment_transactions t
  where t.pos_client_ref = p_client_ref and t.source = 'stk' and t.order_id is null and t.amount = p_amount
    and ((t.status = 'unmatched' and t.verified_at is not null)
      or (t.status = 'pending' and t.phone = p_phone and t.created_at > now() - interval '70 seconds'))
  order by (t.status = 'unmatched') desc, t.created_at desc limit 1;
  if found then
    return query select v_tx.amount, v_tx.id, v_tx.status;
    return;
  end if;
  if (select count(*) from public.payment_transactions t where t.pos_client_ref = p_client_ref and t.created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Too many M-Pesa requests for this sale. Take another way to pay, or start the sale again.';
  end if;
  return query select p_amount, null::uuid, null::text;
end;
$function$;

-- Records the request that was sent (or Safaricom's refusal). Server only.
create or replace function public.payment_pos_stk_record(p_user uuid, p_client_ref text, p_phone text, p_amount numeric,
  p_merchant_request_id text, p_checkout_request_id text, p_error text, p_payload jsonb)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  insert into public.payment_transactions (source, status, amount, phone, account_reference, merchant_request_id, checkout_request_id,
                                           result_desc, initiated_by, pos_client_ref)
  values ('stk', case when p_checkout_request_id is null then 'failed' else 'pending' end, p_amount, p_phone, 'POS',
          p_merchant_request_id, p_checkout_request_id, p_error, p_user, p_client_ref)
  returning id into v_id;
  insert into public.payment_callbacks (kind, transaction_id, outcome, payload)
  values ('stk_request', v_id, case when p_checkout_request_id is null then 'rejected' else 'accepted' end, coalesce(p_payload, '{}'));
  return v_id;
end;
$function$;

revoke all on function public.payment_pos_stk_check(uuid, text, text, numeric) from public, anon, authenticated;
revoke all on function public.payment_pos_stk_record(uuid, text, text, numeric, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.payment_pos_stk_check(uuid, text, text, numeric) to service_role;
grant execute on function public.payment_pos_stk_record(uuid, text, text, numeric, text, text, text, jsonb) to service_role;

-- The cashier's own request, for their screen (they cannot read payment_transactions).
create or replace function public.pos_mpesa_status(p_prompt uuid)
returns table (status text, amount numeric, receipt text, result_code text, checkout_request_id text, created_at timestamptz, checked_at timestamptz)
language sql stable security definer set search_path to 'public'
as $function$
  select case when t.status = 'unmatched' and t.verified_at is not null and t.order_id is null then 'received'
              when t.status = 'unmatched' then 'problem' else t.status end,
         t.amount, t.mpesa_receipt, t.result_code, t.checkout_request_id, t.created_at, t.checked_at
  from public.payment_transactions t
  where t.id = p_prompt and t.pos_client_ref is not null and t.initiated_by = auth.uid() and public.has_permission('pos.sell')
$function$;
revoke all on function public.pos_mpesa_status(uuid) from public, anon;
grant execute on function public.pos_mpesa_status(uuid) to authenticated;

-- Safaricom's answer: a confirmed POS request is held for its sale. The rest is unchanged.
CREATE OR REPLACE FUNCTION public.payment_stk_result(p_checkout_request_id text, p_kind text, p_result_code integer, p_result_desc text, p_receipt text, p_amount numeric, p_phone text, p_transaction_at timestamp with time zone, p_verified boolean, p_payload jsonb, p_source_ip text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tx public.payment_transactions%rowtype;
  v_order public.orders%rowtype;
  v_status text;
  v_receipt text := nullif(upper(btrim(p_receipt)), '');
  v_problem text;
  -- Who confirmed the success: the callback itself (checked by the route) or Safaricom's status query.
  v_verifier text := case when p_kind = 'stk_callback' then 'stk_callback' else 'stk_query' end;
begin
  select * into v_tx from public.payment_transactions where checkout_request_id = p_checkout_request_id for update;
  if not found then
    insert into public.payment_callbacks (kind, outcome, source_ip, payload) values (p_kind, 'unknown_request', p_source_ip, coalesce(p_payload, '{}'));
    return 'unknown';
  end if;

  -- A receipt code that arrives after the attempt was already settled by the status query.
  if v_tx.status in ('paid', 'unmatched') and v_tx.mpesa_receipt is null and v_receipt is not null
     and not exists (select 1 from public.payment_transactions where mpesa_receipt = v_receipt) then
    update public.payment_transactions set mpesa_receipt = v_receipt, transaction_at = coalesce(p_transaction_at, transaction_at),
      updated_at = now() where id = v_tx.id;
    if v_tx.status = 'paid' and v_tx.payment_id is not null then
      update public.payments set provider_reference = v_receipt where id = v_tx.payment_id and provider_reference is null;
    end if;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'receipt_added', p_source_ip, coalesce(p_payload, '{}'));
    return v_tx.status;
  end if;
  if v_tx.status <> 'pending' then
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'duplicate', p_source_ip, coalesce(p_payload, '{}'));
    return v_tx.status;
  end if;

  if p_result_code is null then -- the query says Safaricom is still processing it (or couldn't say)
    if v_tx.created_at < now() - interval '1 day' then
      update public.payment_transactions
      set status = 'timeout', result_desc = 'No answer from Safaricom after a day. Check the M-Pesa statement before asking the customer to pay again.',
          checked_at = now(), updated_at = now()
      where id = v_tx.id;
      insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
      values (p_kind, v_tx.id, 'timeout', p_source_ip, coalesce(p_payload, '{}'));
      return 'timeout';
    end if;
    update public.payment_transactions set checked_at = now() where id = v_tx.id;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'still_pending', p_source_ip, coalesce(p_payload, '{}'));
    return 'pending';
  end if;

  if p_result_code <> 0 then
    v_status := case when p_result_code = 1032 then 'cancelled' when p_result_code in (1037, 1019) then 'timeout' else 'failed' end;
    update public.payment_transactions
    set status = v_status, result_code = p_result_code::text, result_desc = left(p_result_desc, 500), checked_at = now(), updated_at = now()
    where id = v_tx.id;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, v_status, p_source_ip, coalesce(p_payload, '{}'));
    return v_status;
  end if;

  -- Success reported. Keep what the callback says (receipt, phone, time); a receipt code already
  -- in the ledger is never stored twice.
  if v_receipt is not null and v_tx.mpesa_receipt is null
     and not exists (select 1 from public.payment_transactions where mpesa_receipt = v_receipt) then
    v_tx.mpesa_receipt := v_receipt;
  end if;
  update public.payment_transactions
  set mpesa_receipt = v_tx.mpesa_receipt, result_code = '0', result_desc = left(p_result_desc, 500),
      phone = coalesce(p_phone, phone), transaction_at = coalesce(p_transaction_at, transaction_at), checked_at = now(), updated_at = now()
  where id = v_tx.id;

  if p_amount is not null and p_amount <> v_tx.amount then
    v_problem := 'Amount paid (KES ' || p_amount || ') differs from the amount requested (KES ' || v_tx.amount || ').';
  elsif not coalesce(p_verified, false) then
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'awaiting_verification', p_source_ip, coalesce(p_payload, '{}'));
    return 'pending';
  end if;

  -- A request sent from the POS has no order yet. Safaricom has confirmed the money; it is held
  -- for its sale (pos_complete_sale links it). Until then it shows under Needs matching, so a
  -- payment whose sale is never recorded is seen and refunded, never lost.
  if v_problem is null and v_tx.pos_client_ref is not null then
    update public.payment_transactions
    set status = 'unmatched', verified_at = now(), verified_by = v_verifier, updated_at = now(),
        result_desc = 'Paid at the POS. Waiting for the sale to be recorded.'
    where id = v_tx.id;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'pos_paid', p_source_ip, coalesce(p_payload, '{}'));
    return 'unmatched';
  end if;

  if v_problem is null then
    select * into v_order from public.orders where id = v_tx.order_id for update;
    if not found then
      v_problem := 'The order no longer exists.';
    elsif v_order.status = 'cancelled' then
      v_problem := 'Order ' || v_order.order_number || ' was cancelled before the payment arrived.';
    elsif v_order.payment_status = 'paid' then
      v_problem := 'Order ' || v_order.order_number || ' was already paid: this is a second payment.';
    elsif public.mpesa_amount(v_order.total_amount) <> v_tx.amount then
      v_problem := 'Order ' || v_order.order_number || ' total changed to KES ' || v_order.total_amount || '.';
    elsif v_tx.payment_id is null or not exists (select 1 from public.payments where id = v_tx.payment_id and status = 'pending') then
      v_problem := 'Order ' || v_order.order_number || ' has no M-Pesa payment waiting.';
    end if;
  end if;

  if v_problem is not null then
    update public.payment_transactions
    set status = 'unmatched', result_desc = v_problem, verified_at = case when p_verified then now() end,
        verified_by = case when p_verified then v_verifier end, updated_at = now()
    where id = v_tx.id;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'unmatched', p_source_ip, coalesce(p_payload, '{}'));
    return 'unmatched';
  end if;

  update public.payment_transactions set status = 'paid', verified_at = now(), verified_by = v_verifier, updated_at = now()
  where id = v_tx.id;
  perform public.payment_settle(v_order.id, v_tx.payment_id, v_tx.mpesa_receipt,
    'M-Pesa payment of KES ' || to_char(v_tx.amount, 'FM999,999') || ' received from ' || coalesce(p_phone, v_tx.phone)
      || coalesce(' (' || v_tx.mpesa_receipt || ')', ' (confirmed by Safaricom; receipt code to follow)'), v_tx.initiated_by);
  insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
  values (p_kind, v_tx.id, 'paid', p_source_ip, coalesce(p_payload, '{}'));
  return 'paid';
end;
$function$;

-- The sale takes a confirmed POS request as its M-Pesa payment. The rest is unchanged.
CREATE OR REPLACE FUNCTION public.pos_complete_sale(p_customer_id uuid, p_items jsonb, p_discount numeric, p_payments jsonb, p_client_ref text DEFAULT NULL::text, p_offline_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(order_id uuid, order_number text, total_amount numeric, change_due numeric, payments jsonb, duplicate boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_tier public.pricing_tiers%rowtype;
  v_wholesale_account boolean := false;
  v_loc uuid := public.main_location_id();
  v_order uuid;
  v_number text;
  v_sub numeric(12,2) := 0;
  v_disc numeric(12,2) := coalesce(p_discount, 0);
  v_total numeric(12,2);
  v_line record;
  v_info record;
  v_price record;
  v_avail integer;
  v_customer public.profiles%rowtype;
  v_existing public.orders%rowtype;
  v_pay record;
  v_cash numeric(12,2) := 0;
  v_other numeric(12,2) := 0;
  v_change numeric(12,2);
  v_ref text;
  v_used text;
  v_recorded jsonb := '[]'::jsonb;
  v_summary text := '';
  v_tx public.payment_transactions%rowtype;
  v_pid uuid;
begin
  if not public.has_permission('pos.sell') then
    raise exception 'Only staff can use the POS.' using errcode = '42501';
  end if;

  -- A sale retried after a dropped connection (or synced from the offline queue twice) is
  -- returned as-is instead of being recorded again.
  if p_client_ref is null or length(p_client_ref) not between 8 and 64 then
    raise exception 'This sale has no reference, so it cannot be recorded safely. Refresh the page and try again.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('order_ref:' || p_client_ref, 0));
  perform pg_advisory_xact_lock_shared(hashtext('till_close:' || v_uid::text));
  if p_client_ref is not null then
    select * into v_existing from public.orders where client_ref = p_client_ref;
    if found then
      return query select v_existing.id, v_existing.order_number, v_existing.total_amount, 0::numeric,
        (select coalesce(jsonb_agg(jsonb_build_object('method', p.method, 'amount', p.amount, 'reference', p.provider_reference) order by p.created_at), '[]')
         from public.payments p where p.order_id = v_existing.id), true;
      return;
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product.';
  end if;
  if p_payments is null or jsonb_typeof(p_payments) <> 'array' or jsonb_array_length(p_payments) = 0 then
    raise exception 'Add a payment.';
  end if;
  if jsonb_array_length(p_payments) > 5 then
    raise exception 'A sale can be split into at most 5 payments.';
  end if;

  -- Validate the payments before touching stock.
  for v_pay in
    select e->>'method' as method, round((e->>'amount')::numeric, 2) as amount,
           nullif(btrim(e->>'reference'), '') as reference, nullif(btrim(e->>'prompt'), '') as prompt
    from jsonb_array_elements(p_payments) e
  loop
    if v_pay.method is null or v_pay.method not in ('cash', 'mpesa', 'card', 'bank_transfer') then
      raise exception 'Choose cash, M-Pesa, card or bank transfer for each payment.';
    end if;
    if v_pay.amount is null or v_pay.amount <= 0 then
      raise exception 'Enter an amount for each payment.';
    end if;
    if p_offline_at is not null and v_pay.method <> 'cash' then
      raise exception 'Only cash sales can be taken offline.';
    end if;
    -- An M-Pesa request sent from this POS (payment_pos_stk_record): only one that Safaricom has
    -- confirmed, for this sale, for this amount, and not used yet. The row is locked until the
    -- sale commits, so it can never pay for two sales.
    if v_pay.method = 'mpesa' and (v_pay.prompt is not null or exists (
         select 1 from public.payment_transactions t where t.pos_client_ref is not null and t.mpesa_receipt = upper(v_pay.reference))) then
      if v_pay.prompt is not null and v_pay.prompt !~ '^[0-9a-f-]{36}$' then
        raise exception 'That M-Pesa request is not known. Send it again.';
      end if;
      select * into v_tx from public.payment_transactions t
      where t.pos_client_ref is not null and t.source = 'stk'
        and (t.id = v_pay.prompt::uuid or (v_pay.prompt is null and t.mpesa_receipt = upper(v_pay.reference)))
      for update;
      if not found or v_tx.pos_client_ref <> p_client_ref then
        raise exception 'That M-Pesa payment belongs to another sale.';
      end if;
      if v_tx.status <> 'unmatched' or v_tx.verified_at is null or v_tx.order_id is not null then
        raise exception 'Safaricom has not confirmed that M-Pesa payment yet. Wait for it, or ask the customer to pay again.';
      end if;
      if v_tx.amount <> public.mpesa_amount(v_pay.amount) then
        raise exception 'The M-Pesa payment received is KES %, but this part of the sale is KES %.',
          to_char(v_tx.amount, 'FM999,999,990'), to_char(v_pay.amount, 'FM999,999,990.00');
      end if;
    elsif v_pay.method = 'mpesa' and v_pay.reference is not null then
      if upper(v_pay.reference) !~ '^[A-Z0-9]{8,12}$' then
        raise exception 'The M-Pesa code % doesn''t look right. It is 10 letters and numbers, e.g. SGH7K2LMQP.', v_pay.reference;
      end if;
      perform pg_advisory_xact_lock(hashtextextended('mpesa_code:' || upper(v_pay.reference), 0));
      select o.order_number into v_used from public.payments p join public.orders o on o.id = p.order_id
      where p.method = 'mpesa' and upper(p.provider_reference) = upper(v_pay.reference) and p.status = 'paid' limit 1;
      if found then
        raise exception 'M-Pesa code % was already used on order %.', upper(v_pay.reference), v_used;
      end if;
    end if;
    if length(coalesce(v_pay.reference, '')) > 40 then
      raise exception 'Payment references can be at most 40 characters.';
    end if;
    if v_pay.method = 'cash' then v_cash := v_cash + v_pay.amount; else v_other := v_other + v_pay.amount; end if;
  end loop;

  if p_customer_id is not null then
    select * into v_customer from public.profiles where id = p_customer_id and role = 'customer';
    if not found then
      raise exception 'Customer not found.';
    end if;
    select t.* into v_tier from public.wholesale_accounts w join public.pricing_tiers t on t.id = w.pricing_tier_id
    where w.profile_id = p_customer_id;
    v_wholesale_account := found;
  end if;
  if not v_wholesale_account then
    select * into v_tier from public.pricing_tiers where code = 'retail';
  end if;

  v_number := 'SPK-' || nextval('public.order_number_seq');
  insert into public.orders (order_number, customer_id, channel, status, payment_status, pricing_tier_id, delivery_method,
                             customer_name, customer_phone, customer_email, created_by, client_ref, notes)
  values (v_number, p_customer_id, case when v_wholesale_account then 'wholesale' else 'pos' end::public.sales_channel,
          'completed', 'paid', v_tier.id, 'pickup',
          coalesce(nullif(v_customer.full_name, ''), 'Walk-in customer'), v_customer.phone, v_customer.email, v_uid, p_client_ref,
          case when p_offline_at is not null then 'Taken offline at ' || to_char(p_offline_at at time zone 'Africa/Nairobi', 'DD Mon YYYY HH24:MI') end)
  returning id into v_order;

  for v_line in
    select (e->>'variant_id')::uuid as variant_id, sum((e->>'quantity')::int)::int as qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    if v_line.qty is null or v_line.qty < 1 or v_line.qty > 500 then
      raise exception 'Invalid quantity.';
    end if;
    select v.sku, p.id as product_id, p.name || coalesce(' – ' || v.name, '') as name
      into v_info
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = v_line.variant_id and v.is_active;
    if not found then
      raise exception 'Product not available for sale.';
    end if;
    select * into v_price from public.price_line(p_customer_id, v_line.variant_id, v_line.qty);
    if v_price.unit_price is null then
      raise exception '% has no price.', v_info.name;
    end if;
    select quantity - reserved into v_avail from public.inventory_levels
    where variant_id = v_line.variant_id and location_id = v_loc for update;
    if coalesce(v_avail, 0) < v_line.qty then
      raise exception 'Only % in stock of %.', coalesce(v_avail, 0), v_info.name;
    end if;
    update public.inventory_levels set quantity = quantity - v_line.qty, updated_at = now()
    where variant_id = v_line.variant_id and location_id = v_loc;
    insert into public.stock_movements (variant_id, location_id, movement_type, quantity_change, reference_type, reference_id, notes, created_by)
    values (v_line.variant_id, v_loc, 'sale', -v_line.qty, 'order', v_order, 'POS sale ' || v_number, v_uid);
    insert into public.order_items (order_id, variant_id, product_id, product_name, sku, quantity, unit_price, line_total, price_rule)
    values (v_order, v_line.variant_id, v_info.product_id, v_info.name, v_info.sku, v_line.qty, v_price.unit_price,
            v_price.unit_price * v_line.qty, v_price.rule);
    v_sub := v_sub + v_price.unit_price * v_line.qty;
  end loop;

  if v_disc < 0 or v_disc > v_sub then
    raise exception 'Discount must be between 0 and the subtotal.';
  end if;
  -- Total with VAT on top (prices are VAT-exclusive); payments must cover it.
  update public.orders set subtotal = v_sub, discount_amount = v_disc, created_at = clock_timestamp() where id = v_order;
  v_total := public.apply_order_tax(v_order);
  if v_other > v_total then
    raise exception 'M-Pesa, card and bank payments (KES %) add up to more than the total (KES %).',
      to_char(v_other, 'FM999,999,990.00'), to_char(v_total, 'FM999,999,990.00');
  end if;
  if v_cash + v_other < v_total then
    raise exception 'KES % is still to pay. Payments add up to KES % of KES %.',
      to_char(v_total - v_cash - v_other, 'FM999,999,990.00'), to_char(v_cash + v_other, 'FM999,999,990.00'), to_char(v_total, 'FM999,999,990.00');
  end if;
  v_change := v_cash + v_other - v_total;  -- never more than the cash, since the rest is at most the total

  for v_pay in
    select e->>'method' as method, round((e->>'amount')::numeric, 2) as amount,
           nullif(btrim(e->>'reference'), '') as reference, nullif(btrim(e->>'phone'), '') as phone,
           nullif(btrim(e->>'prompt'), '') as prompt
    from jsonb_array_elements(p_payments) e
    where e->>'method' <> 'cash'
  loop
    -- The POS request this part was paid with, if any (checked and locked above).
    v_tx := null;
    if v_pay.method = 'mpesa' then
      select * into v_tx from public.payment_transactions t
      where t.pos_client_ref = p_client_ref and t.source = 'stk' and t.status = 'unmatched' and t.order_id is null
        and (t.id = v_pay.prompt::uuid or (v_pay.prompt is null and t.mpesa_receipt = upper(v_pay.reference)));
    end if;
    v_ref := case v_pay.method
      when 'mpesa' then case when v_tx.id is not null then v_tx.mpesa_receipt else coalesce(upper(v_pay.reference), public.mpesa_reference()) end
      when 'card' then coalesce(v_pay.reference, 'CARD-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)))
      else coalesce(v_pay.reference, 'BANK-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))) end;
    insert into public.payments (order_id, method, status, amount, provider_reference, paid_at)
    values (v_order, v_pay.method::public.payment_method, 'paid', v_pay.amount, v_ref, now())
    returning id into v_pid;
    if v_tx.id is not null then
      update public.payment_transactions
      set status = 'paid', order_id = v_order, payment_id = v_pid, customer_id = p_customer_id, account_reference = v_number,
          result_desc = null, updated_at = now()
      where id = v_tx.id;
    end if;
    v_recorded := v_recorded || jsonb_build_object('method', v_pay.method, 'amount', v_pay.amount, 'reference', v_ref);
    v_summary := v_summary || case when v_summary = '' then '' else ' + ' end
      || case v_pay.method when 'mpesa' then 'M-Pesa' when 'card' then 'card' else 'bank transfer' end
      || ' KES ' || to_char(v_pay.amount, 'FM999,999,990.00') || coalesce(' (' || v_pay.phone || ')', '');
  end loop;
  if v_cash - v_change > 0 then
    v_ref := 'CASH-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    insert into public.payments (order_id, method, status, amount, provider_reference, paid_at)
    values (v_order, 'cash', 'paid', v_cash - v_change, v_ref, coalesce(p_offline_at, now()));
    v_recorded := jsonb_build_object('method', 'cash', 'amount', v_cash - v_change, 'reference', v_ref) || v_recorded;
    v_summary := 'cash KES ' || to_char(v_cash - v_change, 'FM999,999,990.00') || case when v_summary = '' then '' else ' + ' end || v_summary;
  end if;

  insert into public.order_events (order_id, status, note, created_by)
  values (v_order, 'completed', 'In-store sale (' || v_tier.name || '), paid by ' || v_summary
          || case when p_offline_at is not null then ', synced from offline' else '' end, v_uid);

  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'pos.sale', 'order', v_order, jsonb_build_object('order_number', v_number, 'total', v_total, 'tier', v_tier.code,
          'offline', p_offline_at is not null, 'payments', v_recorded));
  perform public.notify_customer(v_order, 'Thank you for shopping at Sparkle',
    'Your in-store purchase ' || v_number || ' of KES ' || to_char(v_total, 'FM999,999') || ' is complete.');

  return query select v_order, v_number, v_total, v_change, v_recorded, false;
end;
$function$;
