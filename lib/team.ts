/**
 * The team's roles. They live in the `roles` table: the four built-in ones and any the Admin adds
 * (Team, Roles). What a role may do is its ticks in `role_permissions`. One place for the Team module.
 */
export type Role = { id: string; name: string; builtin: string | null };

/** What each built-in role is for, shown under its name. */
export const ROLE_NOTES: Record<string, string> = {
  admin: "Everything, including users, roles and settings",
  manager: "Runs the shop day to day",
  associate_manager: "Orders, stock and the shop floor",
  cashier: "Sells in POS",
};

/** A role's name as shown to people: the name on its row in `roles`. */
export const roleLabel = (name: string | null | undefined) => name || "Team member";

export type TeamUser = {
  id: string; full_name: string | null; username: string | null; email: string | null; phone: string | null;
  role: string; role_id: string | null; role_name: string | null; active: boolean; last_sign_in_at: string | null;
};

export type Permission = { key: string; area: string; label: string; sort: number; admin_only: boolean; cashier_allowed: boolean; has_limit: boolean };
export type RolePermission = { role_id: string; permission: string; allowed: boolean; limit_percent: number | null };
