-- Team members sign in with a short username (admin, cashier, ...) or their email, on the one
-- sign-in form. Supabase signs in by email, so the server looks the email up from the username
-- first. Step 0 of the roles work: it lets the public one-click demo sign-in be removed.

alter table public.profiles add column username text
  constraint profiles_username_format check (username ~ '^[a-z][a-z0-9._-]{1,29}$');
create unique index profiles_username_key on public.profiles (username) where username is not null;

-- The two internal accounts that exist today (the demo admin and the demo cashier).
update public.profiles set username = 'admin' where id = 'a0000000-0000-4000-8000-000000000001';
update public.profiles set username = 'cashier' where id = 'a0000000-0000-4000-8000-000000000002';

-- A username is part of who may sign in as whom: only an admin sets or changes one.
create or replace function public.guard_profile_username()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if new.username is distinct from old.username and auth.uid() is not null and not public.is_role_admin() then
    raise exception 'Only an admin can change a username.' using errcode = '42501';
  end if;
  return new;
end;
$function$;
create trigger guard_profile_username before update of username on public.profiles
  for each row execute function public.guard_profile_username();

-- The email behind a username, for the sign-in form. Server only: never callable from a browser.
create or replace function public.login_email(p_username text)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select u.email::text from public.profiles p join auth.users u on u.id = p.id
  where p.username = lower(btrim(p_username))
$$;
revoke all on function public.login_email(text) from public, anon, authenticated;
grant execute on function public.login_email(text) to service_role;
