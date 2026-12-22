import Link from "next/link";
import { CircleAlert, ReceiptText } from "lucide-react";
import { LiveSearch } from "@/components/live-search";
import { Pagination } from "@/components/admin/list-controls";
import { Badge, Card, EmptyState, PageHeader, cx } from "@/components/ui";
import { DESKTOP_TABLE, PhoneRow, PhoneRows, ViewTabs } from "@/components/admin/rows";
import { PreviewButton, PreviewRow, PreviewSpace } from "@/components/admin/preview";
import { InvoicePreview } from "./invoice-preview";
import { formatDateTime, kes } from "@/lib/format";
import { ETIMS_META, INVOICE_SELECT, toInvoice } from "@/lib/invoices";
import { pageParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Invoices" };

const TABS = [
  { key: "", label: "All" },
  { key: "waiting", label: "Waiting for eTIMS" },
  { key: "credit", label: "Credit notes" },
];

/** Tax invoices and credit notes, issued automatically when orders are paid or refunded. */
export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string; size?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  // Test orders' documents (invoices.is_test) are left out: they are never sent to KRA.
  const { page, size, from, to } = pageParams(sp);
  let query = supabase.from("invoices").select(INVOICE_SELECT, { count: "exact" }).eq("is_test", false)
    .order("issued_at", { ascending: false }).order("id").range(from, to);
  if (sp.tab === "waiting") query = query.neq("etims_status", "sent");
  if (sp.tab === "credit") query = query.eq("kind", "credit_note");
  const q = sp.q?.trim().replace(/[%,()*]/g, "");
  if (q) query = query.or(`invoice_number.ilike.%${q}%,buyer_name.ilike.%${q}%,buyer_kra_pin.ilike.%${q}%`);
  const [{ data, count }, { count: waiting }] = await Promise.all([
    query,
    supabase.from("invoices").select("id", { count: "exact", head: true }).eq("is_test", false).neq("etims_status", "sent"),
  ]);
  const invoices = (data ?? []).map(toInvoice);
  const href = (tab: string) => `/admin/invoices${tab ? `?tab=${tab}` : ""}`;

  return (
    <PreviewSpace param="invoice"><div className="space-y-4 lg:space-y-5">
      <PageHeader icon={ReceiptText} title="Invoices" subtitle="KRA tax invoices and credit notes, issued automatically when an order is paid or refunded." />
      {(waiting ?? 0) > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-bg px-4 py-3 text-sm text-amber-fg" role="status">
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <span>KRA eTIMS isn&apos;t connected yet, so {waiting} invoice{waiting === 1 ? " is" : "s are"} waiting to be sent. They are kept in order and will be
            sent once the eTIMS credentials from KRA are set up. Nothing has been reported to KRA from this system so far.</span>
        </p>
      )}
      <LiveSearch placeholder="Invoice no., customer or KRA PIN" className="w-full lg:max-w-md" />
      <ViewTabs label="Invoice views" current={sp.tab ?? ""} tabs={TABS.map((t) => ({ ...t, href: href(t.key), count: t.key === "waiting" ? waiting ?? 0 : null }))} />
      {invoices.length ? (
        <>
          <PhoneRows>
            {invoices.map((inv) => (
              <PhoneRow key={inv.id} href={`/admin/invoices/${inv.id}`} title={<span className="font-mono">{inv.invoice_number}</span>}
                meta={<>{inv.buyer_name ?? "Walk-in customer"} · {formatDateTime(inv.issued_at)}</>}
                right={<><span className="block font-semibold tabular-nums">{inv.kind === "credit_note" ? "-" : ""}{kes(inv.total_amount)}</span><span className="block text-xs text-ink-muted">VAT {kes(inv.tax_amount)}</span></>}>
                <Badge tone={ETIMS_META[inv.etims_status].tone}>{ETIMS_META[inv.etims_status].label}</Badge>
                {inv.kind === "credit_note" && <Badge tone="rose">Credit note</Badge>}
                {inv.order?.order_number && <span className="text-xs text-ink-muted">{inv.order.order_number}</span>}
              </PhoneRow>
            ))}
          </PhoneRows>
          <Card>
            <div className={cx("overflow-x-auto", DESKTOP_TABLE)}>
              <table className="w-full text-left text-[15px]">
                <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted">
                  <tr><th className="px-4 py-3 font-medium">Invoice</th><th className="px-3 py-3 font-medium">Order</th><th className="px-3 py-3 font-medium">Customer</th>
                    <th className="px-3 py-3 text-right font-medium group-data-[preview]:hidden">VAT</th><th className="px-3 py-3 text-right font-medium">Total</th><th className="px-3 py-3 font-medium">KRA eTIMS</th><th className="px-4 py-3" /></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {invoices.map((inv) => (
                    <PreviewRow key={inv.id} param="invoice" id={inv.id} className="hover:bg-surface/50">
                      <td className="px-4 py-2.5"><Link href={`/admin/invoices/${inv.id}`} className="font-mono font-semibold text-brand-700">{inv.invoice_number}</Link>
                        {inv.kind === "credit_note" && <Badge tone="rose" className="ml-2">Credit note</Badge>}
                        <span className="block text-xs text-ink-muted">{formatDateTime(inv.issued_at)}</span></td>
                      <td className="px-3 py-2.5"><Link href={`/admin/orders/${inv.order_id}`} className="hover:text-brand-700">{inv.order?.order_number}</Link></td>
                      <td className="px-3 py-2.5">{inv.buyer_name ?? "Walk-in customer"}{inv.buyer_kra_pin && <span className="block font-mono text-xs text-ink-muted">{inv.buyer_kra_pin}</span>}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums group-data-[preview]:hidden">{kes(inv.tax_amount)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{inv.kind === "credit_note" ? "-" : ""}{kes(inv.total_amount)}</td>
                      <td className="px-3 py-2.5"><Badge tone={ETIMS_META[inv.etims_status].tone}>{ETIMS_META[inv.etims_status].label}</Badge></td>
                      <td className="px-4 py-2.5 text-right"><PreviewButton param="invoice" id={inv.id} label={`Preview ${inv.invoice_number}`} /></td>
                    </PreviewRow>
                  ))}
                </tbody>
              </table>
            </div>
            {!!count && <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={count} noun="documents" /></div>}
          </Card>
        </>
      ) : (
        <EmptyState title={q ? "No matching invoices" : "No invoices yet"}>Invoices are issued automatically when an order is paid: a till sale, an online payment or cash on delivery.</EmptyState>
      )}
      <InvoicePreview />
    </div></PreviewSpace>
  );
}
