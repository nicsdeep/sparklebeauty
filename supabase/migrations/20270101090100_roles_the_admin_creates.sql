-- Roles the Admin creates herself. One `roles` table holds the four built-in roles and any
-- she adds; `role_permissions` (the ticks) and `profiles` point to it. Nothing a person may do
-- today changes: every existing tick is carried over to its role's row.
--
-- `profiles.role` stays as it is for the built-in roles (and 'customer'); a person on a role the
-- Admin made has `role = 'custom'`. `profiles.role_id` says which role, and is kept in step with
-- `role` by a trigger, so a role can never disagree with itself.

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and length(name) between 2 and 40),
  builtin public.app_role unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index roles_name_key on public.roles (lower(name));
alter table public.roles enable row level security;
-- The team reads role names (a person's own role is shown to them). Changes go through the functions below.
create policy "roles read (team)" on public.roles for select to authenticated using ((select public.is_admin()));

insert into public.roles (name, builtin) values
  ('Admin', 'admin'), ('Manager', 'manager'), ('Associate Manager', 'associate_manager'), ('Cashier', 'cashier');

-- Profiles: which role.
alter table public.profiles add column role_id uuid references public.roles (id) on delete restrict;
create index profiles_role_id_idx on public.profiles (role_id) where role_id is not null;

create or replace function public.profiles_role_sync() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if new.role::text = 'custom' then
    if new.role_id is null or not exists (select 1 from public.roles r where r.id = new.role_id and r.builtin is null) then
      raise exception 'Choose a role.';
    end if;
  else
    -- A built-in role names its own row; a customer has none.
    new.role_id := (select r.id from public.roles r where r.builtin = new.role);
  end if;
  return new;
end;
$$;
create trigger profiles_role_sync before insert or update of role, role_id on public.profiles
  for each row execute function public.profiles_role_sync();
update public.profiles set role = role where role::text <> 'customer';

-- Only an admin changes a role, whichever column says it.
create or replace function public.guard_profile_privileges() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  -- Only requests coming from the app's API roles are restricted.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if (new.role <> 'customer' or new.role_id is not null) and not public.is_role_admin() then
      raise exception 'Only an admin can create a profile with role %', new.role
        using errcode = '42501';
    end if;
    return new;
  end if;

  if (new.role is distinct from old.role or new.role_id is distinct from old.role_id) and not public.is_role_admin() then
    raise exception 'Only an admin can change a user''s role' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- The ticks point to the role's row.
alter table public.role_permissions add column role_id uuid references public.roles (id) on delete cascade;
update public.role_permissions rp set role_id = r.id from public.roles r where r.builtin = rp.role;
alter table public.role_permissions alter column role_id set not null;
alter table public.role_permissions drop constraint role_permissions_pkey;
alter table public.role_permissions drop column role;
alter table public.role_permissions add primary key (role_id, permission);

create or replace function public.has_permission(p_key text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select case
    when pr.role = 'admin' then exists (select 1 from public.permissions where key = p_key)
    else coalesce((select rp.allowed from public.role_permissions rp where rp.role_id = pr.role_id and rp.permission = p_key), false)
  end
  from (select (select role from public.profiles where id = auth.uid()) as role,
               (select role_id from public.profiles where id = auth.uid()) as role_id) pr
$$;

create or replace function public.permission_limit(p_key text) returns numeric
language sql stable security definer set search_path to 'public' as $$
  select case
    when pr.role = 'admin' then 100
    else (select rp.limit_percent from public.role_permissions rp where rp.role_id = pr.role_id and rp.permission = p_key and rp.allowed)
  end
  from (select (select role from public.profiles where id = auth.uid()) as role,
               (select role_id from public.profiles where id = auth.uid()) as role_id) pr
$$;

create or replace function public.payment_pos_stk_check(p_user uuid, p_client_ref text, p_phone text, p_amount numeric)
 RETURNS TABLE(amount numeric, existing_id uuid, existing_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_role text;
  v_role_id uuid;
  v_tx public.payment_transactions%rowtype;
begin
  select role::text, role_id into v_role, v_role_id from public.profiles where id = p_user;
  if v_role is null or not (v_role = 'admin' or coalesce((select rp.allowed from public.role_permissions rp
       where rp.role_id = v_role_id and rp.permission = 'pos.sell'), false)) then
    raise exception 'Only staff can use the POS.' using errcode = '42501';
  end if;
  if not coalesce((select mpesa_live from public.store_settings), false) then
    raise exception 'Real M-Pesa is not switched on yet. Enter the customer''s M-Pesa code instead.';
  end if;
  if p_client_ref is null or length(p_client_ref) not between 8 and 64 then
    raise exception 'This sale has no reference. Refresh the page and try again.';
  end if;
  if exists (select 1 from public.orders where client_ref = p_client_ref) then
    raise exception 'This sale was already recorded.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount <> ceil(p_amount) then
    raise exception 'An M-Pesa request is for whole shillings, KES 1 or more.';
  end if;
  if p_amount > 250000 then
    raise exception 'M-Pesa takes at most KES 250,000 in one payment. Split the sale.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pos_stk:' || p_client_ref, 0));
  -- Money already received for this sale and amount, or a request still on the phone: hand that
  -- one back instead of asking the customer to pay twice.
  select * into v_tx from public.payment_transactions t
  where t.pos_client_ref = p_client_ref and t.source = 'stk' and t.order_id is null and t.amount = p_amount
    and ((t.status = 'unmatched' and t.verified_at is not null)
      or (t.status = 'pending' and t.phone = p_phone and t.created_at > now() - interval '70 seconds'))
  order by (t.status = 'unmatched') desc, t.created_at desc limit 1;
  if found then
    return query select v_tx.amount, v_tx.id, v_tx.status;
    return;
  end if;
  if (select count(*) from public.payment_transactions t where t.pos_client_ref = p_client_ref and t.created_at > now() - interval '1 hour') >= 6 then
    raise exception 'Too many M-Pesa requests for this sale. Take another way to pay, or start the sale again.';
  end if;
  return query select p_amount, null::uuid, null::text;
end;
$$
;

-- Ticks are set by role row. The Admin role cannot be changed; a role the Admin made may be
-- given anything that is not for the Admin only; the Cashier keeps its own limits.
drop function public.set_role_permission(public.app_role, text, boolean, numeric);
create function public.set_role_permission(p_role_id uuid, p_permission text, p_allowed boolean, p_limit numeric default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_role public.roles;
  v_perm public.permissions;
  v_old public.role_permissions;
  v_limit numeric(5,2);
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can change what a role may do.' using errcode = '42501';
  end if;
  select * into v_role from public.roles where id = p_role_id for update;
  if not found then
    raise exception 'That role no longer exists.';
  end if;
  if v_role.builtin = 'admin' then
    raise exception 'The Admin can always do everything. This role cannot be changed.';
  end if;
  select * into v_perm from public.permissions where key = p_permission;
  if not found then
    raise exception 'That permission does not exist.';
  end if;
  if v_perm.admin_only and p_allowed then
    raise exception '% is for the Admin only.', v_perm.label;
  end if;
  if v_role.builtin = 'cashier' and p_allowed and not v_perm.cashier_allowed then
    raise exception 'A cashier cannot be given: %.', v_perm.label;
  end if;
  v_limit := case when v_perm.has_limit and p_allowed then p_limit end;
  if v_perm.has_limit and p_allowed and (v_limit is null or v_limit <= 0 or v_limit > 100) then
    raise exception 'Enter the limit as a percentage between 1 and 100.';
  end if;
  select * into v_old from public.role_permissions where role_id = p_role_id and permission = p_permission;
  insert into public.role_permissions (role_id, permission, allowed, limit_percent, updated_by, updated_at)
  values (p_role_id, p_permission, p_allowed, v_limit, auth.uid(), now())
  on conflict (role_id, permission) do update set allowed = excluded.allowed, limit_percent = excluded.limit_percent, updated_by = excluded.updated_by, updated_at = now();
  if v_old.allowed is distinct from p_allowed or v_old.limit_percent is distinct from v_limit then
    insert into public.activity_log (actor_id, action, entity_type, details)
    values (auth.uid(), 'role.permission_changed', 'role', jsonb_build_object('role', coalesce(v_role.builtin::text, v_role.name), 'permission', p_permission, 'label', v_perm.label,
      'before', jsonb_build_object('allowed', coalesce(v_old.allowed, false), 'limit', v_old.limit_percent),
      'after', jsonb_build_object('allowed', p_allowed, 'limit', v_limit)));
  end if;
end;
$$;
revoke all on function public.set_role_permission(uuid, text, boolean, numeric) from public, anon;
grant execute on function public.set_role_permission(uuid, text, boolean, numeric) to authenticated, service_role;

-- Add a role, or rename one the Admin made. A built-in role keeps its name.
create function public.role_save(p_name text, p_id uuid default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_role public.roles;
  v_id uuid;
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can add or change roles.' using errcode = '42501';
  end if;
  if length(v_name) not between 2 and 40 then
    raise exception 'Give the role a name of 2 to 40 letters.';
  end if;
  if exists (select 1 from public.roles r where lower(r.name) = lower(v_name) and r.id is distinct from p_id) then
    raise exception 'There is already a role called %.', v_name;
  end if;
  if p_id is null then
    insert into public.roles (name, created_by) values (v_name, auth.uid()) returning id into v_id;
    insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'role.created', 'role', v_id, jsonb_build_object('role', v_name));
    return v_id;
  end if;
  select * into v_role from public.roles where id = p_id for update;
  if not found then
    raise exception 'That role no longer exists.';
  end if;
  if v_role.builtin is not null then
    raise exception 'The % role keeps its name.', v_role.name;
  end if;
  if v_role.name <> v_name then
    update public.roles set name = v_name where id = p_id;
    insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
    values (auth.uid(), 'role.renamed', 'role', p_id, jsonb_build_object('role', v_name, 'before', v_role.name));
  end if;
  return p_id;
end;
$$;
revoke all on function public.role_save(text, uuid) from public, anon;
grant execute on function public.role_save(text, uuid) to authenticated, service_role;

-- Delete a role the Admin made, once nobody is on it. Its ticks go with it.
create function public.role_delete(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_role public.roles;
  v_people integer;
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can delete a role.' using errcode = '42501';
  end if;
  select * into v_role from public.roles where id = p_id for update;
  if not found then
    return;
  end if;
  if v_role.builtin is not null then
    raise exception 'The % role is part of the system and cannot be deleted.', v_role.name;
  end if;
  select count(*) into v_people from public.profiles where role_id = p_id;
  if v_people > 0 then
    raise exception 'Move the % on this role to another role first.', case when v_people = 1 then '1 person' else v_people || ' people' end;
  end if;
  delete from public.roles where id = p_id;
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'role.deleted', 'role', p_id, jsonb_build_object('role', v_role.name));
end;
$$;
revoke all on function public.role_delete(uuid) from public, anon;
grant execute on function public.role_delete(uuid) to authenticated, service_role;

-- A user is saved with the role's row.
drop function public.admin_save_staff_user(text, text, text, public.app_role, text, text);
create or replace function public.admin_save_staff_user(p_email text, p_full_name text, p_phone text, p_role_id uuid, p_password text DEFAULT NULL::text, p_username text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_email text := lower(trim(p_email));
  v_username text := nullif(lower(trim(coalesce(p_username, ''))), '');
  v_id uuid;
  v_old public.profiles;
  v_new boolean := false;
  v_role public.roles;
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can manage users.' using errcode = '42501';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'Enter the person''s name.';
  end if;
  select * into v_role from public.roles where id = p_role_id;
  if not found then
    raise exception 'Choose a role.';
  end if;
  if v_username is not null and v_username !~ '^[a-z][a-z0-9._-]{1,29}$' then
    raise exception 'A username is 2 to 30 small letters or numbers, starting with a letter.';
  end if;
  if v_username is not null and exists (select 1 from public.profiles p join auth.users u on u.id = p.id where p.username = v_username and lower(u.email) <> v_email) then
    raise exception 'That username is taken.';
  end if;

  select u.id into v_id from auth.users u where lower(u.email) = v_email;
  if v_id is null then
    if p_password is null or length(p_password) < 8 then
      raise exception 'Set a temporary password of at least 8 characters.';
    end if;
    v_new := true;
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
            extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('full_name', trim(p_full_name), 'phone', nullif(trim(p_phone), '')),
            now(), now(), '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now());
  elsif coalesce(p_password, '') <> '' then
    if length(p_password) < 8 then
      raise exception 'Passwords need at least 8 characters.';
    end if;
    update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = v_id;
  end if;

  if v_id = auth.uid() and v_role.builtin is distinct from 'admin' then
    raise exception 'You can''t remove your own admin access.';
  end if;
  select * into v_old from public.profiles where id = v_id;
  update public.profiles
  set role = coalesce(v_role.builtin, 'custom'), role_id = v_role.id, full_name = trim(p_full_name), phone = nullif(trim(p_phone), ''), email = v_email, username = v_username, updated_at = now()
  where id = v_id;
  if not public.active_admin_exists() then
    raise exception 'There must always be at least one active Admin.';
  end if;

  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when v_new then 'user.created' else 'user.saved' end, 'profile', v_id, jsonb_build_object(
    'name', trim(p_full_name), 'role', coalesce(v_role.builtin::text, v_role.name), 'password_changed', (not v_new and coalesce(p_password, '') <> ''),
    'before', case when v_new then null else jsonb_build_object('name', v_old.full_name, 'role', coalesce((select coalesce(r.builtin::text, r.name) from public.roles r where r.id = v_old.role_id), v_old.role::text), 'username', v_old.username, 'phone', v_old.phone) end,
    'after', jsonb_build_object('name', trim(p_full_name), 'role', coalesce(v_role.builtin::text, v_role.name), 'username', v_username, 'phone', nullif(trim(p_phone), ''))));
  return v_id;
end;
$$;
revoke all on function public.admin_save_staff_user(text, text, text, uuid, text, text) from public, anon;
grant execute on function public.admin_save_staff_user(text, text, text, uuid, text, text) to authenticated, service_role;

drop function public.admin_list_users();
create function public.admin_list_users()
returns table (id uuid, full_name text, username text, email text, phone text, role public.app_role, active boolean,
               last_sign_in_at timestamptz, created_at timestamptz, role_id uuid, role_name text)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can manage users.' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, p.username, coalesce(p.email, u.email::text), p.phone, p.role,
         (u.banned_until is null or u.banned_until < now()), u.last_sign_in_at, p.created_at, p.role_id, r.name
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.roles r on r.id = p.role_id
  where p.role <> 'customer'
  order by (p.role = 'admin') desc, p.full_name;
end;
$$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated, service_role;
