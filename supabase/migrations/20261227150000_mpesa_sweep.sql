-- Lost M-Pesa confirmations are settled without anyone opening Admin (completeness gap C5).
-- Every minute the database looks for M-Pesa prompts still waiting after a minute. Only when
-- there is one, it calls the site's /api/pay/sweep, which asks Safaricom how each ended and
-- records the answer through payment_stk_result(), the same path as before (AGENTS §10 rule 9).
-- The call carries a one-time ticket made here, valid for two minutes, so only the database can
-- start a sweep and no shared secret is stored anywhere.

create extension if not exists pg_net with schema extensions;

create table public.payment_sweep_tickets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table public.payment_sweep_tickets enable row level security;
-- No policies: nobody reads or writes tickets except the functions below.

-- The site the sweep calls. Change it here (a new migration) when the custom domain goes live.
create or replace function public.site_url() returns text
language sql immutable set search_path to 'public'
as $$ select 'https://sparklebeauty.vercel.app'::text $$;

-- Prompts to ask Safaricom about: waiting for more than a minute. payment_stk_result() itself
-- turns one that Safaricom can't answer for a day into a timeout, so the list empties.
create or replace function public.payment_sweep_pending()
returns setof text
language sql stable security definer set search_path to 'public'
as $$
  select checkout_request_id from public.payment_transactions
  where source = 'stk' and status = 'pending' and checkout_request_id is not null
    and created_at < now() - interval '1 minute'
  order by created_at limit 10
$$;

create or replace function public.payment_sweep_tick()
returns boolean
language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare
  v_ticket uuid;
begin
  delete from public.payment_sweep_tickets where created_at < now() - interval '1 day';
  if not exists (select 1 from public.payment_sweep_pending()) then
    return false;
  end if;
  insert into public.payment_sweep_tickets default values returning id into v_ticket;
  perform net.http_get(url := public.site_url() || '/api/pay/sweep?ticket=' || v_ticket::text, timeout_milliseconds := 30000);
  return true;
end;
$function$;

-- The site hands the ticket back; it is good once, for two minutes.
create or replace function public.payment_sweep_ticket_use(p_ticket uuid)
returns boolean
language plpgsql security definer set search_path to 'public'
as $function$
begin
  update public.payment_sweep_tickets set used_at = now()
  where id = p_ticket and used_at is null and created_at > now() - interval '2 minutes';
  return found;
end;
$function$;

revoke all on function public.payment_sweep_pending() from public, anon, authenticated;
revoke all on function public.payment_sweep_tick() from public, anon, authenticated;
revoke all on function public.payment_sweep_ticket_use(uuid) from public, anon, authenticated;
grant execute on function public.payment_sweep_pending() to service_role;
grant execute on function public.payment_sweep_ticket_use(uuid) to service_role;

select cron.schedule('mpesa-sweep', '* * * * *', $$select public.payment_sweep_tick()$$);
