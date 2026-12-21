-- Real M-Pesa payments through Safaricom Daraja (Nicholas, 2026-12-21).
--
-- Checkout sends an M-Pesa Express (STK Push) request from the server; Safaricom's callback and a
-- server-side status query (STK Push Query) confirm it; only then is the order marked paid. C2B
-- notifications (customers paying the paybill/till directly) are recorded, matched to an order by
-- its account number where that is safe, and otherwise kept for staff to reconcile.
--
-- * store_settings.mpesa_live: the switch. Off (the default) keeps today's simulated checkout;
--   on, the simulated payment (pay_order) and invented M-Pesa codes are refused.
-- * payment_transactions: one row per STK attempt or C2B payment, the ledger. The M-Pesa receipt
--   code and the STK CheckoutRequestID are unique, so a duplicate callback can never pay twice.
-- * payment_callbacks: every message to or from Safaricom, as received (append-only audit trail).
-- * Functions that record Safaricom results run only as the server (service_role); staff reconcile
--   through payment_link() / payment_resolve(); admins create KES 1/10 test orders with
--   payment_create_test_order(). Stock is never touched here: it was reserved by place_order and
--   is deducted at dispatch, as before.

alter table public.store_settings add column mpesa_live boolean not null default false;
comment on column public.store_settings.mpesa_live is
  'Real M-Pesa (Daraja) at checkout. false: simulated payments (demo). true: only Safaricom-confirmed payments mark orders paid.';

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('stk', 'c2b')),
  -- stk: pending → paid | cancelled | timeout | failed.  c2b: paid (settled an order) | matched (confirms
  -- a till sale's code) | unmatched.  Either: unmatched (needs staff) → paid (linked) | resolved (dismissed).
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'cancelled', 'timeout', 'failed', 'matched', 'unmatched', 'resolved')),
  order_id uuid references public.orders(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  customer_id uuid references public.profiles(id) on delete set null,
  amount numeric(12,2) not null check (amount >= 0),
  phone text,
  payer_name text,
  account_reference text,
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt text unique,
  result_code text,
  result_desc text,
  transaction_at timestamptz,
  verified_at timestamptz,
  verified_by text check (verified_by in ('stk_query', 'c2b_confirmation')),
  checked_at timestamptz,
  is_test boolean not null default false,
  initiated_by uuid references public.profiles(id) on delete set null,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.payment_transactions is
  'M-Pesa ledger: one row per STK Push attempt or C2B payment. Written only by payment_* functions.';
create index payment_transactions_order_idx on public.payment_transactions (order_id, created_at desc);
create index payment_transactions_status_idx on public.payment_transactions (status, created_at desc);

create table public.payment_callbacks (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('stk_request', 'stk_callback', 'stk_query', 'c2b_validation', 'c2b_confirmation', 'c2b_register')),
  transaction_id uuid references public.payment_transactions(id) on delete set null,
  outcome text not null,
  source_ip text,
  payload jsonb not null default '{}',
  received_at timestamptz not null default now()
);
comment on table public.payment_callbacks is
  'Every message exchanged with Safaricom Daraja, as sent or received (never the password or keys). Append-only.';
create index payment_callbacks_tx_idx on public.payment_callbacks (transaction_id);

alter table public.payment_transactions enable row level security;
alter table public.payment_callbacks enable row level security;
-- Read only: staff see everything; a customer sees their own attempts. All writes go through the
-- functions below, never straight from a browser.
create policy "payment transactions read" on public.payment_transactions for select
  using ((select public.is_admin()) or customer_id = (select auth.uid()));
create policy "payment callbacks read (staff)" on public.payment_callbacks for select
  using ((select public.is_admin()));

-- Marks a pending payment and its order paid. The one place that does it for M-Pesa (real or
-- simulated); the payment_status change issues the tax invoice through orders_issue_tax_documents.
create function public.payment_settle(p_order_id uuid, p_payment_id uuid, p_reference text, p_note text, p_actor uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id;
  update public.payments set status = 'paid', paid_at = now(), provider_reference = p_reference where id = p_payment_id;
  update public.orders set payment_status = 'paid', updated_at = now() where id = p_order_id;
  insert into public.order_events (order_id, status, note, created_by) values (p_order_id, v_order.status, p_note, p_actor);
  perform public.notify_customer(p_order_id, 'Payment received',
    'Thank you! We received KES ' || to_char(v_order.total_amount, 'FM999,999') || ' for order ' || v_order.order_number || '.');
end;
$$;

-- Whole shillings asked for an order (M-Pesa takes no cents).
create function public.mpesa_amount(p_total numeric)
returns numeric
language sql
immutable
as $$ select ceil(p_total) $$;

-- Before an STK Push is sent: may this user ask M-Pesa to pay this order now? Returns what to ask for.
create function public.payment_stk_check(p_order_id uuid, p_user uuid)
returns table(order_number text, amount numeric, is_test boolean)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_order public.orders%rowtype;
  v_live boolean;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found or v_order.customer_id is distinct from p_user then
    raise exception 'Order not found.';
  end if;
  select mpesa_live into v_live from public.store_settings;
  if not coalesce(v_live, false) and not v_order.is_test then
    raise exception 'M-Pesa payments are not switched on yet.';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'This order was cancelled.';
  end if;
  if v_order.payment_status = 'paid' then
    raise exception 'This order is already paid.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.payments p where p.order_id = p_order_id and p.status = 'pending' and p.method = 'mpesa') then
    raise exception 'This order is not paid by M-Pesa.';
  end if;
  if exists (select 1 from public.payment_transactions t where t.order_id = p_order_id and t.source = 'stk'
             and t.status = 'pending' and t.created_at > now() - interval '25 seconds') then
    raise exception 'A payment request was just sent. Please check your phone, or wait a few seconds to send another.';
  end if;
  if (select count(*) from public.payment_transactions t where t.order_id = p_order_id and t.source = 'stk'
      and t.created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Too many payment requests for this order. Please try again later or contact the shop.';
  end if;
  return query select v_order.order_number, public.mpesa_amount(v_order.total_amount), v_order.is_test;
end;
$$;

-- After Daraja answered an STK Push request: record the attempt (accepted → pending; refused → failed).
create function public.payment_stk_record(p_order_id uuid, p_user uuid, p_phone text, p_amount numeric,
  p_merchant_request_id text, p_checkout_request_id text, p_error text, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_order public.orders%rowtype;
  v_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id;
  insert into public.payment_transactions (source, status, order_id, payment_id, customer_id, amount, phone, account_reference,
                                           merchant_request_id, checkout_request_id, result_desc, is_test, initiated_by)
  values ('stk', case when p_checkout_request_id is null then 'failed' else 'pending' end, p_order_id,
          (select id from public.payments where order_id = p_order_id and status = 'pending' and method = 'mpesa' order by created_at limit 1),
          v_order.customer_id, p_amount, p_phone, v_order.order_number, p_merchant_request_id, p_checkout_request_id,
          p_error, v_order.is_test, p_user)
  returning id into v_id;
  insert into public.payment_callbacks (kind, transaction_id, outcome, payload)
  values ('stk_request', v_id, case when p_checkout_request_id is null then 'rejected' else 'accepted' end, coalesce(p_payload, '{}'));
  return v_id;
end;
$$;

-- Safaricom's answer for an STK Push: the callback (p_kind 'stk_callback') or our status query
-- ('stk_query'). Idempotent: a finished attempt is never changed again. The order is marked paid
-- only when Safaricom's status query confirms success (p_verified), and only if the order still
-- wants exactly this payment; anything else is kept as 'unmatched' for staff.
create function public.payment_stk_result(p_checkout_request_id text, p_kind text, p_result_code integer, p_result_desc text,
  p_receipt text, p_amount numeric, p_phone text, p_transaction_at timestamptz, p_verified boolean, p_payload jsonb, p_source_ip text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_tx public.payment_transactions%rowtype;
  v_order public.orders%rowtype;
  v_status text;
  v_receipt text := nullif(upper(btrim(p_receipt)), '');
  v_problem text;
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
        verified_by = case when p_verified then 'stk_query' end, updated_at = now()
    where id = v_tx.id;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values (p_kind, v_tx.id, 'unmatched', p_source_ip, coalesce(p_payload, '{}'));
    return 'unmatched';
  end if;

  update public.payment_transactions set status = 'paid', verified_at = now(), verified_by = 'stk_query', updated_at = now()
  where id = v_tx.id;
  perform public.payment_settle(v_order.id, v_tx.payment_id, v_tx.mpesa_receipt,
    'M-Pesa payment of KES ' || to_char(v_tx.amount, 'FM999,999') || ' received from ' || coalesce(p_phone, v_tx.phone)
      || coalesce(' (' || v_tx.mpesa_receipt || ')', ' (confirmed by Safaricom; receipt code to follow)'), v_tx.initiated_by);
  insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
  values (p_kind, v_tx.id, 'paid', p_source_ip, coalesce(p_payload, '{}'));
  return 'paid';
end;
$$;

-- A C2B confirmation (a customer paid the paybill/till directly). Idempotent on the M-Pesa code.
-- It settles an order only when the account number is that order's number and the amount is
-- exactly what the order still owes; it confirms a till sale whose cashier typed this code; any
-- other payment is kept as 'unmatched' for staff. Nothing is guessed.
create function public.payment_c2b_record(p_trans_id text, p_amount numeric, p_bill_ref text, p_phone text, p_name text,
  p_transaction_at timestamptz, p_payload jsonb, p_source_ip text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_code text := nullif(upper(btrim(p_trans_id)), '');
  v_ref text := upper(regexp_replace(coalesce(p_bill_ref, ''), '\s', '', 'g'));
  v_tx uuid;
  v_order public.orders%rowtype;
  v_pay public.payments%rowtype;
  v_problem text;
begin
  if v_code is null or p_amount is null then
    insert into public.payment_callbacks (kind, outcome, source_ip, payload) values ('c2b_confirmation', 'invalid', p_source_ip, coalesce(p_payload, '{}'));
    return 'invalid';
  end if;
  select id into v_tx from public.payment_transactions where mpesa_receipt = v_code;
  if found then
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values ('c2b_confirmation', v_tx, 'duplicate', p_source_ip, coalesce(p_payload, '{}'));
    return 'duplicate';
  end if;

  -- A till sale where the cashier typed this M-Pesa code: confirmed by Safaricom now.
  select * into v_pay from public.payments where method = 'mpesa' and status = 'paid' and upper(provider_reference) = v_code limit 1;
  if found then
    insert into public.payment_transactions (source, status, order_id, payment_id, customer_id, amount, phone, payer_name, account_reference,
                                             mpesa_receipt, transaction_at, verified_at, verified_by, result_desc)
    select 'c2b', 'matched', o.id, v_pay.id, o.customer_id, p_amount, p_phone, p_name, nullif(v_ref, ''), v_code, p_transaction_at, now(),
           'c2b_confirmation', case when p_amount <> v_pay.amount then 'Amount differs from the till sale (KES ' || v_pay.amount || ').' end
    from public.orders o where o.id = v_pay.order_id
    returning id into v_tx;
    insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
    values ('c2b_confirmation', v_tx, 'matched', p_source_ip, coalesce(p_payload, '{}'));
    return 'matched';
  end if;

  if v_ref ~ '^SPK-?[0-9]+$' then
    select * into v_order from public.orders where order_number = 'SPK-' || regexp_replace(v_ref, '\D', '', 'g') for update;
    if not found then
      v_problem := 'No order ' || v_ref || '.';
    elsif v_order.status = 'cancelled' then
      v_problem := 'Order ' || v_order.order_number || ' is cancelled.';
    elsif v_order.payment_status = 'paid' then
      v_problem := 'Order ' || v_order.order_number || ' was already paid.';
    elsif p_amount not in (v_order.total_amount, public.mpesa_amount(v_order.total_amount)) then
      v_problem := 'Order ' || v_order.order_number || ' is KES ' || v_order.total_amount || '; KES ' || p_amount || ' was paid.';
    else
      select * into v_pay from public.payments where order_id = v_order.id and status = 'pending' and method = 'mpesa' order by created_at limit 1;
      if not found then
        v_problem := 'Order ' || v_order.order_number || ' is not paid by M-Pesa.';
      end if;
    end if;
  else
    v_problem := case when v_ref = '' then 'No account number.' else 'Account number ' || v_ref || ' is not an order number.' end;
  end if;

  insert into public.payment_transactions (source, status, order_id, payment_id, customer_id, amount, phone, payer_name, account_reference,
                                           mpesa_receipt, transaction_at, verified_at, verified_by, result_desc, is_test)
  values ('c2b', case when v_problem is null then 'paid' else 'unmatched' end, v_order.id,
          case when v_problem is null then v_pay.id end, v_order.customer_id, p_amount, p_phone, p_name, nullif(v_ref, ''), v_code,
          p_transaction_at, now(), 'c2b_confirmation', v_problem, coalesce(v_order.is_test, false))
  returning id into v_tx;
  if v_problem is null then
    perform public.payment_settle(v_order.id, v_pay.id, v_code,
      'M-Pesa payment of KES ' || to_char(p_amount, 'FM999,999') || ' received from ' || coalesce(nullif(p_name, ''), p_phone, 'the customer')
        || ' (' || v_code || ', paid to the account number)', null);
  end if;
  insert into public.payment_callbacks (kind, transaction_id, outcome, source_ip, payload)
  values ('c2b_confirmation', v_tx, case when v_problem is null then 'paid' else 'unmatched' end, p_source_ip, coalesce(p_payload, '{}'));
  return case when v_problem is null then 'paid' else 'unmatched' end;
end;
$$;

-- Any other message worth keeping (C2B validation, URL registration).
create function public.payment_log(p_kind text, p_outcome text, p_payload jsonb, p_source_ip text)
returns void
language sql
security definer
set search_path to 'public'
as $$
  insert into public.payment_callbacks (kind, outcome, source_ip, payload) values (p_kind, p_outcome, p_source_ip, coalesce(p_payload, '{}'));
$$;

-- Staff: a received M-Pesa payment that matched nothing pays this order (the amount must match).
create function public.payment_link(p_transaction_id uuid, p_order_number text, p_note text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.payment_transactions%rowtype;
  v_order public.orders%rowtype;
  v_pay public.payments%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only staff can reconcile payments.' using errcode = '42501';
  end if;
  select * into v_tx from public.payment_transactions where id = p_transaction_id for update;
  if not found or v_tx.status <> 'unmatched' then
    raise exception 'This payment is not waiting to be matched.';
  end if;
  if v_tx.mpesa_receipt is null then
    raise exception 'This payment has no M-Pesa code yet, so it can''t be linked.';
  end if;
  select * into v_order from public.orders where upper(order_number) = upper(btrim(p_order_number)) for update;
  if not found then
    raise exception 'Order % not found.', upper(btrim(p_order_number));
  end if;
  if v_order.status = 'cancelled' or v_order.payment_status = 'paid' then
    raise exception 'Order % is % and can''t take this payment.', v_order.order_number,
      case when v_order.status = 'cancelled' then 'cancelled' else 'already paid' end;
  end if;
  if v_tx.amount not in (v_order.total_amount, public.mpesa_amount(v_order.total_amount)) then
    raise exception 'This payment is KES %, but order % is KES %.', v_tx.amount, v_order.order_number, v_order.total_amount;
  end if;
  select * into v_pay from public.payments where order_id = v_order.id and status = 'pending' order by created_at limit 1;
  if not found then
    raise exception 'Order % has no payment waiting.', v_order.order_number;
  end if;
  if v_pay.method <> 'mpesa' then
    update public.payments set method = 'mpesa' where id = v_pay.id;
  end if;
  update public.payment_transactions
  set status = 'paid', order_id = v_order.id, payment_id = v_pay.id, customer_id = v_order.customer_id,
      resolved_by = v_uid, resolution_note = coalesce(nullif(btrim(p_note), ''), 'Linked to ' || v_order.order_number), updated_at = now()
  where id = v_tx.id;
  perform public.payment_settle(v_order.id, v_pay.id, v_tx.mpesa_receipt,
    'M-Pesa payment ' || v_tx.mpesa_receipt || ' (KES ' || to_char(v_tx.amount, 'FM999,999') || ') matched to this order by staff', v_uid);
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'payment.linked', 'order', v_order.id, jsonb_build_object('receipt', v_tx.mpesa_receipt, 'amount', v_tx.amount, 'note', p_note));
end;
$$;

-- Staff: an unmatched payment was dealt with outside the system (e.g. refunded). A note is required.
create function public.payment_resolve(p_transaction_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.payment_transactions%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only staff can reconcile payments.' using errcode = '42501';
  end if;
  if coalesce(btrim(p_note), '') = '' then
    raise exception 'Say what was done with this payment (e.g. refunded to the customer).';
  end if;
  select * into v_tx from public.payment_transactions where id = p_transaction_id for update;
  if not found or v_tx.status <> 'unmatched' then
    raise exception 'This payment is not waiting to be matched.';
  end if;
  update public.payment_transactions set status = 'resolved', resolved_by = v_uid, resolution_note = btrim(p_note), updated_at = now()
  where id = v_tx.id;
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'payment.resolved', 'payment_transaction', v_tx.id,
          jsonb_build_object('receipt', v_tx.mpesa_receipt, 'amount', v_tx.amount, 'note', btrim(p_note)));
end;
$$;

-- Admins: a KES 1 or KES 10 real-money test order (orders.is_test: kept out of order lists and
-- reports; no product, so no stock and no tax invoice).
create function public.payment_create_test_order(p_amount numeric, p_phone text)
returns table(order_id uuid, order_number text)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_order uuid;
  v_number text;
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can run a payment test.' using errcode = '42501';
  end if;
  if p_amount not in (1, 10) then
    raise exception 'A payment test is KES 1 or KES 10.';
  end if;
  if coalesce(btrim(p_phone), '') = '' then
    raise exception 'Enter the phone number to pay from.';
  end if;
  v_number := 'SPK-' || nextval('public.order_number_seq');
  insert into public.orders (order_number, customer_id, channel, status, payment_status, delivery_method, customer_name, customer_phone,
                             subtotal, total_amount, notes, is_test, created_by)
  select v_number, v_uid, 'online'::public.sales_channel, 'pending'::public.order_status, 'pending'::public.payment_status, 'pickup', coalesce(nullif(p.full_name, ''), 'Payment test'), btrim(p_phone),
         p_amount, p_amount, 'Real-money M-Pesa payment test', true, v_uid
  from public.profiles p where p.id = v_uid
  returning id into v_order;
  insert into public.order_items (order_id, product_name, quantity, unit_price, line_total)
  values (v_order, 'M-Pesa payment test', 1, p_amount, p_amount);
  insert into public.payments (order_id, method, status, amount) values (v_order, 'mpesa', 'pending', p_amount);
  insert into public.order_events (order_id, status, note, created_by) values (v_order, 'pending', 'M-Pesa payment test started', v_uid);
  return query select v_order, v_number;
end;
$$;

-- Admins: real M-Pesa at checkout on or off. On needs one successful real-money test first.
create function public.payment_set_live(p_on boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can switch payments.' using errcode = '42501';
  end if;
  if p_on and not exists (select 1 from public.payment_transactions where source = 'stk' and is_test and status = 'paid') then
    raise exception 'Run a successful KES 1 or KES 10 test payment first.';
  end if;
  update public.store_settings set mpesa_live = p_on, updated_at = now(), updated_by = v_uid where id;
  insert into public.activity_log (actor_id, action, entity_type, details)
  values (v_uid, case when p_on then 'payments.mpesa_live_on' else 'payments.mpesa_live_off' end, 'store_settings', '{}');
end;
$$;

-- Live mode: no invented M-Pesa codes (till sales need the customer's real code; an online order
-- is paid by Safaricom's confirmation or linked under Admin → Payments).
create or replace function public.mpesa_reference()
returns text
language plpgsql
as $$
begin
  if coalesce((select mpesa_live from public.store_settings), false) then
    raise exception 'Real M-Pesa is on: enter the customer''s M-Pesa code, or match the payment under Admin → Payments.';
  end if;
  return 'S' || upper(substr(translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=0O1Il', ''), 1, 9));
end;
$$;

-- The simulated payment (demo checkout) now uses payment_settle, and is refused in live mode and
-- for test orders.
create or replace function public.pay_order(p_order_id uuid, p_phone text default null)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_pay public.payments%rowtype;
  v_ref text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.customer_id is distinct from v_uid then
    raise exception 'Order not found.';
  end if;
  if v_order.payment_status = 'paid' then
    select provider_reference into v_ref from public.payments where order_id = p_order_id and status = 'paid' limit 1;
    return v_ref;
  end if;
  if coalesce((select mpesa_live from public.store_settings), false) or v_order.is_test then
    raise exception 'Payments are confirmed by M-Pesa. Please approve the request on your phone.';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'This order was cancelled.';
  end if;
  select * into v_pay from public.payments where order_id = p_order_id and status = 'pending' order by created_at limit 1;
  if not found or v_pay.method not in ('mpesa', 'card') then
    raise exception 'This order is paid on delivery.';
  end if;

  v_ref := case when v_pay.method = 'mpesa' then public.mpesa_reference()
                else 'CARD-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)) end;
  perform public.payment_settle(p_order_id, v_pay.id, v_ref,
    case when v_pay.method = 'mpesa' then 'M-Pesa payment received from ' || coalesce(p_phone, v_order.customer_phone) || ' (' || v_ref || ')'
         else 'Card payment approved (' || v_ref || ')' end,
    v_uid);
  return v_ref;
end;
$$;

-- Who may call what. Recording Safaricom's answers is the server's job only (service_role).
revoke all on function public.payment_settle(uuid, uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.payment_stk_check(uuid, uuid) from public, anon, authenticated;
revoke all on function public.payment_stk_record(uuid, uuid, text, numeric, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.payment_stk_result(text, text, integer, text, text, numeric, text, timestamptz, boolean, jsonb, text) from public, anon, authenticated;
revoke all on function public.payment_c2b_record(text, numeric, text, text, text, timestamptz, jsonb, text) from public, anon, authenticated;
revoke all on function public.payment_log(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.payment_stk_check(uuid, uuid) to service_role;
grant execute on function public.payment_stk_record(uuid, uuid, text, numeric, text, text, text, jsonb) to service_role;
grant execute on function public.payment_stk_result(text, text, integer, text, text, numeric, text, timestamptz, boolean, jsonb, text) to service_role;
grant execute on function public.payment_c2b_record(text, numeric, text, text, text, timestamptz, jsonb, text) to service_role;
grant execute on function public.payment_log(text, text, jsonb, text) to service_role;
revoke all on function public.payment_link(uuid, text, text) from public, anon;
revoke all on function public.payment_resolve(uuid, text) from public, anon;
revoke all on function public.payment_create_test_order(numeric, text) from public, anon;
revoke all on function public.payment_set_live(boolean) from public, anon;
grant execute on function public.payment_set_live(boolean) to authenticated;
grant execute on function public.payment_link(uuid, text, text) to authenticated;
grant execute on function public.payment_resolve(uuid, text) to authenticated;
grant execute on function public.payment_create_test_order(numeric, text) to authenticated;
revoke all on table public.payment_transactions, public.payment_callbacks from anon;
revoke insert, update, delete, truncate on table public.payment_transactions, public.payment_callbacks from authenticated;
