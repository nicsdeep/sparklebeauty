"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, CreditCard, Layers, Package, Phone, Receipt, X } from "lucide-react";
import { Badge, PaymentBadge, StatusBadge, buttonClass, cx } from "@/components/ui";
import { ProductImage } from "@/components/shop/product-image";
import { createClient } from "@/lib/supabase/client";
import { PAYMENT_LABEL, channelMeta, formatDateTime, kes, type PaymentMethod } from "@/lib/format";

// The preview is `?order=<id>` on the Orders list. It changes the address with the browser's own
// history (Next keeps useSearchParams in step), so the list is not fetched again: opening adds one
// history entry, Back or the X closes it, and the list keeps its filters, search, page and scroll.
let openedHere = false;

function usePreview() {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("order");
  const url = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("order", id); else next.delete("order");
    return `${pathname}${next.size ? `?${next}` : ""}`;
  };
  const open = (id: string) => {
    if (current === id) return;
    if (current) window.history.replaceState(null, "", url(id));
    else { openedHere = true; window.history.pushState(null, "", url(id)); }
  };
  const close = () => {
    if (openedHere) { openedHere = false; window.history.back(); } else window.history.replaceState(null, "", url(null));
  };
  return { current, open, close };
}

/** Makes room on the right for the preview on desktop, so it sits beside the list instead of over it. */
export function PreviewSpace({ children }: { children: ReactNode }) {
  const open = !!useSearchParams().get("order");
  // `data-preview` lets the table hide the columns the preview already shows (Items, Date).
  return <div data-preview={open || undefined} className={cx("group transition-[margin]", open && "lg:mr-[26rem]")}>{children}</div>;
}

/** A table row that opens the preview when clicked anywhere except its own links and buttons. */
export function PreviewRow({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const { current, open } = usePreview();
  const onClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("a, button") || e.metaKey || e.ctrlKey) return;
    open(id);
  };
  return <tr onClick={onClick} className={cx(className, current === id && "bg-brand-50/60")}>{children}</tr>;
}

export function PreviewButton({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const { open } = usePreview();
  return (
    <button type="button" onClick={() => open(id)} aria-label={label} title="Preview"
      className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink">{children}</button>
  );
}

type Preview = {
  id: string; order_number: string; status: string; payment_status: string; channel: string; created_at: string; is_test: boolean;
  customer_id: string | null; customer_name: string | null; customer_phone: string | null; total_amount: number;
  tier: { code: string } | null;
  order_items: { id: string; product_name: string; quantity: number; line_total: number; product: { image_urls: string[] | null; category: { slug: string } | null } | null }[];
  payments: { method: PaymentMethod; status: string; amount: number }[];
};

/** The order preview drawer on the right of the Orders list (desktop). Reads the order with the staff member's own session. */
export function OrderPreview() {
  const { current, close } = usePreview();
  const [order, setOrder] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!current) { setOrder(null); return; }
    let live = true;
    setFailed(false);
    createClient().from("orders")
      .select("id, order_number, status, payment_status, channel, created_at, is_test, customer_id, customer_name, customer_phone, total_amount, tier:pricing_tiers(code), order_items(id, product_name, quantity, line_total, product:products(image_urls, category:categories(slug))), payments(method, status, amount)")
      .eq("id", current).maybeSingle()
      .then(({ data, error }) => { if (live) { setOrder(data as unknown as Preview | null); setFailed(!!error || !data); } });
    return () => { live = false; };
  }, [current]);

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  if (!current) return null;
  const shown = order?.id === current ? order : null;
  const items = shown?.order_items.reduce((t, i) => t + i.quantity, 0) ?? 0;
  const methods = [...new Set((shown?.payments ?? []).map((p) => PAYMENT_LABEL[p.method] ?? p.method))].join(" + ");
  const initials = (shown?.customer_name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "WC";

  return (
    <aside role="dialog" aria-label={shown ? `Order ${shown.order_number}` : "Order preview"}
      className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-white shadow-2xl sm:w-[26rem]">
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold">{shown ? `Order ${shown.order_number}` : "Order"}</h2>
          {shown && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
              <StatusBadge status={shown.status} /><PaymentBadge status={shown.payment_status} />
              {shown.is_test && <Badge tone="amber">Test order</Badge>}
              <span>{formatDateTime(shown.created_at)}</span>
            </div>
          )}
        </div>
        <button type="button" onClick={close} aria-label="Close preview" className="grid size-9 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><X className="size-5" /></button>
      </div>

      {!shown ? (
        failed ? <p className="p-5 text-ink-muted">This order couldn&apos;t be loaded. <Link href={`/admin/orders/${current}`} className="font-semibold text-brand-700">Open the full order</Link></p>
          : <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading">{[64, 120, 160].map((h) => <div key={h} className="animate-pulse rounded-2xl bg-surface" style={{ height: h }} />)}</div>
      ) : (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {shown.customer_id ? (
              <Link href={`/admin/customers/${shown.customer_id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3 hover:border-brand-200">
                <CustomerLine initials={initials} name={shown.customer_name} phone={shown.customer_phone} />
                <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
              </Link>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-line p-3"><CustomerLine initials={initials} name={shown.customer_name} phone={shown.customer_phone} /></div>
            )}

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 rounded-2xl border border-line p-4 text-[15px]">
              <dt className="flex items-center gap-2 text-ink-muted"><Layers className="size-4" aria-hidden /> Channel</dt>
              <dd className="flex flex-wrap gap-1"><Badge tone={channelMeta(shown.channel).tone}>{channelMeta(shown.channel).label}</Badge>
                {shown.tier?.code === "wholesale" && shown.channel !== "wholesale" && <Badge tone="info">Wholesale</Badge>}</dd>
              <dt className="flex items-center gap-2 text-ink-muted"><Package className="size-4" aria-hidden /> Items</dt>
              <dd className="font-medium">{items} item{items === 1 ? "" : "s"}</dd>
              <dt className="flex items-center gap-2 text-ink-muted"><CreditCard className="size-4" aria-hidden /> Payment</dt>
              <dd className="font-medium">{methods || "Not paid yet"}</dd>
              <dt className="flex items-center gap-2 text-ink-muted"><Receipt className="size-4" aria-hidden /> Amount</dt>
              <dd className="font-bold">{kes(shown.total_amount)}</dd>
            </dl>

            <div>
              <h3 className="mb-2 font-bold">Order items</h3>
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
          </div>
          <div className="space-y-3 border-t border-line p-5">
            <p className="flex items-center justify-between text-lg font-bold">Total <span className="text-brand-700">{kes(shown.total_amount)}</span></p>
            <Link href={`/admin/orders/${shown.id}`} className={cx(buttonClass({ variant: "secondary" }), "w-full")}>View full order <ChevronRight className="size-4" aria-hidden /></Link>
          </div>
        </>
      )}
    </aside>
  );
}

function CustomerLine({ initials, name, phone }: { initials: string; name: string | null; phone: string | null }) {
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
