-- Keep the staff pages awake too. The 30-minute idle test of 2026-12-29 showed the visit to the
-- home page and the sign-in page halved the first wait in the shop (3.4 s to 1.6 s), but signing
-- in, POS and Orders still started slowly: the visit never reached the part of the server that
-- serves them. The visit now also knocks on the staff pages. It carries no account, so each one
-- only answers "sign in first" (a redirect): nothing is read, shown or changed.

create or replace function public.keep_awake_tick()
returns boolean
language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare
  page text;
begin
  if not coalesce((select keep_awake from public.store_settings limit 1), false) then
    return false;
  end if;
  foreach page in array array['/', '/login', '/admin', '/admin/pos', '/admin/orders', '/admin/products'] loop
    perform net.http_get(url := public.site_url() || page, timeout_milliseconds := 20000);
  end loop;
  return true;
end;
$function$;
revoke all on function public.keep_awake_tick() from public, anon, authenticated;
