import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, UserCog } from "lucide-react";
import { TeamTabs } from "@/components/admin/team-tabs";
import { Card, PageHeader, cx } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TEAM_ROLES, type Permission, type RolePermission, type TeamUser } from "@/lib/team";
import { RolePermissions } from "./role-permissions";

export const metadata: Metadata = { title: "Roles and Permissions" };

/**
 * Team, Roles and Permissions: what each of the four roles may do. Admins only. The ticks are
 * kept in `role_permissions` and changed only through `set_role_permission()`. On a desktop the
 * chosen role opens beside the list; on a phone `?role=` shows that role alone.
 */
export default async function RolesPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const sp = await searchParams;
  const profile = await requireStaff("/admin/team/roles");
  if (profile.role !== "admin") redirect("/admin");
  const supabase = await createClient();
  const [{ data: perms, error }, { data: grants }, { data: people }] = await Promise.all([
    supabase.from("permissions").select("key, area, label, sort, admin_only, cashier_allowed, has_limit").order("sort"),
    supabase.from("role_permissions").select("role, permission, allowed, limit_percent"),
    supabase.rpc("admin_list_users"),
  ]);
  const permissions = (perms ?? []) as Permission[];
  const rolePermissions = (grants ?? []) as RolePermission[];
  const users = (people ?? []) as TeamUser[];
  const picked = TEAM_ROLES.find((r) => r.key === sp.role);
  const role = picked ?? TEAM_ROLES[1];
  const allowedCount = (key: string) => (key === "admin" ? permissions.length : rolePermissions.filter((g) => g.role === key && g.allowed).length);
  const peopleCount = (key: string) => users.filter((u) => u.role === key).length;

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={UserCog} title="Team" subtitle="What each role may do. A change is saved as soon as you tick it, and recorded." />
      <TeamTabs current="roles" />
      <p className="rounded-xl bg-amber-bg px-4 py-3 text-sm text-amber-fg">
        Your choices are saved now. They start deciding what each person can do when the four roles are switched on, which is the next step.
      </p>
      {error && <Card className="p-5 text-rose-fg">The roles could not be loaded. Try again.</Card>}
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Roles" className={cx("min-w-0", picked && "max-lg:hidden")}>
          <Card className="divide-y divide-line overflow-hidden">
            {TEAM_ROLES.map((r) => {
              const on = r.key === role.key;
              return (
                <Link key={r.key} href={`/admin/team/roles?role=${r.key}`} scroll={false} aria-current={on ? "true" : undefined}
                  className={cx("flex items-center gap-3 px-4 py-3 transition hover:bg-surface", on && "lg:bg-brand-50")}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.label}</span>
                    <span className="block text-sm text-ink-muted">{r.note}</span>
                    <span className="block text-sm text-ink-muted">{allowedCount(r.key)} of {permissions.length} allowed · {peopleCount(r.key)} {peopleCount(r.key) === 1 ? "person" : "people"}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                </Link>
              );
            })}
          </Card>
        </nav>
        <div className={cx("min-w-0", !picked && "max-lg:hidden")}>
          <Link href="/admin/team/roles" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 lg:hidden"><ChevronLeft className="size-4" aria-hidden /> Roles</Link>
          <RolePermissions key={role.key} role={role.key} label={role.label} permissions={permissions} grants={rolePermissions.filter((g) => g.role === role.key)} />
        </div>
      </div>
    </div>
  );
}
