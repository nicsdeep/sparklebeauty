-- Keep the site awake. After about half an hour with no visitors the site's server goes to
-- sleep, and the next person waits about 3 seconds for the first page (measured 2026-12-29).
-- Every 5 minutes the database opens the shop's home page and the sign-in page, so the server
-- stays awake. It reads two public pages: no account, no secret, no data changed.
-- The Admin can turn it off in Settings (store_settings.keep_awake).

alter table public.store_settings add column keep_awake boolean not null default true;
comment on column public.store_settings.keep_awake is
  'On: the database opens the site every 5 minutes so its server never goes to sleep.';

create or replace function public.keep_awake_tick()
returns boolean
language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
begin
  if not coalesce((select keep_awake from public.store_settings limit 1), false) then
    return false;
  end if;
  perform net.http_get(url := public.site_url() || '/', timeout_milliseconds := 20000);
  perform net.http_get(url := public.site_url() || '/login', timeout_milliseconds := 20000);
  return true;
end;
$function$;
revoke all on function public.keep_awake_tick() from public, anon, authenticated;

select cron.schedule('keep-awake', '*/5 * * * *', $$select public.keep_awake_tick()$$);
