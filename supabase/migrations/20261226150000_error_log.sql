-- Error alerts (completeness gap I5). The server records each failure here (lib/alerts.ts, called
-- from instrumentation.ts and the daily health check), and error_record() says whether to email:
-- at most one email an hour for the same failure, and six an hour in all, so a fault that hits
-- every visitor can't flood the inbox. No personal data: a message, a path without its query,
-- and where it happened.

create table public.error_log (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  source text not null,
  path text,
  message text not null,
  occurrences integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  alerted_at timestamptz
);
create index error_log_last_seen_idx on public.error_log (last_seen_at desc);
alter table public.error_log enable row level security;
-- Read: staff. Written only by error_record(), which only the server may call.
create policy "error log read" on public.error_log for select to authenticated using ((select public.is_admin()));

create or replace function public.error_record(p_source text, p_path text, p_message text)
returns boolean
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_source text := left(coalesce(nullif(btrim(p_source), ''), 'server'), 60);
  v_path text := left(nullif(btrim(coalesce(p_path, '')), ''), 200);
  v_message text := left(coalesce(nullif(btrim(p_message), ''), 'Unknown error'), 500);
  v_row public.error_log%rowtype;
begin
  insert into public.error_log (fingerprint, source, path, message)
  values (md5(v_source || '|' || coalesce(v_path, '') || '|' || v_message), v_source, v_path, v_message)
  on conflict (fingerprint) do update set occurrences = error_log.occurrences + 1, last_seen_at = now()
  returning * into v_row;
  if (v_row.alerted_at is null or v_row.alerted_at < now() - interval '1 hour')
     and (select count(*) from public.error_log where alerted_at > now() - interval '1 hour') < 6 then
    update public.error_log set alerted_at = now() where id = v_row.id;
    return true;
  end if;
  return false;
end;
$function$;

revoke all on function public.error_record(text, text, text) from public, anon, authenticated;
grant execute on function public.error_record(text, text, text) to service_role;
