import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, ShieldCheck } from "lucide-react";
import { DESKTOP_TABLE, PhoneRow, PhoneRows } from "@/components/admin/rows";
import { TeamTabs } from "@/components/admin/team-tabs";
import { Badge, Card, PageHeader, buttonClass, cx } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLE_NOTES, type Permission, type Role, type RolePermission, type TeamUser } from "@/lib/team";
import { DeleteRole } from "./delete-role";

export const metadata: Metadata = { title: "Roles" };

/**
 * Team, Roles: the built-in roles and the ones the Admin added, each with Edit (its name and
 * ticks) and, for a role the Admin added, Delete. Admins only. The roles are the `roles` table;
 * they change only through `role_save()`, `role_delete()` and `set_role_permission()`.
 */
export default async function RolesPage() {
  const profile = await requireStaff("/admin/team/roles");
  if (profile.role !== "admin") redirect("/admin");
  const supabase = await createClient();
  const [{ data: roleRows, error }, { data: perms }, { data: grants }, { data: people }] = await Promise.all([
    supabase.from("roles").select("id, name, builtin").order("created_at").order("name"),
    supabase.from("permissions").select("key"),
    supabase.from("role_permissions").select("role_id, permission, allowed"),
    supabase.rpc("admin_list_users"),
  ]);
  const roles = (roleRows ?? []) as Role[];
  const total = ((perms ?? []) as Pick<Permission, "key">[]).length;
  const ticks = (grants ?? []) as Pick<RolePermission, "role_id" | "allowed">[];
  const users = (people ?? []) as TeamUser[];
  const allowed = (r: Role) => (r.builtin === "admin" ? total : ticks.filter((g) => g.role_id === r.id && g.allowed).length);
  const count = (r: Role) => users.filter((u) => u.role_id === r.id).length;
  const peopleText = (r: Role) => `${count(r)} ${count(r) === 1 ? "person" : "people"}`;
  const note = (r: Role) => (r.builtin ? ROLE_NOTES[r.builtin] : "Added by you");
  const edit = (r: Role) => `/admin/team/roles/${r.id}`;

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={ShieldCheck} title="Roles" subtitle="Manage roles: add a role, then tick what it may do."
        action={<Link href="/admin/team/roles/new" className={buttonClass()}><Plus className="size-4" aria-hidden /> Add</Link>} />
      <TeamTabs current="roles" />
      {error && <Card className="p-5 text-rose-fg">The roles could not be loaded. Try again.</Card>}
      <PhoneRows>
        {roles.map((r) => (
          <PhoneRow key={r.id} href={edit(r)} title={r.name} meta={<>{note(r)} · {allowed(r)} of {total} allowed</>}>
            <Badge tone={r.builtin === "admin" ? "brand" : "info"}>{peopleText(r)}</Badge>
          </PhoneRow>
        ))}
      </PhoneRows>
      <Card className={cx(DESKTOP_TABLE, "overflow-hidden")}>
        <h2 className="border-b border-line px-5 py-3 font-bold">All roles</h2>
        <table className="w-full text-left text-[15px]">
          <thead className="text-sm text-ink-muted"><tr className="border-b border-line">
            <th className="px-5 py-2.5 font-medium">Roles</th><th className="px-3 py-2.5 font-medium">Allowed</th><th className="px-3 py-2.5 font-medium">People</th><th className="px-5 py-2.5 text-right font-medium">Action</th></tr></thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-5 py-2.5"><span className="font-semibold">{r.name}</span><span className="block text-sm text-ink-muted">{note(r)}</span></td>
                <td className="px-3 py-2.5 text-ink-muted">{allowed(r)} of {total}</td>
                <td className="px-3 py-2.5 text-ink-muted">{peopleText(r)}</td>
                <td className="px-5 py-2.5">
                  <div className="flex items-center justify-end gap-2">
                    {r.builtin === "admin" ? <span className="text-sm text-ink-muted">Can always do everything</span> : (
                      <>
                        <Link href={edit(r)} className={buttonClass({ variant: "secondary", size: "sm" })}>Edit<span className="sr-only"> {r.name}</span></Link>
                        {r.builtin ? <span className="w-[4.5rem] text-center text-sm text-ink-muted">Built in</span> : <DeleteRole id={r.id} name={r.name} />}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-line px-5 py-2.5 text-sm text-ink-muted">Showing 1 to {roles.length} of {roles.length} entries</p>
      </Card>
    </div>
  );
}
