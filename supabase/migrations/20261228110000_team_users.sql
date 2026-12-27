-- The Team module (Users). The Admin sets a username when adding or editing a team member, the
-- list shows it, a change is recorded with the values before and after, the last active Admin
-- can never be removed, and editing a deactivated person no longer reactivates them.

drop function public.admin_list_users();
create function public.admin_list_users()
returns table (id uuid, full_name text, username text, email text, phone text, role public.app_role, active boolean, last_sign_in_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can manage users.' using errcode = '42501';
  end if;
  return query
  select p.id, p.full_name, p.username, coalesce(p.email, u.email::text), p.phone, p.role,
         (u.banned_until is null or u.banned_until < now()), u.last_sign_in_at, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role <> 'customer'
  order by (p.role = 'admin') desc, p.full_name;
end;
$function$;

-- True while at least one Admin can still sign in.
create or replace function public.active_admin_exists()
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                 where p.role = 'admin' and (u.banned_until is null or u.banned_until < now()))
$$;
revoke all on function public.active_admin_exists() from public, anon, authenticated;

drop function public.admin_save_staff_user(text, text, text, public.app_role, text);
create function public.admin_save_staff_user(p_email text, p_full_name text, p_phone text, p_role public.app_role, p_password text default null, p_username text default null)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_email text := lower(trim(p_email));
  v_username text := nullif(lower(trim(coalesce(p_username, ''))), '');
  v_id uuid;
  v_old public.profiles;
  v_new boolean := false;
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
  if p_role not in ('staff', 'admin') then
    raise exception 'Team members must be staff or admin.';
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

  if v_id = auth.uid() and p_role <> 'admin' then
    raise exception 'You can''t remove your own admin access.';
  end if;
  select * into v_old from public.profiles where id = v_id;
  update public.profiles
  set role = p_role, full_name = trim(p_full_name), phone = nullif(trim(p_phone), ''), email = v_email, username = v_username, updated_at = now()
  where id = v_id;
  if not public.active_admin_exists() then
    raise exception 'There must always be at least one active Admin.';
  end if;

  insert into public.activity_log (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when v_new then 'user.created' else 'user.saved' end, 'profile', v_id, jsonb_build_object(
    'name', trim(p_full_name), 'role', p_role, 'password_changed', (not v_new and coalesce(p_password, '') <> ''),
    'before', case when v_new then null else jsonb_build_object('name', v_old.full_name, 'role', v_old.role, 'username', v_old.username, 'phone', v_old.phone) end,
    'after', jsonb_build_object('name', trim(p_full_name), 'role', p_role, 'username', v_username, 'phone', nullif(trim(p_phone), ''))));
  return v_id;
end;
$function$;
revoke all on function public.admin_save_staff_user(text, text, text, public.app_role, text, text) from public, anon;
grant execute on function public.admin_save_staff_user(text, text, text, public.app_role, text, text) to authenticated;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_name text;
  v_was boolean;
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can manage users.' using errcode = '42501';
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
$function$;

-- Words the shop's team uses: "POS" and "end-of-day cash count", not "till".
update public.permissions set label = 'Sell in POS and print receipts' where key = 'pos.sell';
update public.permissions set label = 'Do own end-of-day cash count' where key = 'pos.close_till';
update public.permissions set label = 'See other cashiers'' sales and cash counts' where key = 'pos.view_all';
