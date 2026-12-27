import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UserCog } from "lucide-react";
import { Pagination } from "@/components/admin/list-controls";
import { DESKTOP_TABLE, PhoneRow, PhoneRows, ViewTabs } from "@/components/admin/rows";
import { TeamTabs } from "@/components/admin/team-tabs";
import { Badge, Card, PageHeader } from "@/components/ui";
import { ACTIVITY_GROUPS, describeActivity, type ActivityRow } from "@/lib/activity";
import { getPermissions, requireStaff } from "@/lib/auth";
import { homeFor } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { pageParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity and Audit Logs" };

/**
 * The staff audit trail: who did what, and when, newest first. It only reads `activity_log`,
 * which the database functions write as each action happens; nothing here can change it.
 * Admins only. Cancellations of automatic test orders are left out.
 */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string; size?: string }> }) {
  const sp = await searchParams;
  await requireStaff("/admin/team/activity");
  const perms = await getPermissions();
  if (!perms["settings.audit"]) redirect(homeFor(perms) ?? "/account");
  const supabase = await createClient();
  const group = ACTIVITY_GROUPS.find((g) => g.key === sp.tab);
  const { page, size, from, to } = pageParams(sp);
  let query = supabase.from("activity_log")
    .select("id, action, entity_type, entity_id, created_at, details, actor:profiles!activity_log_actor_id_fkey(full_name)", { count: "exact" })
    .or("details->>test.is.null,details->>test.neq.true");
  if (group) query = query.or(group.prefixes.map((p) => `action.like.${p}.%`).join(","));
  const { data, count, error } = await query.order("created_at", { ascending: false }).range(from, to);
  const rows = (data ?? []) as unknown as ActivityRow[];
  const who = (r: ActivityRow) => r.actor?.full_name ?? "System";
  const tabs = [{ key: "", label: "All", href: "/admin/team/activity", count: null },
    ...ACTIVITY_GROUPS.map((g) => ({ key: g.key, label: g.label, href: `/admin/team/activity?tab=${g.key}`, count: null }))];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={UserCog} title={perms["settings.users"] ? "Team" : "Activity"} subtitle="Who did what, and when. Recorded automatically; it cannot be edited." />
      {perms["settings.users"] && <TeamTabs current="activity" />}
      <ViewTabs label="Activity views" current={group?.key ?? ""} tabs={tabs} />
      <Card>
        {error ? <p className="p-5 text-rose-fg">The activity could not be loaded. Try again.</p>
          : rows.length === 0 ? <p className="p-5 text-ink-muted">Nothing recorded here yet.</p> : (
          <>
            <div className="p-3"><PhoneRows>
              {rows.map((r) => { const a = describeActivity(r); return (
                <PhoneRow key={r.id} href={a.href ?? undefined} title={a.text} meta={<>{who(r)} · {formatDateTime(r.created_at)}{a.note ? <span className="block">{a.note}</span> : null}</>} />
              ); })}
            </PhoneRows></div>
            <div className={`${DESKTOP_TABLE} overflow-x-auto`}>
              <table className="w-full text-left text-[15px]">
                <thead className="text-sm text-ink-muted"><tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">Who</th><th className="px-3 py-2.5 font-medium">What</th><th className="px-5 py-2.5 font-medium">Detail</th></tr></thead>
                <tbody>
                  {rows.map((r) => { const a = describeActivity(r); return (
                    <tr key={r.id} className="border-b border-line last:border-0">
                      <td className="whitespace-nowrap px-5 py-2.5 text-ink-muted">{formatDateTime(r.created_at)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">{who(r)}</td>
                      <td className="px-3 py-2.5 font-semibold">{a.href ? <Link href={a.href} className="hover:text-brand-700 hover:underline">{a.text}</Link> : a.text}
                        {a.tone !== "neutral" && a.tone !== "mint" && <Badge tone={a.tone} className="ml-2">{a.tone === "rose" ? "Check" : "Change"}</Badge>}</td>
                      <td className="px-5 py-2.5 text-ink-muted">{a.note ?? ""}</td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
            <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={count ?? 0} noun="actions" /></div>
          </>
        )}
      </Card>
    </div>
  );
}
