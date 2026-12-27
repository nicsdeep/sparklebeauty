-- The owner's four internal roles are Admin, Manager, Associate Manager and Cashier. This adds the
-- three new names to the role list; nothing uses them yet (a new enum value cannot be used in the
-- transaction that adds it, so the permission tables come in the next migration). `staff` stays
-- in the list until its accounts are moved, because an enum value cannot be dropped.
alter type public.app_role add value if not exists 'manager';
alter type public.app_role add value if not exists 'associate_manager';
alter type public.app_role add value if not exists 'cashier';
