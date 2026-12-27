-- A cash refund made in the same instant as its cashier's End of Day could fall between two
-- shifts (CONCURRENCY_DOCTRINE.md; docs/COMPLETENESS.md J4). A refund now holds the shift lock of
-- the person making it (shared, as a sale does) until it commits, and is stamped when recorded.
-- It waits only for that person's own End of Day, never for anyone else.
do $do$
declare
  r record;
  v_def text;
  v_new text;
begin
  for r in select * from (values
    ($a$  if v_reason is null then raise exception 'Say why the order is being refunded.'; end if;$a$,
     $b$  if v_reason is null then raise exception 'Say why the order is being refunded.'; end if;
  perform pg_advisory_xact_lock_shared(hashtext('till_close:' || v_uid::text));$b$),
    ($a$method, reference, reason, items, created_by)
  values (p_order_id, v_credit_id, v_amount, v_delivery, p_method, v_reference, v_reason, v_items, v_uid);$a$,
     $b$method, reference, reason, items, created_by, created_at)
  values (p_order_id, v_credit_id, v_amount, v_delivery, p_method, v_reference, v_reason, v_items, v_uid, clock_timestamp());$b$)
  ) as x(old, new)
  loop
    select replace(pg_get_functiondef(p.oid), E'\r', '') into strict v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'refund_order';
    v_new := replace(v_def, r.old, r.new);
    if v_new = v_def then
      raise exception 'refund_shift_lock: expected text not found: %', left(r.old, 60);
    end if;
    execute v_new;
  end loop;
end
$do$;
