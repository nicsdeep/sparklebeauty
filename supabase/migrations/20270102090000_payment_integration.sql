-- Settings → Payment integration (Nicholas, 2027-01-01): the Admin sets the shop's M-Pesa details
-- in the system, without an engineer and without Vercel: the Safaricom environment (sandbox or
-- live), the shortcode, the till number customers pay, Buy Goods or Pay Bill, and the three Daraja
-- keys. This replaces "Daraja keys live only in Vercel": a value saved here is used, and a value
-- never saved still comes from the server's environment, so nothing changes until someone saves.
--
-- The three keys are encrypted by the server before they reach this table (lib/payment-integration.ts)
-- and are never sent back to a browser: the settings page is given only whether each is set and
-- its last four characters. The table has Row Level Security and no policies: no account reads or
-- writes it directly.
--   * payment_integration_save(): someone with settings.mpesa changes the fields they name;
--   * payment_integration_status(): the same people see the plain fields and the hints;
--   * payment_integration_read(): the server alone (service_role) reads the row to talk to Safaricom.

create table public.payment_integration (
  id boolean primary key default true check (id),
  environment text check (environment in ('sandbox', 'production')),
  shortcode text check (shortcode ~ '^[0-9]{4,10}$'),
  pay_to text check (pay_to ~ '^[0-9]{4,10}$'),
  transaction_type text check (transaction_type in ('CustomerBuyGoodsOnline', 'CustomerPayBillOnline')),
  consumer_key_enc text,
  consumer_secret_enc text,
  passkey_enc text,
  consumer_key_hint text,
  consumer_secret_hint text,
  passkey_hint text,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
comment on table public.payment_integration is 'The shop''s M-Pesa (Daraja) details set in Admin, Settings, Payment integration. One row. The keys are encrypted by the server.';

alter table public.payment_integration enable row level security;
revoke all on public.payment_integration from anon, authenticated;

-- Changes only the fields named in p_changes. The three keys arrive already encrypted, each with its hint.
create function public.payment_integration_save(p_changes jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  k text;
begin
  if not public.has_permission('settings.mpesa') then
    raise exception 'You are not allowed to change M-Pesa settings.' using errcode = '42501';
  end if;
  for k in select jsonb_object_keys(coalesce(p_changes, '{}'::jsonb)) loop
    if k not in ('environment', 'shortcode', 'pay_to', 'transaction_type', 'consumer_key_enc', 'consumer_secret_enc', 'passkey_enc',
                 'consumer_key_hint', 'consumer_secret_hint', 'passkey_hint') then
      raise exception 'Unknown setting: %', k;
    end if;
  end loop;
  insert into public.payment_integration (id) values (true) on conflict (id) do nothing;
  update public.payment_integration set
    environment = case when p_changes ? 'environment' then p_changes->>'environment' else environment end,
    shortcode = case when p_changes ? 'shortcode' then nullif(p_changes->>'shortcode', '') else shortcode end,
    pay_to = case when p_changes ? 'pay_to' then nullif(p_changes->>'pay_to', '') else pay_to end,
    transaction_type = case when p_changes ? 'transaction_type' then p_changes->>'transaction_type' else transaction_type end,
    consumer_key_enc = case when p_changes ? 'consumer_key_enc' then p_changes->>'consumer_key_enc' else consumer_key_enc end,
    consumer_secret_enc = case when p_changes ? 'consumer_secret_enc' then p_changes->>'consumer_secret_enc' else consumer_secret_enc end,
    passkey_enc = case when p_changes ? 'passkey_enc' then p_changes->>'passkey_enc' else passkey_enc end,
    consumer_key_hint = case when p_changes ? 'consumer_key_hint' then p_changes->>'consumer_key_hint' else consumer_key_hint end,
    consumer_secret_hint = case when p_changes ? 'consumer_secret_hint' then p_changes->>'consumer_secret_hint' else consumer_secret_hint end,
    passkey_hint = case when p_changes ? 'passkey_hint' then p_changes->>'passkey_hint' else passkey_hint end,
    updated_by = auth.uid(),
    updated_at = now()
  where id;
  -- Who changed what, for Team, Activity: the names of the settings only, never a value.
  insert into public.activity_log (actor_id, action, entity_type, details)
  values (auth.uid(), 'settings.updated', 'settings', jsonb_build_object('changed',
    (select coalesce(jsonb_agg('mpesa.' || replace(replace(x, '_enc', ''), '_hint', '') order by x), '[]'::jsonb)
     from jsonb_object_keys(p_changes) x where x not like '%\_hint')));
end;
$$;

-- What the settings page may show: never a key, only whether it is saved here and how it ends.
create function public.payment_integration_status()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not public.has_permission('settings.mpesa') then
    raise exception 'You are not allowed to see M-Pesa settings.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_build_object(
      'environment', i.environment, 'shortcode', i.shortcode, 'pay_to', i.pay_to, 'transaction_type', i.transaction_type,
      'consumer_key_hint', case when i.consumer_key_enc is not null then i.consumer_key_hint end,
      'consumer_secret_hint', case when i.consumer_secret_enc is not null then i.consumer_secret_hint end,
      'passkey_hint', case when i.passkey_enc is not null then i.passkey_hint end,
      'updated_at', i.updated_at,
      'updated_by', (select p.full_name from public.profiles p where p.id = i.updated_by))
    from public.payment_integration i), '{}'::jsonb);
end;
$$;

-- The server's own read, to talk to Safaricom. No signed-in account may call it.
create function public.payment_integration_read()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((select to_jsonb(i) - 'updated_by' from public.payment_integration i), '{}'::jsonb);
$$;

revoke all on function public.payment_integration_save(jsonb) from public, anon;
revoke all on function public.payment_integration_status() from public, anon;
revoke all on function public.payment_integration_read() from public, anon, authenticated;
grant execute on function public.payment_integration_save(jsonb) to authenticated;
grant execute on function public.payment_integration_status() to authenticated;
grant execute on function public.payment_integration_read() to service_role;
