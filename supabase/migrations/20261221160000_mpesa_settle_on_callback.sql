-- M-Pesa: settle a payment straight from Safaricom's success callback (Nicholas, 2026-12-21).
--
-- Until now a success callback was only recorded (awaiting_verification), and the order was paid
-- once Safaricom's STK Push Query confirmed it: 15-40 s later. The callback route now checks the
-- callback itself (secret token, Safaricom's published callback IPs, MerchantRequestID, amount,
-- phone and receipt code all matching the request we sent) and, when every check passes, calls
-- payment_stk_result(..., p_verified => true) at once. Anything that fails a check still waits for
-- the status query, which stays as the fallback (missed or doubtful callbacks, reconciliation).
--
-- Here: payment_transactions.verified_by gains 'stk_callback', and payment_stk_result() records
-- which one confirmed the payment. Nothing else in the function changes (idempotency, duplicate
-- receipt protection, order and amount checks, payment_settle()).

alter table public.payment_transactions drop constraint payment_transactions_verified_by_check;
alter table public.payment_transactions add constraint payment_transactions_verified_by_check
  check (verified_by in ('stk_callback', 'stk_query', 'c2b_confirmation'));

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

revoke all on function public.payment_stk_result(text, text, integer, text, text, numeric, text, timestamptz, boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.payment_stk_result(text, text, integer, text, text, numeric, text, timestamptz, boolean, jsonb, text) to service_role;
