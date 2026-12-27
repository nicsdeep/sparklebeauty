-- Roles step 1b: one permission framework (the owner's brief, 2026-12-27).
--   permissions       the catalogue: every thing a role can be allowed to do, grouped by area
--   role_permissions  what Manager, Associate Manager and Cashier may do (the Admin sets it)
--   has_permission()  the one check; anything not granted is refused
-- The Admin can always do everything and is not stored. Nothing calls has_permission() yet:
-- the policies and functions are switched over, one area at a time, in later migrations.

create table public.permissions (
  key text primary key check (key ~ '^[a-z]+\.[a-z_]+$'),
  area text not null,
  label text not null,
  sort integer not null,
  -- Only the Admin, never grantable: users and roles, shop set-up, M-Pesa settings.
  admin_only boolean not null default false,
  -- Whether the Cashier role can ever be given it (the owner's cashier restrictions).
  cashier_allowed boolean not null default false,
  -- The permission carries a limit the Admin types (discounts: a maximum percentage).
  has_limit boolean not null default false
);

create table public.role_permissions (
  role public.app_role not null check (role::text in ('manager', 'associate_manager', 'cashier')),
  permission text not null references public.permissions(key) on delete cascade,
  allowed boolean not null default false,
  limit_percent numeric(5,2) check (limit_percent is null or (limit_percent > 0 and limit_percent <= 100)),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  primary key (role, permission)
);

alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
-- Read: internal users (their menus and buttons depend on it). Written only by the function below.
create policy "permissions read (team)" on public.permissions for select to authenticated using ((select public.is_admin()));
create policy "role permissions read (team)" on public.role_permissions for select to authenticated using ((select public.is_admin()));

insert into public.permissions (key, area, label, sort, admin_only, cashier_allowed, has_limit) values
  ('pos.sell',            'POS',        'Sell at the till and print receipts',            10, false, true,  false),
  ('pos.suspend',         'POS',        'Hold a sale and continue it later',              11, false, true,  false),
  ('pos.discount',        'POS',        'Give a discount, up to a limit',                 12, false, true,  true),
  ('pos.close_till',      'POS',        'Close own till',                                 13, false, true,  false),
  ('pos.view_all',        'POS',        'See other cashiers'' sales and till closes',     14, false, false, false),
  ('orders.view',         'Orders',     'See online orders',                              20, false, false, false),
  ('orders.fulfil',       'Orders',     'Prepare, pack, dispatch and record delivery',    21, false, false, false),
  ('orders.cancel',       'Orders',     'Cancel an order',                                22, false, false, false),
  ('orders.returns',      'Orders',     'Approve or decline returns',                     23, false, false, false),
  ('orders.refund',       'Orders',     'Record refunds',                                 24, false, false, false),
  ('products.view',       'Products',   'See the product list',                           30, false, false, false),
  ('products.edit',       'Products',   'Add, edit and delete products',                  31, false, false, false),
  ('products.price',      'Products',   'Change prices',                                  32, false, false, false),
  ('inventory.view',      'Inventory',  'See stock levels',                               40, false, false, false),
  ('inventory.adjust',    'Inventory',  'Receive and adjust stock',                       41, false, false, false),
  ('customers.lookup',    'Customers',  'Find or add a customer during a sale',           50, false, true,  false),
  ('customers.view',      'Customers',  'See all customers and their history',            51, false, false, false),
  ('customers.manage',    'Customers',  'Edit customers, notes and their sign-in',        52, false, false, false),
  ('wholesale.view',      'Wholesale',  'See wholesale accounts',                         60, false, false, false),
  ('wholesale.manage',    'Wholesale',  'Manage wholesale accounts and special prices',   61, false, false, false),
  ('promotions.view',     'Promotions', 'See promotions',                                 70, false, false, false),
  ('promotions.manage',   'Promotions', 'Create and change promotions',                   71, false, false, false),
  ('payments.view',       'Payments',   'See payments',                                   80, false, false, false),
  ('payments.match',      'Payments',   'Match M-Pesa payments to orders',                81, false, false, false),
  ('reports.view',        'Reports',    'Dashboard figures, reports, suggestions and exports', 90, false, false, false),
  ('invoices.view',       'Invoices',   'See and download invoices',                      100, false, false, false),
  ('settings.content',    'Settings',   'Announcements and the home page banner',         110, false, false, false),
  ('settings.audit',      'Settings',   'See activity and audit logs',                    111, false, false, false),
  ('settings.shop',       'Settings',   'Shop details, delivery and tax',                 112, true,  false, false),
  ('settings.users',      'Settings',   'Users, roles and permissions',                   113, true,  false, false),
  ('settings.mpesa',      'Settings',   'M-Pesa settings',                                114, true,  false, false);

-- Proposed defaults, for the owner to change in the Roles screen (Nicholas, 2026-12-27).
-- Discounts are off for every role until the Admin ticks the box and types a limit: no
-- percentage is assumed. For the Cashier, holding a sale is off until the owner decides.
insert into public.role_permissions (role, permission, allowed)
select r.role::public.app_role, p.key,
  case r.role
    when 'manager' then p.key <> 'pos.discount'
    when 'associate_manager' then p.key not in ('pos.discount', 'orders.cancel', 'orders.refund', 'products.price', 'wholesale.manage',
                                               'promotions.manage', 'reports.view', 'settings.content', 'settings.audit')
    else p.key in ('pos.sell', 'pos.close_till', 'customers.lookup')
  end
from public.permissions p cross join (values ('manager'), ('associate_manager'), ('cashier')) r(role)
where not p.admin_only;

-- The one check. Admin: everything. The three configurable roles: only what is ticked.
-- Customers, signed-out visitors and unknown keys: nothing.
create or replace function public.has_permission(p_key text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select case
    when pr.role = 'admin' then exists (select 1 from public.permissions where key = p_key)
    else coalesce((select rp.allowed from public.role_permissions rp where rp.role = pr.role and rp.permission = p_key), false)
  end
  from (select (select role from public.profiles where id = auth.uid()) as role) pr
$$;

-- The limit that goes with a permission (the maximum discount percentage). Admin: no limit (100).
create or replace function public.permission_limit(p_key text)
returns numeric
language sql stable security definer set search_path to 'public'
as $$
  select case
    when pr.role = 'admin' then 100
    else (select rp.limit_percent from public.role_permissions rp where rp.role = pr.role and rp.permission = p_key and rp.allowed)
  end
  from (select (select role from public.profiles where id = auth.uid()) as role) pr
$$;

-- Everything the signed-in person may do, for the app's menus and buttons: {"pos.sell": true, ...}.
create or replace function public.my_permissions()
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(p.key, true) filter (where public.has_permission(p.key)), '{}'::jsonb) from public.permissions p
$$;

-- The Admin ticks or unticks a permission for a role. Recorded with the values before and after.
create or replace function public.set_role_permission(p_role public.app_role, p_permission text, p_allowed boolean, p_limit numeric default null)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_perm public.permissions;
  v_old public.role_permissions;
  v_limit numeric(5,2);
begin
  if not public.is_role_admin() then
    raise exception 'Only an admin can change what a role may do.' using errcode = '42501';
  end if;
  if p_role::text not in ('manager', 'associate_manager', 'cashier') then
    raise exception 'Only the Manager, Associate Manager and Cashier roles can be changed. The Admin can always do everything.';
  end if;
  select * into v_perm from public.permissions where key = p_permission;
  if not found then
    raise exception 'That permission does not exist.';
  end if;
  if v_perm.admin_only and p_allowed then
    raise exception '% is for the Admin only.', v_perm.label;
  end if;
  if p_role = 'cashier' and p_allowed and not v_perm.cashier_allowed then
    raise exception 'A cashier cannot be given: %.', v_perm.label;
  end if;
  v_limit := case when v_perm.has_limit and p_allowed then p_limit end;
  if v_perm.has_limit and p_allowed and (v_limit is null or v_limit <= 0 or v_limit > 100) then
    raise exception 'Enter the limit as a percentage between 1 and 100.';
  end if;
  select * into v_old from public.role_permissions where role = p_role and permission = p_permission;
  insert into public.role_permissions (role, permission, allowed, limit_percent, updated_by, updated_at)
  values (p_role, p_permission, p_allowed, v_limit, auth.uid(), now())
  on conflict (role, permission) do update set allowed = excluded.allowed, limit_percent = excluded.limit_percent, updated_by = excluded.updated_by, updated_at = now();
  if v_old.allowed is distinct from p_allowed or v_old.limit_percent is distinct from v_limit then
    insert into public.activity_log (actor_id, action, entity_type, details)
    values (auth.uid(), 'role.permission_changed', 'role', jsonb_build_object('role', p_role, 'permission', p_permission, 'label', v_perm.label,
      'before', jsonb_build_object('allowed', coalesce(v_old.allowed, false), 'limit', v_old.limit_percent),
      'after', jsonb_build_object('allowed', p_allowed, 'limit', v_limit)));
  end if;
end;
$function$;

revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.permission_limit(text) from public, anon;
revoke all on function public.my_permissions() from public, anon;
revoke all on function public.set_role_permission(public.app_role, text, boolean, numeric) from public, anon;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.permission_limit(text) to authenticated;
grant execute on function public.my_permissions() to authenticated;
grant execute on function public.set_role_permission(public.app_role, text, boolean, numeric) to authenticated;
