"use client";

import Link from "next/link";
import { CalendarDays, FileText, Landmark, ShoppingBag, User, Wallet } from "lucide-react";
import { Badge } from "@/components/ui";
import { PreviewDrawer, PreviewFacts, usePreviewData } from "@/components/admin/preview";
import { safeAction } from "@/lib/safe-action";
import { ETIMS_META, invoiceView, type InvoiceBundle } from "@/lib/invoices";
import { previewInvoice } from "./actions";

/**
 * The invoice preview drawer beside the Invoices list (desktop, `?invoice=`). It is a shorter
 * layout of the same `invoiceView()` the invoice page, print, PDF and DOCX show (AGENTS §10
 * rule 12), so its customer, lines, totals and statuses are always the document's own.
 */
export function InvoicePreview() {
  const { current, close, data: bundle, failed } = usePreviewData<InvoiceBundle>("invoice", async (id) => {
    const res = await safeAction(() => previewInvoice(id));
    return res && "invoice" in res ? res : null;
  });
  if (!current) return null;
  const v = bundle && invoiceView(bundle);
  const [issued, order, third] = v?.facts ?? [];

  return (
    <PreviewDrawer label={v ? `${v.docLabel} ${v.number}` : "Invoice preview"} title={v?.number ?? "Invoice"} close={close} loading={!bundle} failed={failed}
      fullHref={`/admin/invoices/${current}`} fullLabel={v?.credit ? "View full credit note" : "View full invoice"}
      badges={v && bundle && <><Badge tone={v.status.paid ? "mint" : "rose"}>{v.status.label}</Badge>
        <Badge tone={ETIMS_META[bundle.invoice.etims_status].tone}>{v.etims.label}</Badge></>}
      footer={v && (
        <dl className="space-y-1">
          {v.totals.map(([k, val]) => <div key={k} className="flex items-center justify-between text-sm text-ink-muted"><dt>{k}</dt><dd className="tabular-nums">{val}</dd></div>)}
          <div className="flex items-center justify-between text-lg font-bold"><dt>{v.grandLabel}</dt><dd className="text-brand-700">{v.total}</dd></div>
          {v.includesVat && <div className="flex items-center justify-between text-sm text-ink-muted"><dt>{v.includesVat[0]}</dt><dd className="tabular-nums">{v.includesVat[1]}</dd></div>}
        </dl>
      )}>
      {v && bundle && (
        <>
          <PreviewFacts>
            <dt><CalendarDays className="size-4" aria-hidden /> {issued[0]}</dt><dd>{issued[1]}</dd>
            <dt><User className="size-4" aria-hidden /> Customer</dt><dd>{v.buyer.name}{v.buyer.phone && <span className="block text-sm font-normal text-ink-muted">{v.buyer.phone}</span>}</dd>
            <dt><Landmark className="size-4" aria-hidden /> KRA PIN</dt><dd className="font-mono">{v.buyer.pin}</dd>
            <dt><ShoppingBag className="size-4" aria-hidden /> {order[0]}</dt>
            <dd><Link href={`/admin/orders/${bundle.invoice.order_id}`} className="text-brand-700 hover:underline">{order[1]}</Link></dd>
            {v.credit && <><dt><FileText className="size-4" aria-hidden /> {third[0]}</dt><dd className="font-mono">{third[1]}</dd></>}
            <dt><Wallet className="size-4" aria-hidden /> {v.paymentTitle}</dt>
            <dd>{v.payments.length ? v.payments.map((p, i) => <span key={i} className="block">{p.method} · {p.amount}<span className="block text-sm font-normal text-ink-muted">{p.reference}</span></span>) : "—"}</dd>
          </PreviewFacts>
          <div>
            <h3 className="mb-2 font-bold">Items</h3>
            <ul className="divide-y divide-line">
              {v.lines.map((l) => (
                <li key={l.no} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0"><span className="line-clamp-2 font-medium">{l.name}</span><span className="text-xs text-ink-muted">Qty: {l.quantity} × {l.unitPrice}</span></span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">{l.amount}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </PreviewDrawer>
  );
}
