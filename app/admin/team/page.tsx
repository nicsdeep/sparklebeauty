import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, UserCog, UserPlus } from "lucide-react";
import { DESKTOP_TABLE, PhoneRow, PhoneRows } from "@/components/admin/rows";
import { TeamTabs } from "@/components/admin/team-tabs";
import { Badge, Card, PageHeader, buttonClass, cx } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { roleLabel, type Role, type TeamUser } from "@/lib/team";
import { UserForm } from "./user-form";

export const metadata: Metadata = { title: "Team" };

/**
 * Team, Users: everyone who can sign in to Admin. Admins only (`admin_list_users` refuses anyone else).
 * On a wide screen the chosen person opens beside the list; on a phone or tablet the same `?user=` shows that
 * person alone, with Back to the list.
 */
export default async function TeamUsersPage({ searchParams }: { searchParams: Promise<{ user?: string }> }) {
  const sp = await searchParams;
  const profile = await requireStaff("/admin/team");
  if (!(await can("settings.users"))) redirect("/admin");
  const supabase = await createClient();
  const [{ data, error }, { data: roleRows }] = await Promise.all([supabase.rpc("admin_list_users"), supabase.from("roles").select("id, name, builtin").order("created_at")]);
  const roles = (roleRows ?? []) as Role[];
  const users = (data ?? []) as TeamUser[];
  const chosen = sp.user === "new" ? null : users.find((u) => u.id === sp.user) ?? null;
  const open = sp.user === "new" || !!chosen;
  const initials = (u: TeamUser) => (u.full_name ?? u.email ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const status = (u: TeamUser) => (u.active ? <Badge tone="mint">Active</Badge> : <Badge tone="rose">Deactivated</Badge>);
  const last = (u: TeamUser) => (u.last_sign_in_at ? formatDateTime(u.last_sign_in_at) : "Never");

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={UserCog} title="Team" subtitle="Everyone who can sign in to Admin and POS. One account and one role each."
        action={<Link href="/admin/team?user=new" scroll={false} className={buttonClass()}><UserPlus className="size-4" aria-hidden /> Add User</Link>} />
      <TeamTabs current="users" />
      {error && <Card className="p-5 text-rose-fg">The team could not be loaded. Try again.</Card>}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start">
        <div className={cx("min-w-0", open && "max-xl:hidden")}>
          <PhoneRows>
            {users.map((u) => (
              <PhoneRow key={u.id} href={`/admin/team?user=${u.id}`} title={<>{u.full_name}{u.id === profile.id && <span className="font-normal text-ink-muted"> (you)</span>}</>}
                lead={<span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700" aria-hidden>{initials(u)}</span>}
                meta={<>Last sign-in: {last(u)}</>}>
                <Badge tone={u.role === "admin" ? "brand" : "info"}>{roleLabel(u.role_name)}</Badge>{status(u)}
              </PhoneRow>
            ))}
          </PhoneRows>
          <Card className={cx(DESKTOP_TABLE, "overflow-hidden")}>
            <table className="w-full text-left text-[15px]">
              <thead className="text-sm text-ink-muted"><tr className="border-b border-line">
                <th className="px-5 py-2.5 font-medium">Name</th><th className="px-3 py-2.5 font-medium">Role</th><th className="px-3 py-2.5 font-medium">Status</th><th className="px-5 py-2.5 font-medium">Last sign-in</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className={cx("border-b border-line last:border-0", chosen?.id === u.id && "bg-brand-50")}>
                    <td className="px-5 py-2.5">
                      <Link href={`/admin/team?user=${u.id}`} scroll={false} aria-current={chosen?.id === u.id ? "true" : undefined} className="font-semibold hover:text-brand-700 hover:underline">{u.full_name}</Link>
                      {u.id === profile.id && <span className="text-ink-muted"> (you)</span>}
                      <span className="block text-sm text-ink-muted">{u.username ?? u.email}</span>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={u.role === "admin" ? "brand" : "info"}>{roleLabel(u.role_name)}</Badge></td>
                    <td className="px-3 py-2.5">{status(u)}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-ink-muted">{last(u)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <div className={cx("min-w-0", !open && "max-xl:hidden")}>
          {open ? (
            <>
              <Link href="/admin/team" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 xl:hidden"><ChevronLeft className="size-4" aria-hidden /> Team</Link>
              <UserForm key={chosen?.id ?? "new"} user={chosen} roles={roles} isSelf={chosen?.id === profile.id} lastSignIn={chosen ? last(chosen) : null} />
            </>
          ) : (
            <Card className="p-5 text-ink-muted">Choose a person to see and change their details, or add a new user.</Card>
          )}
        </div>
      </div>
    </div>
  );
}
