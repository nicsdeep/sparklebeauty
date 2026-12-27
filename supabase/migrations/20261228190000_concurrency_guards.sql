-- Many people working at the same moment (CONCURRENCY_DOCTRINE.md). The 20-cashier test
-- (scripts/concurrency/run.py) found four gaps; this closes them and tightens three more.
--
--   1. One M-Pesa code typed on several POS sales at the same instant was accepted on all of them.
--   2. One suspended sale recovered by several cashiers at the same instant was sold several times.
--   3. A suspended sale could be released by one person and sold by another at the same instant.
--   4. The same sale or checkout sent twice at the same instant: one was recorded (correct), but the
--      other got a database error instead of "already recorded".
--   5. A sale finishing in the instant its cashier saved End of Day could fall between two shifts.
--   6. Stock taken off by hand while it was being sold was refused with a raw database error.
--   7. Carts holding the same products could lock them in different orders.
--
-- Nothing here changes what a role may do, a price, a total or a message a customer already sees.

-- A suspended sale becomes at most one sale, ever.
create unique index if not exists pos_suspensions_one_order on public.pos_suspensions (order_id) where order_id is not null;

create or replace function public.pos_complete_suspended_sale(
  p_suspension_id uuid, p_customer_id uuid, p_items jsonb, p_discount numeric, p_payments jsonb, p_client_ref text default null)
returns table (order_id uuid, order_number text, total_amount numeric, change_due numeric, payments jsonb, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_s public.pos_suspensions%rowtype;
  v_result record;
begin
  if not public.has_permission('pos.sell') then
    raise exception 'Only staff can use the POS.' using errcode = '42501';
  end if;
  -- Row lock: everyone recovering this suspended sale is served one after the other.
  select * into v_s from public.pos_suspensions where id = p_suspension_id for update;
  if not found then
    raise exception 'Suspended sale not found.';
  end if;

  if v_s.order_id is not null or v_s.status in ('completed', 'released') then
    -- The same request again (its reply was lost): show the sale it already made.
    if v_s.order_id is not null and exists (select 1 from public.orders o where o.id = v_s.order_id and o.client_ref = p_client_ref) then
      return query select * from public.pos_complete_sale(p_customer_id, p_items, p_discount, p_payments, p_client_ref, null);
      return;
    end if;
    if v_s.order_id is not null then
      raise exception 'Suspended sale % was already completed as sale %. Nothing was charged again.', v_s.reference,
        (select o.order_number from public.orders o where o.id = v_s.order_id);
    end if;
    raise exception 'Suspended sale % was released, so its items are back on sale. Start a new sale to sell them.', v_s.reference;
  end if;

  if v_s.status = 'active' then
    perform public.close_pos_suspension(p_suspension_id, case when v_s.expires_at <= now() then 'expired' else 'completed' end::public.suspension_status);
  end if;
  select * into v_result from public.pos_complete_sale(p_customer_id, p_items, p_discount, p_payments, p_client_ref, null);
  update public.pos_suspensions set order_id = v_result.order_id where id = p_suspension_id;
  return query select v_result.order_id, v_result.order_number, v_result.total_amount, v_result.change_due, v_result.payments, v_result.duplicate;
end;
$$;

-- The other functions keep their bodies; each change below is one exact replacement, and the
-- migration stops if the text it expects is not there.
do $do$
declare
  r record;
  v_def text;
  v_new text;
begin
  for r in select * from (values
    -- pos_complete_sale: a reference is required; the same reference waits for the first to finish;
    -- a sale and its cashier's End of Day never overlap; the sale is stamped when it is recorded.
    ('pos_complete_sale', $a$  if p_client_ref is not null then
    select * into v_existing from public.orders where client_ref = p_client_ref;$a$,
     $b$  if p_client_ref is null or length(p_client_ref) not between 8 and 64 then
    raise exception 'This sale has no reference, so it cannot be recorded safely. Refresh the page and try again.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('order_ref:' || p_client_ref, 0));
  perform pg_advisory_xact_lock_shared(hashtext('till_close:' || v_uid::text));
  if p_client_ref is not null then
    select * into v_existing from public.orders where client_ref = p_client_ref;$b$),
    ('pos_complete_sale', $a$  update public.orders set subtotal = v_sub, discount_amount = v_disc where id = v_order;$a$,
     $b$  update public.orders set subtotal = v_sub, discount_amount = v_disc, created_at = clock_timestamp() where id = v_order;$b$),
    -- One M-Pesa code at a time: a second sale with the same code waits, then is told it was used.
    ('pos_complete_sale', $a$      select o.order_number into v_used from public.payments p join public.orders o on o.id = p.order_id$a$,
     $b$      perform pg_advisory_xact_lock(hashtextextended('mpesa_code:' || upper(v_pay.reference), 0));
      select o.order_number into v_used from public.payments p join public.orders o on o.id = p.order_id$b$),
    -- Stock rows are always locked in the same order.
    ('pos_complete_sale', $a$    from jsonb_array_elements(p_items) e group by 1
  loop$a$, $b$    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop$b$),
    ('pos_suspend_sale', $a$    from jsonb_array_elements(p_items) x group by 1
  loop$a$, $b$    from jsonb_array_elements(p_items) x group by 1 order by 1
  loop$b$),
    ('place_order', $a$    from jsonb_array_elements(p_items) e
    group by 1
  loop$a$, $b$    from jsonb_array_elements(p_items) e
    group by 1 order by 1
  loop$b$),
    ('place_order', $a$    select * into v_existing from public.orders where client_ref = p_client_ref;$a$,
     $b$    perform pg_advisory_xact_lock(hashtextextended('order_ref:' || p_client_ref, 0));
    select * into v_existing from public.orders where client_ref = p_client_ref;$b$),
    ('close_pos_suspension', $a$from public.pos_suspension_items where suspension_id = p_id loop$a$,
     $b$from public.pos_suspension_items where suspension_id = p_id order by variant_id loop$b$),
    ('cancel_order', $a$where order_id = p_order_id and variant_id is not null loop$a$,
     $b$where order_id = p_order_id and variant_id is not null order by variant_id loop$b$),
    -- Stock taken off by hand waits for a sale of the same product, and the other way round.
    ('adjust_stock', $a$  if (select quantity + p_delta < reserved from public.inventory_levels$a$,
     $b$  perform 1 from public.inventory_levels where variant_id = p_variant_id and location_id = v_loc for update;
  if (select quantity + p_delta < reserved from public.inventory_levels$b$),
    -- End of Day ends the shift at the moment it is saved, after the cashier's sales in flight.
    ('close_till', $a$  insert into public.till_closes (cashier_id, from_at,$a$, $b$  insert into public.till_closes (cashier_id, to_at, from_at,$b$),
    ('close_till', $a$  values (v_uid, (v_sum->>'from_at')::timestamptz,$a$, $b$  values (v_uid, clock_timestamp(), (v_sum->>'from_at')::timestamptz,$b$)
  ) as x(fn, old, new)
  loop
    select pg_get_functiondef(p.oid) into strict v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    v_def := replace(v_def, E'\r', '');  -- some functions were first saved with Windows line endings
    v_new := replace(v_def, r.old, r.new);
    if v_new = v_def then
      raise exception 'concurrency_guards: expected text not found in %: %', r.fn, left(r.old, 60);
    end if;
    execute v_new;
  end loop;
end
$do$;

-- Live updates for the records that did not send one yet (the listener re-reads; no data is sent).
do $do$
declare t text;
begin
  foreach t in array array['till_closes', 'order_refunds', 'return_requests', 'payment_transactions'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_broadcast', t);
    execute format('create trigger %I after insert or update on public.%I for each statement execute function public.broadcast_admin()', t || '_broadcast', t);
  end loop;
end
$do$;
