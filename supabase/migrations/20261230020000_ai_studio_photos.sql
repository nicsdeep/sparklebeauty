-- Studio pictures made by OpenAI (lib/openai.ts). Staff with the new permission turn a product's
-- own photo into a clean studio picture. Every request is recorded here first, so use is limited
-- and visible: who asked, for what, how it ended and how much it used. The OpenAI key itself lives
-- only in the server's environment (OPENAI_API_KEY); nothing in the database holds it.

-- A new kind of action gets its own permission (AGENTS section 10, rule 17). It costs money per
-- picture, so no role has it until the Admin ticks it; the Admin always has everything.
insert into public.permissions (key, area, label, sort, admin_only, cashier_allowed, has_limit)
values ('products.ai_photo', 'Products', 'Make studio pictures with AI (each picture costs money)', 33, false, false, false);
insert into public.role_permissions (role, permission, allowed)
select r.role, 'products.ai_photo', false
from (select distinct role from public.role_permissions) r;

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  feature text not null check (feature in ('studio_photo')),
  actor uuid not null references public.profiles (id),
  subject text,
  status text not null default 'started' check (status in ('started', 'done', 'failed')),
  model text,
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  request_id text,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
comment on table public.ai_usage is 'One row per request sent to OpenAI: who, what for, how it ended, tokens used.';
create index ai_usage_created_idx on public.ai_usage (created_at desc);
create index ai_usage_actor_idx on public.ai_usage (actor, created_at desc);

alter table public.ai_usage enable row level security;
-- Read by those who may make pictures; written only by the two functions below.
create policy "ai usage read" on public.ai_usage for select to authenticated
  using ((select public.has_permission('products.ai_photo')));

-- Opens a request: checks the permission and the limits, records it, returns its id.
create or replace function public.ai_usage_begin(p_feature text, p_subject text)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  if not public.has_permission('products.ai_photo') then
    raise exception 'You do not have permission to make studio pictures.' using errcode = '42501';
  end if;
  -- One person at a time: a second click waits for the first, so the counts below are exact.
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || auth.uid()::text, 0));
  if exists (select 1 from public.ai_usage where actor = auth.uid() and status = 'started' and created_at > now() - interval '5 minutes') then
    raise exception 'A studio picture is already being made. Wait for it to finish.';
  end if;
  if (select count(*) from public.ai_usage where actor = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'You have made 30 studio pictures in the last hour. Try again later.';
  end if;
  if (select count(*) from public.ai_usage where created_at > now() - interval '24 hours') >= 300 then
    raise exception 'The shop has made 300 studio pictures in the last 24 hours. Try again tomorrow.';
  end if;
  insert into public.ai_usage (feature, actor, subject) values (p_feature, auth.uid(), left(p_subject, 500)) returning id into v_id;
  return v_id;
end;
$function$;

-- Closes the caller's own open request with how it ended.
create or replace function public.ai_usage_finish(p_id uuid, p_ok boolean, p_model text, p_input_tokens integer, p_output_tokens integer,
  p_total_tokens integer, p_request_id text, p_error text)
returns void
language sql security definer set search_path to 'public'
as $function$
  update public.ai_usage
  set status = case when p_ok then 'done' else 'failed' end, model = p_model, input_tokens = p_input_tokens, output_tokens = p_output_tokens,
      total_tokens = p_total_tokens, request_id = left(p_request_id, 200), error = left(p_error, 500), finished_at = now()
  where id = p_id and actor = auth.uid() and status = 'started'
$function$;

revoke all on function public.ai_usage_begin(text, text) from public, anon;
revoke all on function public.ai_usage_finish(uuid, boolean, text, integer, integer, integer, text, text) from public, anon;
grant execute on function public.ai_usage_begin(text, text) to authenticated;
grant execute on function public.ai_usage_finish(uuid, boolean, text, integer, integer, integer, text, text) to authenticated;
