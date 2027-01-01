-- Roles the Admin creates herself (Nicholas, 2027-01-01, from the owner's video of the system
-- she used before: she adds a role such as "Supplies Manager" and ticks what it may do).
-- A person on such a role has `profiles.role = 'custom'`; which role is `profiles.role_id`.
-- The value is added on its own, because a new enum value cannot be used in the transaction
-- that adds it; the next migration uses it.
alter type public.app_role add value if not exists 'custom';
