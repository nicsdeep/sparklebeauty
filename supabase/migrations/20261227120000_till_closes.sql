-- End-of-day till close (completeness gap F3). A cashier counts the cash in the drawer and the
-- system compares it with what the till should hold: the cash they started with, plus their cash
-- sales since their last close, less cash refunds they handed out. Each close is kept, with the
-- difference, so an admin can see shortages and overages per cashier.

create table public.till_closes (
  id uuid primary key default gen_random_uuid(),
  cashier_id uuid not null references public.profiles(id),
  from_at timestamptz not null,
  to_at timestamptz not null default now(),
  sales_count integer not null,
  -- Money taken per method: {"cash": 0, "mpesa": 0, "card": 0, "bank_transfer": 0, "other": 0}
  totals jsonb not null,
  cash_refunds numeric(12,2) not null default 0,
  opening_float numeric(12,2) not null default 0 check (opening_float >= 0),
  expected_cash numeric(12,2) not null,
  counted_cash numeric(12,2) not null check (counted_cash >= 0),
  difference numeric(12,2) generated always as (counted_cash - expected_cash) stored,
  note text,
  created_at timestamptz not null default now()
);
create index till_closes_cashier_idx on public.till_closes (cashier_id, to_at desc);
alter table public.till_closes enable row level security;
-- Read: admins see every close, a cashier their own. Written only by close_till().
create policy "till closes read" on public.till_closes for select to authenticated
  using ((select public.is_role_admin()) or cashier_id = (select auth.uid()));

-- What the cashier's till should hold now: everything since their last close (or since midnight
-- in Nairobi if they have never closed). Test and cancelled sales are left out.
create or replace function public.till_summary(p_cashier uuid default null)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  v_cashier uuid := coalesce(p_cashier, auth.uid());
  v_from timestamptz;
  v_totals jsonb;
  v_count integer;
  v_refunds numeric(12,2);
begin
  if not public.is_admin() then
    raise exception 'Only staff can see a till.' using errcode = '42501';
  end if;
  if v_cashier is distinct from auth.uid() and not public.is_role_admin() then
    raise exception 'Only an admin can see another cashier''s till.' using errcode = '42501';
  end if;
  select coalesce(max(to_at), date_trunc('day', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi')
    into v_from from public.till_closes where cashier_id = v_cashier;
  select count(distinct o.id),
         jsonb_build_object(
           'cash', coalesce(sum(p.amount) filter (where p.method = 'cash'), 0),
           'mpesa', coalesce(sum(p.amount) filter (where p.method = 'mpesa'), 0),
           'card', coalesce(sum(p.amount) filter (where p.method = 'card'), 0),
           'bank_transfer', coalesce(sum(p.amount) filter (where p.method = 'bank_transfer'), 0),
           'other', coalesce(sum(p.amount) filter (where p.method = 'other'), 0))
    into v_count, v_totals
  from public.orders o join public.payments p on p.order_id = o.id and p.status in ('paid', 'refunded')
  where o.created_by = v_cashier and o.channel <> 'online' and o.created_at > v_from
    and o.status <> 'cancelled' and not o.is_test;
  select coalesce(sum(amount), 0) into v_refunds
  from public.order_refunds where created_by = v_cashier and method = 'cash' and created_at > v_from;
  return jsonb_build_object('cashier_id', v_cashier, 'from_at', v_from, 'sales_count', v_count, 'totals', v_totals, 'cash_refunds', v_refunds);
end;
$function$;

create or replace function public.close_till(p_counted numeric, p_float numeric, p_note text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_sum jsonb;
  v_float numeric(12,2) := coalesce(p_float, 0);
  v_expected numeric(12,2);
  v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 500);
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only staff can close a till.' using errcode = '42501';
  end if;
  if p_counted is null or p_counted < 0 or v_float < 0 then
    raise exception 'Enter the cash you counted, and the cash you started with.';
  end if;
  -- One close at a time per cashier, so two taps can't close the same sales twice.
  perform pg_advisory_xact_lock(hashtext('till_close:' || v_uid::text));
  v_sum := public.till_summary(v_uid);
  v_expected := v_float + (v_sum->'totals'->>'cash')::numeric - (v_sum->>'cash_refunds')::numeric;
  if round(p_counted, 2) <> v_expected and v_note is null then
    raise exception 'The count is KES % % than expected. Add a note saying why.',
      to_char(abs(round(p_counted, 2) - v_expected), 'FM999,999,990.00'), case when p_counted < v_expected then 'less' else 'more' end;
  end if;
  insert into public.till_closes (cashier_id, from_at, sales_count, totals, cash_refunds, opening_float, expected_cash, counted_cash, note)
  values (v_uid, (v_sum->>'from_at')::timestamptz, (v_sum->>'sales_count')::int, v_sum->'totals', (v_sum->>'cash_refunds')::numeric,
          v_float, v_expected, round(p_counted, 2), v_note)
  returning id into v_id;
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'till.closed', 'till_close', v_id, jsonb_build_object('expected', v_expected, 'counted', round(p_counted, 2), 'note', v_note));
  return jsonb_build_object('id', v_id, 'expected', v_expected, 'difference', round(p_counted, 2) - v_expected);
end;
$function$;

revoke all on function public.till_summary(uuid) from public, anon;
grant execute on function public.till_summary(uuid) to authenticated;
revoke all on function public.close_till(numeric, numeric, text) from public, anon;
grant execute on function public.close_till(numeric, numeric, text) to authenticated;
