-- "Ask Sparkle": the customer chat assistant on the shop (lib/ai.ts, components/shop/ask-sparkle.tsx).
-- A visitor is not signed in, so the server opens these requests itself (service role), with
-- limits per visitor, per network address and for the whole shop, under the same monthly
-- spending limit and the same usage record as every other AI request.

alter table public.ai_settings add column assistant_on boolean not null default true;

-- A visitor's request has no staff member: it carries a random visitor id and a hashed address.
alter table public.ai_usage alter column actor drop not null;
alter table public.ai_usage add column visitor text, add column ip_hash text;
alter table public.ai_usage add constraint ai_usage_who_check check (actor is not null or visitor is not null);
alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check check (feature in ('studio_photo', 'describe', 'insights', 'assistant'));
create index ai_usage_visitor_idx on public.ai_usage (visitor, created_at desc) where visitor is not null;
create index ai_usage_ip_idx on public.ai_usage (ip_hash, created_at desc) where ip_hash is not null;

-- Whether the shop shows the assistant. Readable by anyone: it says only on or off.
create or replace function public.ai_assistant_on()
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select coalesce((select enabled and assistant_on from public.ai_settings), false)
$function$;

-- One price calculation for staff and visitor requests alike.
create or replace function public.ai_cost(p_ok boolean, p_model text, p_image_model text, p_input_tokens integer, p_cached_tokens integer, p_output_tokens integer)
returns numeric
language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  v_price public.ai_models%rowtype;
  v_cost numeric;
begin
  select * into v_price from public.ai_models where model = p_model;
  if not found then
    select * into v_price from public.ai_models order by output_usd desc limit 1;
  end if;
  v_cost := (greatest(coalesce(p_input_tokens, 0) - coalesce(p_cached_tokens, 0), 0) * v_price.input_usd
           + coalesce(p_cached_tokens, 0) * v_price.cached_input_usd
           + coalesce(p_output_tokens, 0) * v_price.output_usd) / 1000000.0;
  if p_ok and p_image_model is not null then
    v_cost := v_cost + coalesce((select image_usd from public.ai_models where model = p_image_model),
                                (select max(image_usd) from public.ai_models));
  end if;
  return round(v_cost, 5);
end;
$function$;

create or replace function public.ai_usage_finish(p_id uuid, p_ok boolean, p_model text, p_image_model text, p_input_tokens integer,
  p_cached_tokens integer, p_output_tokens integer, p_request_id text, p_error text, p_from_cache boolean)
returns numeric
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_cost numeric := public.ai_cost(p_ok, p_model, p_image_model, p_input_tokens, p_cached_tokens, p_output_tokens);
begin
  update public.ai_usage
  set status = case when p_ok then 'done' else 'failed' end, model = p_model, image_model = p_image_model,
      input_tokens = p_input_tokens, cached_tokens = p_cached_tokens, output_tokens = p_output_tokens,
      total_tokens = coalesce(p_input_tokens, 0) + coalesce(p_output_tokens, 0), cost_usd = v_cost, from_cache = coalesce(p_from_cache, false),
      request_id = left(p_request_id, 200), error = left(p_error, 500), finished_at = now()
  where id = p_id and actor = auth.uid() and status = 'started';
  return v_cost;
end;
$function$;

-- Opens a visitor's question. The messages are for the visitor, in plain words.
create or replace function public.ai_assistant_begin(p_visitor text, p_ip_hash text)
returns table (id uuid, model text)
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_set public.ai_settings%rowtype;
  v_id uuid;
begin
  if p_visitor is null or length(p_visitor) < 16 then
    raise exception 'Please reload the page and try again.';
  end if;
  select * into v_set from public.ai_settings;
  if not (v_set.enabled and v_set.assistant_on) or public.ai_month_spend() >= v_set.monthly_limit_usd then
    raise exception 'Ask Sparkle is resting right now. Please talk to our team on WhatsApp.';
  end if;
  -- One visitor at a time, so the counts below are exact.
  perform pg_advisory_xact_lock(hashtextextended('ai_visitor:' || p_visitor, 0));
  if (select count(*) from public.ai_usage u where u.visitor = p_visitor and u.created_at > now() - interval '1 hour') >= 10
     or (p_ip_hash is not null and (select count(*) from public.ai_usage u where u.ip_hash = p_ip_hash and u.created_at > now() - interval '1 hour') >= 40) then
    raise exception 'You have asked many questions in a short time. Please try again in an hour, or talk to our team on WhatsApp.';
  end if;
  if (select count(*) from public.ai_usage u where u.feature = 'assistant' and u.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Ask Sparkle is very busy right now. Please try again shortly, or talk to our team on WhatsApp.';
  end if;
  insert into public.ai_usage (feature, visitor, ip_hash) values ('assistant', p_visitor, p_ip_hash) returning ai_usage.id into v_id;
  return query select v_id, v_set.default_model;
end;
$function$;

create or replace function public.ai_assistant_finish(p_id uuid, p_ok boolean, p_model text, p_input_tokens integer, p_cached_tokens integer,
  p_output_tokens integer, p_request_id text, p_error text, p_from_cache boolean)
returns void
language sql security definer set search_path to 'public'
as $function$
  update public.ai_usage
  set status = case when p_ok then 'done' else 'failed' end, model = p_model,
      input_tokens = p_input_tokens, cached_tokens = p_cached_tokens, output_tokens = p_output_tokens,
      total_tokens = coalesce(p_input_tokens, 0) + coalesce(p_output_tokens, 0),
      cost_usd = public.ai_cost(p_ok, p_model, null, p_input_tokens, p_cached_tokens, p_output_tokens), from_cache = coalesce(p_from_cache, false),
      request_id = left(p_request_id, 200), error = left(p_error, 500), finished_at = now()
  where id = p_id and feature = 'assistant' and status = 'started'
$function$;

-- The cache also serves the server's own visitor requests.
create or replace function public.ai_cache_get(p_key text, p_max_age interval)
returns text
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_out text;
begin
  if not (public.is_admin() or coalesce(auth.role(), '') = 'service_role') then return null; end if;
  update public.ai_cache set hits = hits + 1 where key = p_key and created_at > now() - p_max_age returning output into v_out;
  return v_out;
end;
$function$;

create or replace function public.ai_cache_put(p_key text, p_feature text, p_output text)
returns void
language sql security definer set search_path to 'public'
as $function$
  insert into public.ai_cache (key, feature, output)
  select p_key, p_feature, p_output where public.is_admin() or coalesce(auth.role(), '') = 'service_role'
  on conflict (key) do update set output = excluded.output, created_at = now(), hits = 0
$function$;

-- The Settings form gains the assistant's switch.
drop function public.ai_settings_save(boolean, text, text, text, numeric, boolean, boolean, boolean);
create or replace function public.ai_settings_save(p_enabled boolean, p_default_model text, p_complex_model text, p_image_model text,
  p_monthly_limit_usd numeric, p_describe_on boolean, p_studio_on boolean, p_insights_on boolean, p_assistant_on boolean)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_old public.ai_settings%rowtype;
begin
  if not public.has_permission('settings.shop') then
    raise exception 'Only an Admin can change the AI settings.' using errcode = '42501';
  end if;
  if p_default_model !~ '^[a-z0-9][a-z0-9.-]{2,60}$' or p_complex_model !~ '^[a-z0-9][a-z0-9.-]{2,60}$' or p_image_model !~ '^[a-z0-9][a-z0-9.-]{2,60}$' then
    raise exception 'A model name has small letters, numbers, dots and dashes only, e.g. gpt-6-luna.';
  end if;
  if p_monthly_limit_usd is null or p_monthly_limit_usd < 0 or p_monthly_limit_usd > 10000 then
    raise exception 'The monthly limit is between USD 0 and USD 10,000.';
  end if;
  select * into v_old from public.ai_settings for update;
  update public.ai_settings
  set enabled = p_enabled, default_model = p_default_model, complex_model = p_complex_model, image_model = p_image_model,
      monthly_limit_usd = p_monthly_limit_usd, describe_on = p_describe_on, studio_on = p_studio_on, insights_on = p_insights_on,
      assistant_on = p_assistant_on, updated_by = auth.uid(), updated_at = now();
  insert into public.activity_log (actor_id, action, entity_type, details)
  values (auth.uid(), 'settings.ai', 'settings', jsonb_build_object('before', to_jsonb(v_old) - 'updated_at' - 'updated_by',
    'after', (select to_jsonb(s) - 'updated_at' - 'updated_by' from public.ai_settings s)));
end;
$function$;

revoke all on function public.ai_assistant_on() from public;
revoke all on function public.ai_cost(boolean, text, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.ai_assistant_begin(text, text) from public, anon, authenticated;
revoke all on function public.ai_assistant_finish(uuid, boolean, text, integer, integer, integer, text, text, boolean) from public, anon, authenticated;
revoke all on function public.ai_settings_save(boolean, text, text, text, numeric, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.ai_assistant_on() to anon, authenticated, service_role;
grant execute on function public.ai_assistant_begin(text, text) to service_role;
grant execute on function public.ai_assistant_finish(uuid, boolean, text, integer, integer, integer, text, text, boolean) to service_role;
grant execute on function public.ai_cache_get(text, interval) to service_role;
grant execute on function public.ai_cache_put(text, text, text) to service_role;
grant execute on function public.ai_settings_save(boolean, text, text, text, numeric, boolean, boolean, boolean, boolean) to authenticated;
