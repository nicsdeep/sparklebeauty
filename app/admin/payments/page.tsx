import Link from "next/link";
import { CheckCircle2, CircleAlert, Wallet, XCircle } from "lucide-react";
import { LiveSearch } from "@/components/live-search";
import { Pagination } from "@/components/admin/list-controls";
import { Badge, Card, CollapsibleCard, EmptyState, PageHeader, cx } from "@/components/ui";
import { DESKTOP_TABLE, PhoneRow, PhoneRows, ViewTabs } from "@/components/admin/rows";
import { can, requireStaff } from "@/lib/auth";
import { formatDateTime, kes } from "@/lib/format";
import { callbackUrls, mpesaSetup, verifyStk } from "@/lib/mpesa";
import { pageParams } from "@/lib/pagination";
import { getStoreSettings } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { LiveSwitch, PaymentTest, Reconcile, RegisterC2b } from "./payment-tools";

export const metadata = { title: "Payments" };

const TABS = [
  { key: "", label: "All" },
  { key: "attention", label: "Needs matching" },
  { key: "tests", label: "Tests" },
];

const STATUS: Record<string, { label: string; tone: "mint" | "amber" | "rose" | "neutral" | "info" }> = {
  pending: { label: "Waiting", tone: "amber" },
  paid: { label: "Paid", tone: "mint" },
  matched: { label: "POS sale confirmed", tone: "mint" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  timeout: { label: "Timed out", tone: "neutral" },
  failed: { label: "Failed", tone: "rose" },
  unmatched: { label: "Needs matching", tone: "rose" },
  resolved: { label: "Resolved", tone: "info" },
};

type Tx = {
  id: string; source: "stk" | "c2b"; status: string; amount: number; phone: string | null; payer_name: string | null;
  account_reference: string | null; mpesa_receipt: string | null; result_desc: string | null; is_test: boolean;
  created_at: string; verified_at: string | null; resolution_note: string | null; order: { id: string; order_number: string } | null;
};

/** M-Pesa payments: every STK Push attempt and C2B payment Safaricom reported, and those staff must match. */
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string; size?: string }> }) {
  const sp = await searchParams;
  const profile = await requireStaff();
  const canMpesa = await can("settings.mpesa");
  const supabase = await createClient();
  const setup = mpesaSetup();
  // Prompts still waiting after a minute (callback lost, or Safaricom was still finishing): ask
  // Safaricom how they ended, so a paid order never stays unpaid.
  if (setup.ready) {
    const { data: stale } = await supabase.from("payment_transactions").select("checkout_request_id").eq("source", "stk").eq("status", "pending")
      .not("checkout_request_id", "is", null).lt("created_at", new Date(Date.now() - 60_000).toISOString()).limit(5);
    if (stale?.length) {
      const db = createServiceClient();
      await Promise.all(stale.map((t) => verifyStk(db, t.checkout_request_id!).catch(() => null)));
    }
  }
  const { page, size, from, to } = pageParams(sp);
  let query = supabase.from("payment_transactions")
    .select("id, source, status, amount, phone, payer_name, account_reference, mpesa_receipt, result_desc, is_test, created_at, verified_at, resolution_note, order:orders(id, order_number)", { count: "exact" })
    .order("created_at", { ascending: false }).order("id").range(from, to);
  if (sp.tab === "attention") query = query.eq("status", "unmatched");
  else if (sp.tab === "tests") query = query.eq("is_test", true);
  else query = query.eq("is_test", false);
  const q = sp.q?.trim().replace(/[%,()*]/g, "");
  if (q) query = query.or(`mpesa_receipt.ilike.%${q}%,account_reference.ilike.%${q}%,phone.ilike.%${q}%,payer_name.ilike.%${q}%`);
  const [{ data, count }, { count: unmatched }, store] = await Promise.all([
    query,
    supabase.from("payment_transactions").select("id", { count: "exact", head: true }).eq("status", "unmatched"),
    getStoreSettings(),
  ]);
  const rows = (data ?? []) as unknown as Tx[];
  const urls = callbackUrls(false);
  const href = (tab: string) => `/admin/payments${tab ? `?tab=${tab}` : ""}`;

  const statusBadge = (t: Tx) => <Badge tone={STATUS[t.status]?.tone ?? "neutral"}>{STATUS[t.status]?.label ?? t.status}</Badge>;
  const note = (t: Tx) => (t.resolution_note ?? t.result_desc) && <span className="mt-1 block text-sm text-ink-muted">{t.resolution_note ?? t.result_desc}</span>;

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={Wallet} title="Payments" subtitle="M-Pesa payments from Safaricom. An order is marked paid only when Safaricom confirms it."
        action={<Badge tone={store.mpesa_live ? "mint" : "amber"}>{store.mpesa_live ? "M-Pesa live" : "M-Pesa demo"}</Badge>} />
      {(unmatched ?? 0) > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-rose-bg px-4 py-3 text-[15px] text-rose-fg" role="status">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <span>{unmatched} M-Pesa payment{unmatched === 1 ? "" : "s"} couldn&apos;t be matched to an order automatically. Link each to its order, or note how it was settled (e.g. refunded).</span>
        </p>
      )}

      <LiveSearch placeholder="M-Pesa code, account no., phone or name" className="w-full lg:max-w-md" />
      <ViewTabs label="Payment views" current={sp.tab ?? ""} tabs={TABS.map((t) => ({ ...t, href: href(t.key), count: t.key === "attention" ? unmatched ?? 0 : null }))} />

      {rows.length ? (
        <>
          <PhoneRows>
            {rows.map((t) => (
              <PhoneRow key={t.id} title={<span className="font-mono">{t.mpesa_receipt ?? "No M-Pesa code yet"}</span>}
                meta={<>{formatDateTime(t.created_at)} · {t.payer_name ?? t.phone ?? "-"}</>}
                right={<span className="font-semibold tabular-nums">{kes(t.amount)}</span>}>
                {statusBadge(t)}
                {t.order && <Link href={`/admin/orders/${t.order.id}`} className="text-sm font-semibold text-brand-700">{t.order.order_number}</Link>}
                {t.is_test && <span className="text-xs text-ink-muted">test</span>}
                {(t.resolution_note ?? t.result_desc) && <span className="basis-full text-xs text-ink-muted">{t.resolution_note ?? t.result_desc}</span>}
                {t.status === "unmatched" && <span className="basis-full"><Reconcile id={t.id} canLink={!!t.mpesa_receipt} /></span>}
              </PhoneRow>
            ))}
          </PhoneRows>
          <Card>
            <div className={cx("overflow-x-auto", DESKTOP_TABLE)}>
              <table className="w-full text-left text-[15px]">
                <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted">
                  <tr><th className="px-4 py-3 font-medium">When</th><th className="px-3 py-3 font-medium">M-Pesa code</th><th className="px-3 py-3 font-medium">Order</th>
                    <th className="px-3 py-3 font-medium">From</th><th className="px-3 py-3 text-right font-medium">Amount</th><th className="px-4 py-3 font-medium">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((t) => (
                    <tr key={t.id} className="align-top hover:bg-surface/50">
                      <td className="px-4 py-2.5">{formatDateTime(t.created_at)}
                        <span className="block text-xs text-ink-muted">{t.source === "stk" ? "Prompt to phone" : "Paid to shortcode"}{t.is_test ? " · test" : ""}</span></td>
                      <td className="px-3 py-2.5 font-mono font-semibold">{t.mpesa_receipt ?? "-"}</td>
                      <td className="px-3 py-2.5">{t.order ? <Link href={`/admin/orders/${t.order.id}`} className="text-brand-700 hover:underline">{t.order.order_number}</Link> : "-"}
                        {t.account_reference && t.account_reference !== t.order?.order_number && <span className="block text-xs text-ink-muted">Account {t.account_reference}</span>}</td>
                      <td className="px-3 py-2.5">{t.payer_name ?? t.phone ?? "-"}{t.payer_name && t.phone && <span className="block text-xs text-ink-muted">{t.phone}</span>}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{kes(t.amount)}</td>
                      <td className="max-w-80 px-4 py-2.5">{statusBadge(t)}{note(t)}
                        {t.status === "unmatched" && <Reconcile id={t.id} canLink={!!t.mpesa_receipt} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!!count && <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={count} noun="payments" /></div>}
          </Card>
        </>
      ) : (
        <EmptyState title={q ? "No matching payments" : sp.tab === "attention" ? "Nothing to match" : "No M-Pesa payments yet"}>
          Payments appear here as Safaricom reports them: prompts sent at checkout, and payments made straight to the shop&apos;s M-Pesa number.
        </EmptyState>
      )}

      {/* Set-up and test tools are technical and rarely needed, so they stay closed until opened. */}
      <CollapsibleCard title="M-Pesa set-up" subtitle={store.mpesa_live ? "Live: checkout takes real M-Pesa payments." : "Demo: checkout payments are simulated. Real-money tests still work."}
        badge={<Badge tone={setup.ready ? "mint" : "rose"}>{setup.ready ? "Keys set" : "Keys missing"}</Badge>} defaultOpen={!setup.ready}>
        <div className="space-y-4 p-4 text-[15px] sm:p-5">
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {setup.checks.map((c) => (
              <li key={c.name} className="flex items-center gap-2">
                {c.ok ? <CheckCircle2 className="size-4 shrink-0 text-mint-fg" /> : <XCircle className="size-4 shrink-0 text-rose-fg" />}
                <span className="break-all font-mono text-[13px]">{c.name}</span><span className="sr-only">{c.ok ? "set" : "missing"}</span>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ink-muted">
            <dt>Safaricom</dt><dd className="text-ink">{setup.environment}</dd>
            <dt>Shortcode</dt><dd className="text-ink">{setup.shortcode ?? "-"}{setup.partyB && setup.partyB !== setup.shortcode ? ` (pays till ${setup.partyB})` : ""}</dd>
            <dt>Type</dt><dd className="text-ink">{setup.transactionType === "CustomerBuyGoodsOnline" ? "Buy Goods (till)" : "Paybill"}</dd>
          </dl>
          {canMpesa && <LiveSwitch live={store.mpesa_live} ready={setup.ready} />}
        </div>
      </CollapsibleCard>

      {canMpesa && (
        <CollapsibleCard title="Real-money test" subtitle="Pays KES 1 or KES 10 to the shop from a phone, through the same path as checkout. The test order stays out of order lists and reports.">
          <div className="p-4 sm:p-5"><PaymentTest ready={setup.ready} merchant={store.name} defaultPhone={profile.phone ?? ""} /></div>
        </CollapsibleCard>
      )}

      {canMpesa && (
        <CollapsibleCard title="Safaricom callback URLs" subtitle="Where Safaricom reports payments. The secret token (MPESA_CALLBACK_TOKEN) replaces <MPESA_CALLBACK_TOKEN>.">
          <div className="space-y-3 p-4 text-[15px] sm:p-5">
            <dl className="space-y-2">
              {[["M-Pesa Express (STK) result", urls.stk], ["C2B confirmation", urls.confirmation], ["C2B validation", urls.validation]].map(([label, url]) => (
                <div key={label}><dt className="text-sm font-semibold">{label}</dt><dd className="break-all font-mono text-[13px] text-ink-muted">{url}</dd></div>
              ))}
            </dl>
            <RegisterC2b ready={setup.ready} />
          </div>
        </CollapsibleCard>
      )}
    </div>
  );
}
