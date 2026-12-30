-- One centre for everything the shop asks OpenAI (lib/ai.ts). The models, the monthly spending
-- limit and each feature's on/off switch are settings an Admin changes in Admin, Settings: no code
-- change and no redeploy. Every request is priced here from one price list, so the spending limit
-- and the usage report read the same figures. Repeated questions are answered from a cache.

-- 1. Settings: one row.
create table public.ai_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  -- The everyday model, and a dearer one used only where an Admin asks for it by name (the
  -- "more detailed" report summary, which needs settings.shop).
  default_model text not null default 'gpt-6-luna',
  complex_model text not null default 'gpt-6-sol',
  image_model text not null default 'gpt-image-2.6-sunburst',
  -- Stop when this month's estimated spend reaches this many US dollars.
  monthly_limit_usd numeric(10, 2) not null default 10 check (monthly_limit_usd >= 0),
  describe_on boolean not null default true,
  studio_on boolean not null default true,
  insights_on boolean not null default true,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
insert into public.ai_settings default values;
alter table public.ai_settings enable row level security;
create policy "ai settings read (team)" on public.ai_settings for select to authenticated using ((select public.is_admin()));

-- 2. Prices, US dollars per million tokens (OpenAI's price list on 2026-12-30), and per picture
--    for an image model (medium quality, 1024 x 1024). A model missing here is priced as the
--    dearest listed, so an unknown model can never slip under the spending limit.
create table public.ai_models (
  model text primary key,
  input_usd numeric(10, 4) not null default 0,
  cached_input_usd numeric(10, 4) not null default 0,
  output_usd numeric(10, 4) not null default 0,
  image_usd numeric(10, 5) not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.ai_models (model, input_usd, cached_input_usd, output_usd, image_usd) values
  ('gpt-6-luna', 0.10, 0.01, 0.50, 0),
  ('gpt-5.4-nano', 0.20, 0.02, 1.25, 0),
  ('gpt-5.4-mini', 0.75, 0.075, 4.50, 0),
  ('gpt-6-sol', 2.00, 0.20, 10.00, 0),
  ('gpt-6-astra', 10.00, 1.00, 50.00, 0),
  ('gpt-image-2.6-sunburst', 0, 0, 0, 0.04347);
alter table public.ai_models enable row level security;
create policy "ai models read (team)" on public.ai_models for select to authenticated using ((select public.is_admin()));

-- 3. Usage: what each request cost, and whether it was answered from the cache.
alter table public.ai_usage
  add column cached_tokens integer,
  add column image_model text,
  add column cost_usd numeric(10, 5) not null default 0,
  add column from_cache boolean not null default false;
alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check check (feature in ('studio_photo', 'describe', 'insights'));

-- 4. The cache: the same question (same feature, model and words) is answered once.
create table public.ai_cache (
  key text primary key,
  feature text not null,
  output text not null,
  hits integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.ai_cache enable row level security; -- no policies: read and written only by the functions below

create or replace function public.ai_cache_get(p_key text, p_max_age interval)
returns text
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_out text;
begin
  if not public.is_admin() then return null; end if;
  update public.ai_cache set hits = hits + 1 where key = p_key and created_at > now() - p_max_age returning output into v_out;
  return v_out;
end;
$function$;

create or replace function public.ai_cache_put(p_key text, p_feature text, p_output text)
returns void
language sql security definer set search_path to 'public'
as $function$
  insert into public.ai_cache (key, feature, output)
  select p_key, p_feature, p_output where public.is_admin()
  on conflict (key) do update set output = excluded.output, created_at = now(), hits = 0
$function$;

-- 5. Opening a request: switch, permission, limits and the month's spending, in that order.
create or replace function public.ai_month_spend()
returns numeric
language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(sum(cost_usd), 0) from public.ai_usage where created_at >= date_trunc('month', now())
$function$;

drop function public.ai_usage_begin(text, text);
create or replace function public.ai_usage_begin(p_feature text, p_subject text, p_complex boolean default false)
returns table (id uuid, model text, image_model text)
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_set public.ai_settings%rowtype;
  v_id uuid;
  v_hour integer;
begin
  select * into v_set from public.ai_settings;
  if not v_set.enabled or not (case p_feature when 'studio_photo' then v_set.studio_on when 'describe' then v_set.describe_on
       when 'insights' then v_set.insights_on else false end) then
    raise exception 'This AI feature is switched off. An Admin can switch it on in Settings.';
  end if;
  if not public.has_permission(case p_feature when 'studio_photo' then 'products.ai_photo' when 'describe' then 'products.edit'
       else 'reports.view' end) then
    raise exception 'You do not have permission to use this.' using errcode = '42501';
  end if;
  if p_complex and not public.has_permission('settings.shop') then
    raise exception 'Only an Admin can ask for the more detailed (dearer) model.' using errcode = '42501';
  end if;
  -- One person at a time: a second click waits for the first, so the counts below are exact.
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || auth.uid()::text, 0));
  if public.ai_month_spend() >= v_set.monthly_limit_usd then
    raise exception 'The shop has reached this month''s AI spending limit (USD %). An Admin can raise it in Settings.', to_char(v_set.monthly_limit_usd, 'FM999,990.00');
  end if;
  if p_feature = 'studio_photo' and exists (select 1 from public.ai_usage u where u.actor = auth.uid() and u.feature = 'studio_photo'
       and u.status = 'started' and u.created_at > now() - interval '5 minutes') then
    raise exception 'A studio picture is already being made. Wait for it to finish.';
  end if;
  v_hour := case when p_feature = 'studio_photo' then 30 else 60 end;
  if (select count(*) from public.ai_usage u where u.actor = auth.uid() and u.feature = p_feature and u.created_at > now() - interval '1 hour') >= v_hour then
    raise exception 'You have used this % times in the last hour. Try again later.', v_hour;
  end if;
  if p_feature = 'studio_photo' and (select count(*) from public.ai_usage u where u.feature = 'studio_photo' and u.created_at > now() - interval '24 hours') >= 300 then
    raise exception 'The shop has made 300 studio pictures in the last 24 hours. Try again tomorrow.';
  end if;
  insert into public.ai_usage (feature, actor, subject) values (p_feature, auth.uid(), left(p_subject, 500)) returning ai_usage.id into v_id;
  return query select v_id, case when p_complex then v_set.complex_model else v_set.default_model end, v_set.image_model;
end;
$function$;

-- 6. Closing it: the cost is worked out here, from the one price list.
drop function public.ai_usage_finish(uuid, boolean, text, integer, integer, integer, text, text);
create or replace function public.ai_usage_finish(p_id uuid, p_ok boolean, p_model text, p_image_model text, p_input_tokens integer,
  p_cached_tokens integer, p_output_tokens integer, p_request_id text, p_error text, p_from_cache boolean)
returns numeric
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_price public.ai_models%rowtype;
  v_cost numeric := 0;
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
  update public.ai_usage
  set status = case when p_ok then 'done' else 'failed' end, model = p_model, image_model = p_image_model,
      input_tokens = p_input_tokens, cached_tokens = p_cached_tokens, output_tokens = p_output_tokens,
      total_tokens = coalesce(p_input_tokens, 0) + coalesce(p_output_tokens, 0), cost_usd = round(v_cost, 5), from_cache = coalesce(p_from_cache, false),
      request_id = left(p_request_id, 200), error = left(p_error, 500), finished_at = now()
  where id = p_id and actor = auth.uid() and status = 'started';
  return round(v_cost, 5);
end;
$function$;

-- 7. Changing the settings: the Admin only (settings.shop is an Admin-only permission).
create or replace function public.ai_settings_save(p_enabled boolean, p_default_model text, p_complex_model text, p_image_model text,
  p_monthly_limit_usd numeric, p_describe_on boolean, p_studio_on boolean, p_insights_on boolean)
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
      updated_by = auth.uid(), updated_at = now();
  insert into public.activity_log (actor_id, action, entity_type, details)
  values (auth.uid(), 'settings.ai', 'settings', jsonb_build_object('before', to_jsonb(v_old) - 'updated_at' - 'updated_by',
    'after', (select to_jsonb(s) - 'updated_at' - 'updated_by' from public.ai_settings s)));
end;
$function$;

revoke all on function public.ai_cache_get(text, interval) from public, anon;
revoke all on function public.ai_cache_put(text, text, text) from public, anon;
revoke all on function public.ai_month_spend() from public, anon;
revoke all on function public.ai_usage_begin(text, text, boolean) from public, anon;
revoke all on function public.ai_usage_finish(uuid, boolean, text, text, integer, integer, integer, text, text, boolean) from public, anon;
revoke all on function public.ai_settings_save(boolean, text, text, text, numeric, boolean, boolean, boolean) from public, anon;
grant execute on function public.ai_cache_get(text, interval) to authenticated;
grant execute on function public.ai_cache_put(text, text, text) to authenticated;
grant execute on function public.ai_month_spend() to authenticated;
grant execute on function public.ai_usage_begin(text, text, boolean) to authenticated;
grant execute on function public.ai_usage_finish(uuid, boolean, text, text, integer, integer, integer, text, text, boolean) to authenticated;
grant execute on function public.ai_settings_save(boolean, text, text, text, numeric, boolean, boolean, boolean) to authenticated;
