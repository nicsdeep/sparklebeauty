"use client";

import Link from "next/link";
import { FileText, Landmark, ShoppingBag, User } from "lucide-react";
import { Badge } from "@/components/ui";
import { PreviewDrawer, PreviewFacts, usePreviewData } from "@/components/admin/preview";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, kes } from "@/lib/format";
import { ETIMS_META, INVOICE_SELECT, toInvoice, type Invoice } from "@/lib/invoices";

/** The invoice preview drawer beside the Invoices list (desktop, `?invoice=`): buyer, eTIMS status, lines and totals. */
export function InvoicePreview() {
  const { current, close, data: inv, failed } = usePreviewData<Invoice>("invoice", (id) =>
    createClient().from("invoices").select(INVOICE_SELECT).eq("id", id).maybeSingle().then(({ data }) => (data ? toInvoice(data) : null)));
  if (!current) return null;
  const credit = inv?.kind === "credit_note";
  const sign = credit ? "-" : "";

  return (
    <PreviewDrawer label={inv ? `Invoice ${inv.invoice_number}` : "Invoice preview"} title={inv?.invoice_number ?? "Invoice"} close={close} loading={!inv} failed={failed}
      fullHref={`/admin/invoices/${current}`} fullLabel={credit ? "View full credit note" : "View full invoice"}
      badges={inv && <><Badge tone={ETIMS_META[inv.etims_status].tone}>{ETIMS_META[inv.etims_status].label}</Badge>
        {credit && <Badge tone="rose">Credit note</Badge>}<span>{formatDateTime(inv.issued_at)}</span></>}
      footer={inv && (
        <div className="space-y-1">
          <p className="flex items-center justify-between text-sm text-ink-muted">VAT {inv.prices_include_vat ? "(included)" : ""} <span className="tabular-nums">{sign}{kes(inv.tax_amount)}</span></p>
          <p className="flex items-center justify-between text-lg font-bold">Total <span className="text-brand-700">{sign}{kes(inv.total_amount)}</span></p>
        </div>
      )}>
      {inv && (
        <>
          <PreviewFacts>
            <dt><User className="size-4" aria-hidden /> Customer</dt><dd>{inv.buyer_name ?? "Walk-in customer"}{inv.buyer_phone && <span className="block text-sm font-normal text-ink-muted">{inv.buyer_phone}</span>}</dd>
            {inv.buyer_kra_pin && <><dt><Landmark className="size-4" aria-hidden /> KRA PIN</dt><dd className="font-mono">{inv.buyer_kra_pin}</dd></>}
            <dt><ShoppingBag className="size-4" aria-hidden /> Order</dt>
            <dd><Link href={`/admin/orders/${inv.order_id}`} className="text-brand-700 hover:underline">{inv.order?.order_number ?? "Open order"}</Link></dd>
            {inv.original?.invoice_number && <><dt><FileText className="size-4" aria-hidden /> Credits</dt><dd className="font-mono">{inv.original.invoice_number}</dd></>}
          </PreviewFacts>
          <div>
            <h3 className="mb-2 font-bold">Items</h3>
            <ul className="divide-y divide-line">
              {inv.lines.map((l, i) => (
                <li key={i} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0"><span className="line-clamp-2 font-medium">{l.name}</span><span className="text-xs text-ink-muted">Qty: {l.quantity} × {kes(l.unit_price)}</span></span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">{sign}{kes(l.total)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </PreviewDrawer>
  );
}
