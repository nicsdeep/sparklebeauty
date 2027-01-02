import Link from "next/link";
import type { Metadata } from "next";
import { Pagination } from "@/components/admin/list-controls";
import { LiveSearch } from "@/components/live-search";
import { PauseCircle } from "lucide-react";
import { Badge, Card, PageHeader, cx } from "@/components/ui";
import { DESKTOP_TABLE, PhoneRow, PhoneRows, ViewTabs } from "@/components/admin/rows";
import { PreviewButton, PreviewRow, PreviewSpace } from "@/components/admin/preview";
import { SuspensionSlipButton } from "../suspension-slip";
import { SuspensionPreview } from "./suspension-preview";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { formatDateTimeFull, kes } from "@/lib/format";
import { pageParams } from "@/lib/pagination";
import { Countdown, SuspensionActions } from "../suspension-actions";
import { SUSPENSION_STATUS, suspensionTotal, type SuspensionRow } from "../suspension-data";

export const metadata: Metadata = { title: "Suspended Sales" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || "";

/** Suspended sales held in the database: active ones (soonest to expire first), or the history. */
export default async function SuspendedSalesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { page, size, from, to } = pageParams(sp);
  const tab = one(sp.tab) === "history" ? "history" : "active";
  const q = one(sp.q);
  const supabase = await createClient();
  await supabase.rpc("expire_pos_suspensions"); // in case the every-minute job hasn't run yet

  let query = supabase.from("pos_suspensions")
    .select("id, reference, customer_name, customer_phone, discount_pct, status, expires_at, created_at, closed_at, pos_suspension_items(variant_id, quantity, unit_price)", { count: "exact" });
  query = tab === "active" ? query.eq("status", "active") : query.neq("status", "active");
  if (q) {
    const like = `%${q.replace(/[%,()]/g, " ")}%`;
    query = query.or(`reference.ilike.${like},customer_name.ilike.${like},customer_phone.ilike.${like}`);
  }
  query = tab === "active" ? query.order("expires_at") : query.order("closed_at", { ascending: false });
  const [{ data, count }, { count: activeCount }, { data: rateRows }] = await Promise.all([
    query.range(from, to),
    supabase.from("pos_suspensions").select("id", { count: "exact", head: true }).eq("status", "active"),
    fetchAll((from, to) => supabase.rpc("variant_tax_rates").order("variant_id").range(from, to)),
  ]);
  const rows = (data ?? []) as unknown as SuspensionRow[];
  const rates = new Map(((rateRows ?? []) as { variant_id: string; tax_rate: number }[]).map((r) => [r.variant_id, Number(r.tax_rate)]));
  const emptyText = q ? "No suspended sales match." : tab === "active" ? "No suspended sales. Use Suspend (F6) on the POS to put a sale aside." : "No past suspended sales yet.";
  const tabLink = (t: string) => `/admin/pos/suspended${t === "history" ? "?tab=history" : ""}`;

  return (
    <PreviewSpace param="suspension"><div className="space-y-4 lg:space-y-5">
      <PageHeader icon={PauseCircle} title="Suspended Sales" subtitle="Sales put aside with their stock held. Unpaid ones are released automatically when their time runs out." />
      <LiveSearch placeholder="Search reference, customer or phone…" className="w-full lg:max-w-md" />
      <ViewTabs label="Suspended sales" current={tab} tabs={[
        { key: "active", label: "Active", count: activeCount ?? 0, href: tabLink("active") },
        { key: "history", label: "History", href: tabLink("history") },
      ]} />

      <PhoneRows empty={!rows.length && <Card><p className="px-4 py-12 text-center text-ink-muted">{emptyText}</p></Card>}>
        {rows.map((s) => {
          const units = s.pos_suspension_items.reduce((n, i) => n + i.quantity, 0);
          const meta = SUSPENSION_STATUS[s.status];
          return (
            <div key={s.id}>
            <PhoneRow href={`/admin/pos/suspended/${s.reference}`} title={s.reference}
              meta={<>{s.customer_name ?? "Walk-in customer"}{s.customer_phone ? ` · ${s.customer_phone}` : ""}</>}
              right={<><span className="block font-semibold tabular-nums">{kes(suspensionTotal(s, rates))}</span><span className="block text-xs text-ink-muted">{units} item{units === 1 ? "" : "s"}</span></>}>
              <Badge tone={meta.tone}>{meta.label}</Badge>
              {tab === "active" ? <Countdown expiresAt={s.expires_at} /> : <span className="text-xs text-ink-muted">{s.closed_at ? `Ended ${formatDateTimeFull(s.closed_at)}` : ""}</span>}
            </PhoneRow>
            {/* Seen before it is resumed: the slip opens over the list (AGENTS §10 rule 24). */}
            <p className="px-3 pt-1 text-right"><SuspensionSlipButton reference={s.reference} className="h-9 text-sm font-semibold text-brand-700" /></p>
            </div>
          );
        })}
      </PhoneRows>

      <Card className="overflow-hidden">
        <div className={cx("overflow-x-auto", DESKTOP_TABLE)}>
          <table className="w-full text-left text-[15px]">
            <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted"><tr>
              {["Suspension", "Customer", "Items", "Total", "Suspended", tab === "active" ? "Expires" : "Ended", "Status", ""].map((h, i) => (
                <th key={i} className={cx("px-4 py-3 font-medium", h === "Total" && "text-right", (h === "Items" || h === "Suspended") && "group-data-[preview]:hidden")}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {rows.map((s) => {
                const units = s.pos_suspension_items.reduce((n, i) => n + i.quantity, 0);
                const href = `/admin/pos/suspended/${s.reference}`;
                const meta = SUSPENSION_STATUS[s.status];
                return (
                  <PreviewRow key={s.id} param="suspension" id={s.reference} className="border-t border-line align-top hover:bg-surface/60">
                    <td className="px-4 py-3"><Link href={href} className="font-semibold text-brand-700">{s.reference}</Link></td>
                    <td className="px-4 py-3"><span className="block">{s.customer_name ?? "Walk-in customer"}</span>
                      {s.customer_phone && <span className="text-sm text-ink-muted">{s.customer_phone}</span>}</td>
                    <td className="px-4 py-3 text-sm group-data-[preview]:hidden">{units} item{units === 1 ? "" : "s"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">{kes(suspensionTotal(s, rates))}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm group-data-[preview]:hidden">{formatDateTimeFull(s.created_at)}</td>
                    {/* Beside the preview drawer the date may wrap, so a large total never pushes the table sideways. */}
                    <td className="whitespace-nowrap px-4 py-3 text-sm group-data-[preview]:whitespace-normal">
                      {tab === "active" ? <><span className="block">{formatDateTimeFull(s.expires_at)}</span><Countdown expiresAt={s.expires_at} /></> : s.closed_at ? formatDateTimeFull(s.closed_at) : "-"}
                    </td>
                    <td className="px-4 py-3"><Badge tone={meta.tone}>{meta.label}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {s.status === "active" && <span className="group-data-[preview]:hidden"><SuspensionActions id={s.id} reference={s.reference} expiresAt={s.expires_at} compact /></span>}
                        <span className="group-data-[preview]:hidden"><SuspensionSlipButton reference={s.reference} className="text-sm font-semibold text-brand-700" /></span>
                        <PreviewButton param="suspension" id={s.reference} label={`Preview ${s.reference}`} />
                      </div>
                    </td>
                  </PreviewRow>
                );
              })}
              {!rows.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-ink-muted">{emptyText}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={count ?? 0} noun="suspended sales" /></div>
      </Card>
      <SuspensionPreview version={Date.now()} />
    </div></PreviewSpace>
  );
}
