"use client";

import Link from "next/link";
import { ChevronRight, CreditCard, Layers, Package, Phone, Receipt } from "lucide-react";
import { Badge, OrderState } from "@/components/ui";
import { PreviewDrawer, PreviewFacts, usePreviewData } from "@/components/admin/preview";
import { ReceiptPreviewButton } from "@/components/receipt-preview";
import { ProductImage } from "@/components/shop/product-image";
import { createClient } from "@/lib/supabase/client";
import { PAYMENT_LABEL, channelMeta, formatDateTime, kes, type PaymentMethod } from "@/lib/format";

type Preview = {
  id: string; order_number: string; status: string; payment_status: string; channel: string; created_at: string; is_test: boolean;
  customer_id: string | null; customer_name: string | null; customer_phone: string | null; total_amount: number;
  tier: { code: string } | null;
  order_items: { id: string; product_name: string; quantity: number; line_total: number; product: { image_urls: string[] | null; category: { slug: string } | null } | null }[];
  payments: { method: PaymentMethod; status: string; amount: number }[];
};

const SELECT = "id, order_number, status, payment_status, channel, created_at, is_test, customer_id, customer_name, customer_phone, total_amount, tier:pricing_tiers(code), order_items(id, product_name, quantity, line_total, product:products(image_urls, category:categories(slug))), payments(method, status, amount)";

/**
 * The order preview drawer beside a list (desktop): Orders (`?order=`, opens the full order) and
 * Recent Sales (`sale`: `?sale=`, opens the full sale). Reads the order with the staff member's own session.
 */
export function OrderPreview({ sale = false }: { sale?: boolean }) {
  const { current, close, data: shown, failed } = usePreviewData<Preview>(sale ? "sale" : "order", (id) =>
    createClient().from("orders").select(SELECT).eq("id", id).maybeSingle().then(({ data }) => data as unknown as Preview | null));
  if (!current) return null;
  const noun = sale ? "Sale" : "Order";
  const items = shown?.order_items.reduce((t, i) => t + i.quantity, 0) ?? 0;
  const methods = [...new Set((shown?.payments ?? []).map((p) => PAYMENT_LABEL[p.method] ?? p.method))].join(" + ");
  const initials = (shown?.customer_name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "WC";

  return (
    <PreviewDrawer label={shown ? `${noun} ${shown.order_number}` : `${noun} preview`} title={shown ? `${noun} ${shown.order_number}` : noun} close={close}
      loading={!shown} failed={failed} fullLabel={`View full ${noun.toLowerCase()}`}
      fullHref={sale && shown ? `/admin/pos/sales/${shown.order_number}` : `/admin/orders/${current}`}
      badges={shown && <><OrderState status={shown.status} payment={shown.payment_status} />
        {shown.is_test && <Badge tone="amber">Test order</Badge>}<span>{formatDateTime(shown.created_at)}</span></>}
      footer={shown && <>
        <p className="flex items-center justify-between text-lg font-bold">Total <span className="text-brand-700">{kes(shown.total_amount)}</span></p>
        {shown.payment_status !== "pending" && <ReceiptPreviewButton orderId={shown.id} className="mt-3 h-11 w-full justify-center rounded-full border border-brand-600 font-semibold text-brand-700 hover:bg-brand-50" />}
      </>}>
      {shown && (
        <>
          {shown.customer_id ? (
            <Link href={`/admin/customers/${shown.customer_id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3 hover:border-brand-200">
              <CustomerLine initials={initials} name={shown.customer_name} phone={shown.customer_phone} />
              <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
            </Link>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-line p-3"><CustomerLine initials={initials} name={shown.customer_name} phone={shown.customer_phone} /></div>
          )}

          <PreviewFacts>
            <dt><Layers className="size-4" aria-hidden /> Channel</dt>
            <dd className="flex flex-wrap gap-1"><Badge tone={channelMeta(shown.channel).tone}>{channelMeta(shown.channel).label}</Badge>
              {shown.tier?.code === "wholesale" && shown.channel !== "wholesale" && <Badge tone="info">Wholesale</Badge>}</dd>
            <dt><Package className="size-4" aria-hidden /> Items</dt>
            <dd>{items} item{items === 1 ? "" : "s"}</dd>
            <dt><CreditCard className="size-4" aria-hidden /> Payment</dt>
            <dd>{methods || "Not paid yet"}</dd>
            <dt><Receipt className="size-4" aria-hidden /> Amount</dt>
            <dd className="!font-bold">{kes(shown.total_amount)}</dd>
          </PreviewFacts>

          <div>
            <h3 className="mb-2 font-bold">{noun} items</h3>
            <ul className="divide-y divide-line">
              {shown.order_items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2.5">
                  <span className="size-12 shrink-0"><ProductImage category={i.product?.category?.slug ?? ""} name={i.product_name} image={i.product?.image_urls?.[0]} size="sm" className="rounded-lg" /></span>
                  <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-medium">{i.product_name}</span><span className="text-xs text-ink-muted">Qty: {i.quantity}</span></span>
                  <span className="whitespace-nowrap text-sm font-semibold">{kes(i.line_total)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </PreviewDrawer>
  );
}

/** The avatar, name and phone line shared by the order and customer drawers. */
export function CustomerLine({ initials, name, phone }: { initials: string; name: string | null; phone: string | null }) {
  return (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{initials}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{name || "Walk-in customer"}</span>
        {phone && <span className="flex items-center gap-1.5 text-sm text-ink-muted"><Phone className="size-3.5" aria-hidden />{phone}</span>}
      </span>
    </>
  );
}
