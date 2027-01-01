import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Permission, Role, RolePermission } from "@/lib/team";
import { RoleEditor } from "./role-editor";

export const metadata: Metadata = { title: "Role" };

/**
 * Add Role and Edit Role: the role's name, then its ticks grouped by area, as in the system the
 * owner used before. Admins only; the database checks every change again.
 */
export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireStaff(`/admin/team/roles/${id}`);
  if (profile.role !== "admin") redirect("/admin");
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: perms }, { data: role }, { data: grants }, { count }] = await Promise.all([
    supabase.from("permissions").select("key, area, label, sort, admin_only, cashier_allowed, has_limit").order("sort"),
    isNew ? Promise.resolve({ data: null }) : supabase.from("roles").select("id, name, builtin").eq("id", id).maybeSingle(),
    isNew ? Promise.resolve({ data: [] }) : supabase.from("role_permissions").select("role_id, permission, allowed, limit_percent").eq("role_id", id),
    isNew ? Promise.resolve({ count: 0 }) : supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role_id", id),
  ]);
  if (!isNew && !role) notFound();

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={ShieldCheck} title={isNew ? "Add Role" : "Edit Role"} back={<BackLink fallback="/admin/team/roles" label="Roles" />}
        subtitle={isNew ? "Name the role and save it. Then tick what it may do." : "A tick is saved as soon as you make it, and recorded."} />
      <RoleEditor key={id} role={(role as Role | null) ?? null} people={count ?? 0} permissions={(perms ?? []) as Permission[]} grants={(grants ?? []) as RolePermission[]} />
    </div>
  );
}
