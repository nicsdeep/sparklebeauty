/** The internal roles, in rank order, and how each is described. One place for the Team module. */
export type TeamRole = "admin" | "manager" | "associate_manager" | "cashier";

export const TEAM_ROLES: { key: TeamRole; label: string; note: string }[] = [
  { key: "admin", label: "Admin", note: "Everything, including users, roles and settings" },
  { key: "manager", label: "Manager", note: "Runs the shop day to day" },
  { key: "associate_manager", label: "Associate Manager", note: "Orders, stock and the shop floor" },
  { key: "cashier", label: "Cashier", note: "Sells at the till" },
];

/** A role's name as shown to people. `staff` is the role every team member has until the four roles are switched on. */
export const roleLabel = (role: string) => TEAM_ROLES.find((r) => r.key === role)?.label ?? (role === "staff" ? "Staff" : role);

export type TeamUser = {
  id: string; full_name: string | null; username: string | null; email: string | null; phone: string | null;
  role: string; active: boolean; last_sign_in_at: string | null;
};

export type Permission = { key: string; area: string; label: string; sort: number; admin_only: boolean; cashier_allowed: boolean; has_limit: boolean };
export type RolePermission = { role: string; permission: string; allowed: boolean; limit_percent: number | null };
