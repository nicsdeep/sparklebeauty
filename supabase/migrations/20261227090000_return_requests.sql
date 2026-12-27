-- Customer returns (completeness gap D6). The customer asks for a return from their order page:
-- which items, how many, and why. Staff approve or decline it on the admin order page, and an
-- approved return is refunded with refund_order(), which closes the request. No return window is
-- enforced here: Sparkle has not confirmed one yet (see the policy pages); staff decide each case.

create type public.return_status as enum ('requested', 'approved', 'declined', 'refunded');

create table public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  status public.return_status not null default 'requested',
  reason text not null,
  -- [{order_item_id, product_name, quantity}]
  items jsonb not null,
  staff_note text,
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index return_requests_order_id_idx on public.return_requests (order_id);
-- One return in progress per order.
create unique index return_requests_one_open_per_order on public.return_requests (order_id) where status in ('requested', 'approved');
alter table public.return_requests enable row level security;
-- Read: staff, and the customer whose order it is. Written only by the functions below.
create policy "return requests read" on public.return_requests for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.orders o where o.id = return_requests.order_id and o.customer_id = (select auth.uid())));

create or replace function public.request_return(p_order_id uuid, p_items jsonb, p_reason text)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_in jsonb;
  v_qty int;
  v_before int;
  v_items jsonb := '[]';
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 500);
  v_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_uid is null or v_order.customer_id is distinct from v_uid then
    raise exception 'Order not found.';
  end if;
  if v_order.status not in ('delivered', 'completed') or v_order.payment_status not in ('paid', 'partially_refunded') then
    raise exception 'A return can be requested once the order has been delivered and paid for.';
  end if;
  if exists (select 1 from public.return_requests where order_id = p_order_id and status in ('requested', 'approved')) then
    raise exception 'A return is already in progress for this order.';
  end if;
  if v_reason is null then raise exception 'Tell us why you are returning the items.'; end if;

  for v_in in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    v_qty := (v_in->>'quantity')::int;
    if v_qty is null or v_qty < 1 then continue; end if;
    select * into v_item from public.order_items where id = (v_in->>'order_item_id')::uuid and order_id = p_order_id;
    if not found then raise exception 'That item is not on this order.'; end if;
    select coalesce(sum((i->>'quantity')::int), 0) into v_before
    from public.order_refunds r, jsonb_array_elements(r.items) i
    where r.order_id = p_order_id and i->>'order_item_id' = v_item.id::text;
    if v_qty > v_item.quantity - v_before then
      raise exception 'Only % of % can still be returned.', v_item.quantity - v_before, v_item.product_name;
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object('order_item_id', v_item.id, 'product_name', v_item.product_name, 'quantity', v_qty));
  end loop;
  if jsonb_array_length(v_items) = 0 then raise exception 'Choose at least one item to return.'; end if;

  insert into public.return_requests (order_id, reason, items) values (p_order_id, v_reason, v_items) returning id into v_id;
  -- Tell every staff member; the bell opens the order.
  insert into public.notifications (user_id, title, body, link)
  select p.id, 'Return requested', v_order.customer_name || ' asked to return items from order ' || v_order.order_number || '.', '/admin/orders/' || p_order_id
  from public.profiles p where p.role in ('staff', 'admin');
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'return.requested', 'order', p_order_id, jsonb_build_object('order_number', v_order.order_number, 'items', v_items, 'reason', v_reason));
  return v_id;
end;
$function$;

create or replace function public.decide_return(p_return_id uuid, p_approve boolean, p_note text)
returns public.return_status
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_request public.return_requests%rowtype;
  v_order public.orders%rowtype;
  v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 500);
  v_status public.return_status := case when p_approve then 'approved' else 'declined' end;
begin
  if not public.is_admin() then
    raise exception 'Only staff can decide a return.' using errcode = '42501';
  end if;
  select * into v_request from public.return_requests where id = p_return_id for update;
  if not found then raise exception 'Return not found.'; end if;
  if v_request.status <> 'requested' then raise exception 'This return was already %.', v_request.status; end if;
  if not p_approve and v_note is null then raise exception 'Say why the return is declined; the customer sees it.'; end if;
  select * into v_order from public.orders where id = v_request.order_id;
  update public.return_requests set status = v_status, staff_note = v_note, decided_by = v_uid, decided_at = now() where id = p_return_id;
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'return.' || v_status, 'order', v_request.order_id, jsonb_build_object('order_number', v_order.order_number, 'note', v_note));
  perform public.notify_customer(v_request.order_id, case when p_approve then 'Return approved' else 'Return declined' end,
    case when p_approve then 'Your return for order ' || v_order.order_number || ' was approved.' || coalesce(' ' || v_note, '')
         else 'Your return for order ' || v_order.order_number || ' was declined: ' || v_note end);
  return v_status;
end;
$function$;

-- Recording a refund on the order closes its approved return.
create or replace function public.close_return_on_refund()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  update public.return_requests set status = 'refunded' where order_id = new.order_id and status = 'approved';
  return new;
end;
$function$;
create trigger order_refunds_close_return after insert on public.order_refunds
  for each row execute function public.close_return_on_refund();

revoke all on function public.request_return(uuid, jsonb, text) from public, anon;
grant execute on function public.request_return(uuid, jsonb, text) to authenticated;
revoke all on function public.decide_return(uuid, boolean, text) from public, anon;
grant execute on function public.decide_return(uuid, boolean, text) to authenticated;
revoke all on function public.close_return_on_refund() from public, anon, authenticated;
