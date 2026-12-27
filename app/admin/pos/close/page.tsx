import type { Metadata } from "next";
import { Banknote, CreditCard, Receipt, Smartphone, Wallet } from "lucide-react";
import { BackLink } from "@/components/admin/back-link";
import { Stat, StatGrid } from "@/components/admin/charts";
import { DESKTOP_TABLE, PhoneRow, PhoneRows } from "@/components/admin/rows";
import { Badge, Card, CardHeader, CollapsibleCard, PageHeader } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth";
import { formatDateTime, kes } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CloseForm } from "./close-form";

export const metadata: Metadata = { title: "End of Day" };

type Summary = { from_at: string; sales_count: number; cash_refunds: number; totals: { cash: number; mpesa: number; card: number; bank_transfer: number; other: number } };
type Close = { id: string; to_at: string; sales_count: number; expected_cash: number; counted_cash: number; difference: number; note: string | null; cashier: { full_name: string | null } | null };

const tone = (d: number) => (d === 0 ? "mint" : "rose");
const label = (d: number) => (d === 0 ? "Matched" : `${d < 0 ? "Short" : "Over"} ${kes(Math.abs(d))}`);

/**
 * End-of-day till close: the signed-in cashier's sales since their last close, the cash that should
 * be in the drawer, and the count. An admin sees every cashier's past closes; a cashier their own.
 */
export default async function CloseTillPage() {
  const profile = await requireStaff();
  const supabase = await createClient();
  const [{ data: summary }, { data: past }] = await Promise.all([
    supabase.rpc("till_summary").single<Summary>(),
    supabase.from("till_closes").select("id, to_at, sales_count, expected_cash, counted_cash, difference, note, cashier:profiles!till_closes_cashier_id_fkey(full_name)")
      .order("to_at", { ascending: false }).limit(30),
  ]);
  const closes = (past ?? []) as unknown as Close[];
  const t = summary?.totals ?? { cash: 0, mpesa: 0, card: 0, bank_transfer: 0, other: 0 };
  const cashRefunds = Number(summary?.cash_refunds ?? 0);

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={Wallet} title="End of Day" back={<BackLink fallback="/admin/pos/sales" label="Recent Sales" />}
        subtitle={summary ? <>Your sales since {formatDateTime(summary.from_at)}{profile.full_name ? `, ${profile.full_name}` : ""}.</> : "Your sales could not be read. Try again."} />

      <StatGrid>
        <Stat label="Sales" value={String(summary?.sales_count ?? 0)} icon={Receipt} />
        <Stat label="Cash" value={kes(t.cash)} note={cashRefunds > 0 ? `${kes(cashRefunds)} refunded in cash` : undefined} icon={Banknote} iconTone="bg-mint-bg text-mint-fg" />
        <Stat label="M-Pesa" value={kes(t.mpesa)} icon={Smartphone} iconTone="bg-teal-bg text-teal-fg" />
        <Stat label="Card and other" value={kes(Number(t.card) + Number(t.bank_transfer) + Number(t.other))} icon={CreditCard} iconTone="bg-amber-bg text-amber-fg" />
      </StatGrid>

      <Card>
        <CardHeader title="Count the cash" subtitle="Only cash is counted. M-Pesa and card money is not in the drawer." />
        <CloseForm cashSales={Number(t.cash)} cashRefunds={cashRefunds} />
      </Card>

      <CollapsibleCard title="Past closes" subtitle={(await can("pos.view_all")) ? "Every cashier, newest first" : "Yours, newest first"} badge={<Badge>{closes.length}</Badge>}>
        {closes.length === 0 ? <p className="p-5 text-ink-muted">No end-of-day cash count has been saved yet.</p> : (
          <>
            <div className="p-3"><PhoneRows>
              {closes.map((c) => (
                <PhoneRow key={c.id} title={c.cashier?.full_name ?? "Staff"} meta={<>{formatDateTime(c.to_at)} · {c.sales_count} sales{c.note ? ` · ${c.note}` : ""}</>}
                  right={<><span className="block font-semibold tabular-nums">{kes(c.counted_cash)}</span><Badge tone={tone(Number(c.difference))}>{label(Number(c.difference))}</Badge></>} />
              ))}
            </PhoneRows></div>
            <div className={`${DESKTOP_TABLE} overflow-x-auto`}>
              <table className="w-full text-left text-[15px]">
                <thead className="text-sm text-ink-muted"><tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Closed</th><th className="px-3 py-2.5 font-medium">Cashier</th><th className="px-3 py-2.5 text-right font-medium">Sales</th>
                  <th className="px-3 py-2.5 text-right font-medium">Expected</th><th className="px-3 py-2.5 text-right font-medium">Counted</th><th className="px-3 py-2.5 font-medium">Result</th><th className="px-5 py-2.5 font-medium">Note</th></tr></thead>
                <tbody>
                  {closes.map((c) => (
                    <tr key={c.id} className="border-b border-line last:border-0">
                      <td className="px-5 py-2.5">{formatDateTime(c.to_at)}</td><td className="px-3 py-2.5">{c.cashier?.full_name ?? "Staff"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{c.sales_count}</td><td className="px-3 py-2.5 text-right tabular-nums">{kes(c.expected_cash)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{kes(c.counted_cash)}</td>
                      <td className="px-3 py-2.5"><Badge tone={tone(Number(c.difference))}>{label(Number(c.difference))}</Badge></td><td className="px-5 py-2.5 text-ink-muted">{c.note ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CollapsibleCard>
    </div>
  );
}
