-- Every box can be ticked for every role (Nicholas, 2027-01-01: the Admin decides what each
-- role may do, as in the system she used before; no box is locked). Two kinds of lock go:
-- "Admin only" (shop details, users and roles, M-Pesa settings) and "not for a cashier".
--
-- So that a tick really does something, what those three permissions open now follows the
-- tick instead of the Admin role. The Admin role itself stays protected: only the Admin can add
-- or change an Admin, nobody changes their own role or their own role's ticks, and there is
-- always one active Admin.

alter table public.permissions drop column admin_only, drop column cashier_allowed;

drop policy "store settings update (admin)" on public.store_settings;
create policy "store settings update (shop settings)" on public.store_settings for update to authenticated
  using ((select public.has_permission('settings.shop'))) with check ((select public.has_permission('settings.shop')));

create or replace function public.admin_list_users()
 RETURNS TABLE(id uuid, full_name text, username text, email text, phone text, role app_role, active boolean, last_sign_in_at timestamp with time zone, created_at timestamp with time zone, role_id uuid, role_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
begin
  if not public.has_permission('settings.users') then
    raise exception 'You are not allowed to manage users and roles.' using errcode = '42501';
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
  if not public.has_permission('settings.users') then
    raise exception 'You are not allowed to manage users and roles.' using errcode = '42501';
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
  select * into v_old from public.profiles where id = v_id;
  -- Someone who is not the Admin manages the team, but never an Admin, and never their own role.
  if not public.is_role_admin() then
    if v_role.builtin = 'admin' or v_old.role = 'admin' then
      raise exception 'Only the Admin can add or change an Admin.' using errcode = '42501';
    end if;
    if v_id = auth.uid() and v_old.role_id is distinct from v_role.id then
      raise exception 'You can''t change your own role.';
    end if;
  end if;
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

  if v_id = auth.uid() and v_old.role = 'admin' and v_role.builtin is distinct from 'admin' then
    raise exception 'You can''t remove your own admin access.';
  end if;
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

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_name text;
  v_was boolean;
begin
  if not public.has_permission('settings.users') then
    raise exception 'You are not allowed to manage users and roles.' using errcode = '42501';
  end if;
  if not public.is_role_admin() and exists (select 1 from public.profiles where id = p_user_id and role = 'admin') then
    raise exception 'Only the Admin can add or change an Admin.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You can''t deactivate your own account.';
  end if;
  select (u.banned_until is null or u.banned_until < now()), p.full_name into v_was, v_name
  from auth.users u left join public.profiles p on p.id = u.id where u.id = p_user_id;
  if not found then
    raise exception 'User not found.';
  end if;
  update auth.users
  set banned_until = case when p_active then null else 'infinity'::timestamptz end, updated_at = now()
  where id = p_user_id;
  if not p_active then
    delete from auth.sessions where user_id = p_user_id;
  end if;
  if not public.active_admin_exists() then
    raise exception 'There must always be at least one active Admin.';
  end if;
  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when p_active then 'user.activated' else 'user.deactivated' end, 'profile', p_user_id,
          jsonb_build_object('name', v_name, 'before', jsonb_build_object('active', v_was), 'after', jsonb_build_object('active', p_active)));
end;
$$;

create or replace function public.set_role_permission(p_role_id uuid, p_permission text, p_allowed boolean, p_limit numeric DEFAULT NULL::numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_role public.roles;
  v_perm public.permissions;
  v_old public.role_permissions;
  v_limit numeric(5,2);
begin
  if not public.has_permission('settings.users') then
    raise exception 'You are not allowed to manage users and roles.' using errcode = '42501';
  end if;
  select * into v_role from public.roles where id = p_role_id for update;
  if not found then
    raise exception 'That role no longer exists.';
  end if;
  if not public.is_role_admin() and p_role_id = (select role_id from public.profiles where id = auth.uid()) then
    raise exception 'You can''t change what your own role may do.' using errcode = '42501';
  end if;
  if v_role.builtin = 'admin' then
    raise exception 'The Admin can always do everything. This role cannot be changed.';
  end if;
  select * into v_perm from public.permissions where key = p_permission;
  if not found then
    raise exception 'That permission does not exist.';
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

create or replace function public.role_save(p_name text, p_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_role public.roles;
  v_id uuid;
begin
  if not public.has_permission('settings.users') then
    raise exception 'You are not allowed to manage users and roles.' using errcode = '42501';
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

create or replace function public.role_delete(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_role public.roles;
  v_people integer;
begin
  if not public.has_permission('settings.users') then
    raise exception 'You are not allowed to manage users and roles.' using errcode = '42501';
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

create or replace function public.payment_create_test_order(p_amount numeric, p_phone text)
 RETURNS TABLE(order_id uuid, order_number text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_uid uuid := auth.uid();
  v_order uuid;
  v_number text;
begin
  if not public.has_permission('settings.mpesa') then
    raise exception 'You are not allowed to change M-Pesa settings.' using errcode = '42501';
  end if;
  if p_amount not in (1, 10) then
    raise exception 'A payment test is KES 1 or KES 10.';
  end if;
  if coalesce(btrim(p_phone), '') = '' then
    raise exception 'Enter the phone number to pay from.';
  end if;
  v_number := 'SPK-' || nextval('public.order_number_seq');
  insert into public.orders (order_number, customer_id, channel, status, payment_status, delivery_method, customer_name, customer_phone,
                             subtotal, total_amount, notes, is_test, created_by)
  select v_number, v_uid, 'online'::public.sales_channel, 'pending'::public.order_status, 'pending'::public.payment_status, 'pickup', coalesce(nullif(p.full_name, ''), 'Payment test'), btrim(p_phone),
         p_amount, p_amount, 'Real-money M-Pesa payment test', true, v_uid
  from public.profiles p where p.id = v_uid
  returning id into v_order;
  insert into public.order_items (order_id, product_name, quantity, unit_price, line_total)
  values (v_order, 'M-Pesa payment test', 1, p_amount, p_amount);
  insert into public.payments (order_id, method, status, amount) values (v_order, 'mpesa', 'pending', p_amount);
  insert into public.order_events (order_id, status, note, created_by) values (v_order, 'pending', 'M-Pesa payment test started', v_uid);
  return query select v_order, v_number;
end;
$$;

create or replace function public.payment_set_live(p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.has_permission('settings.mpesa') then
    raise exception 'You are not allowed to change M-Pesa settings.' using errcode = '42501';
  end if;
  if p_on and not exists (select 1 from public.payment_transactions where source = 'stk' and is_test and status = 'paid') then
    raise exception 'Run a successful KES 1 or KES 10 test payment first.';
  end if;
  update public.store_settings set mpesa_live = p_on, updated_at = now(), updated_by = v_uid where id;
  insert into public.activity_log (actor_id, action, entity_type, details)
  values (v_uid, case when p_on then 'payments.mpesa_live_on' else 'payments.mpesa_live_off' end, 'store_settings', '{}');
end;
$$;

-- A sign-in name is changed by whoever manages the team; an Admin's only by the Admin.
create or replace function public.guard_profile_username() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.username is distinct from old.username and auth.uid() is not null
     and not (public.is_role_admin() or (public.has_permission('settings.users') and old.role <> 'admin')) then
    raise exception 'You are not allowed to change a username.' using errcode = '42501';
  end if;
  return new;
end;
$$;
