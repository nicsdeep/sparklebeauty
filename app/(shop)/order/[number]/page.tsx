import Link from "next/link";
import { ShopBackLink } from "@/components/shop/shop-back-link";
import type { Metadata } from "next";
import { Bell, CalendarDays, Check, CreditCard, Download, Headphones, Heart, LayoutGrid, LogOut, MapPin, Printer, Settings, ShoppingBag, Star, Truck, X } from "lucide-react";
import { OrderTimeline, type OrderEvent } from "@/components/order-timeline";
import { CopyButton } from "@/components/copy-button";
import { ProductImage } from "@/components/shop/product-image";
import { SubmitButton } from "@/components/submit-button";
import { Badge, cx } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/store";
import { vatHeading, vatIncludedLabel } from "@/lib/invoices";
import { deliveryLabel, formatDateTimeFull, kes, PAYMENT_LABEL, PAYMENT_STATUS_META, type OrderStatus, RETURN_STATUS_META } from "@/lib/format";
import { signOut } from "@/app/login/actions";
import { ReturnRequest } from "./return-request";
import { customerStages, InfoRow, loadCustomerOrder, NAVY, Panel, PINK, stageTimes, statusLabel, statusTone, variantTags } from "./order-data";
import { ActionForm } from "@/components/action-form";

// Customer order details (Nicholas's design, 2026-11-03).

type Params = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: `Order ${(await params).number}` };
}

function Timeline({ status, events, pickup, createdAt }: { status: OrderStatus; events: OrderEvent[]; pickup: boolean; createdAt: string }) {
  const list = customerStages(pickup);
  const times = stageTimes(list, events, createdAt);
  const reached = list.findIndex((s) => s.statuses.includes(status));
  return (
    <ol>
      {list.map((s, i) => {
        const done = i <= reached;
        const when = times[i];
        return (
          <li key={s.label} className={cx("relative flex gap-4 rounded-xl px-3 py-2.5", i === reached && "bg-mint-bg")}>
            {i < list.length - 1 && <span aria-hidden className={cx("absolute left-[22px] top-9 h-[calc(100%-18px)] w-0.5", i < reached ? "bg-mint-solid" : "bg-line")} />}
            <span className={cx("relative z-10 mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
              done ? "bg-mint-solid text-white" : "border-2 border-line bg-white")}>
              {done && <Check className="size-3" strokeWidth={3.5} />}
            </span>
            <div>
              <p className={cx("text-[15px] font-semibold", done ? "text-ink" : "text-ink")}>{i === 0 ? (status === "pending" ? "Order Placed" : "Order Confirmed") : s.label}</p>
              <p className="text-[13px] text-ink-muted">{done && when ? formatDateTimeFull(when) : i === 0 && status === "pending" ? "Waiting for payment." : s.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}


const ACCOUNT_LINKS = [
  { href: "/account", label: "Dashboard", Icon: LayoutGrid },
  { href: "/account#orders", label: "My Orders", Icon: ShoppingBag, active: true },
  { href: "/account#addresses", label: "My Address", Icon: MapPin },
  { href: "/account#wishlist", label: "Wishlist", Icon: Heart },
  { href: "/account#notifications", label: "Notifications", Icon: Bell },
  { href: "/account#settings", label: "Account Settings", Icon: Settings },
];

export default async function OrderPage({ params }: Params) {
  const { number } = await params;
  const profile = await requireUser(`/order/${number}`);
  const store = await getStoreSettings();
  const { order, items, events, payments, paid, pickup, status, address, hasInvoice, plainHistory, returns, returnable } = await loadCustomerOrder(number);
  const paidAt = payments.find((p) => p.paid_at)?.paid_at;

  return (
    <div className="grid gap-8 lg:grid-cols-[230px_1fr]">
      {/* Account menu (desktop) */}
      <aside className="hidden h-fit rounded-3xl border border-line bg-white p-4 lg:sticky lg:top-36 lg:block">
        <div className="flex items-center gap-3 border-b border-line px-2 pb-4">
          <span className="grid size-12 place-items-center rounded-full bg-brand-50 text-lg font-bold" style={{ color: PINK }}>{(profile.full_name ?? "?").charAt(0).toUpperCase()}</span>
          <div><p className="font-bold text-ink">Hello, {profile.full_name?.split(" ")[0] ?? "there"}</p><p className="text-sm text-ink-muted">My Account</p></div>
        </div>
        <nav className="mt-3 space-y-1">
          {ACCOUNT_LINKS.map(({ href, label, Icon, active }) => (
            <Link key={href} href={href} className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition", active ? "bg-brand-50 font-semibold" : "text-ink hover:bg-surface")}
              style={active ? { color: PINK } : undefined}>
              <Icon className="size-5" strokeWidth={1.75} />{label}
            </Link>
          ))}
        </nav>
        <ActionForm action={signOut} className="mt-3 border-t border-line pt-3">
          <SubmitButton unstyled className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-ink hover:bg-surface"><LogOut className="size-5" strokeWidth={1.75} />Log Out</SubmitButton>
        </ActionForm>
      </aside>

      <div className="min-w-0">
        <ShopBackLink fallback="/account#orders" label="Back to Orders" className="inline-flex items-center gap-2 text-[15px] font-medium text-ink hover:underline" />
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-extrabold tracking-tight sm:text-[36px]" style={{ color: NAVY }}>Order Details</h1>
            <p className="mt-1 text-[16px] text-ink-muted">Here are the full details of your order.</p>
          </div>
          <div className="flex flex-wrap gap-2.5 sm:gap-3">
            {hasInvoice && (
              <Link href={`/order/${order.order_number}/invoice`} className="inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] bg-white px-5 text-[15px] font-semibold transition hover:bg-brand-50" style={{ borderColor: PINK, color: PINK }}>
                <Download className="size-[18px]" /> Download Invoice
              </Link>
            )}
            {paid && (
              <Link href={`/order/${order.order_number}/receipt`} className="inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] bg-white px-5 text-[15px] font-semibold transition hover:bg-brand-50" style={{ borderColor: PINK, color: PINK }}>
                <Printer className="size-[18px]" /> Print Receipt
              </Link>
            )}
            <Link href={`/order/${order.order_number}/track`} className="inline-flex h-11 items-center gap-2 rounded-full px-6 text-[15px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(230,0,126,0.7)] transition hover:opacity-90" style={{ background: PINK }}>
              <Truck className="size-[18px]" /> Track Order
            </Link>
          </div>
        </div>

        {/* Summary strip */}
        <div className="mt-6 grid grid-cols-2 gap-y-5 rounded-3xl bg-gradient-to-r from-brand-50 to-brand-100 px-5 py-5 lg:grid-cols-4 lg:divide-x lg:divide-brand-200 lg:px-2">
          <div className="flex items-center gap-3 lg:px-6">
            <ShoppingBag className="hidden size-8 shrink-0 sm:block" style={{ color: PINK }} strokeWidth={1.5} />
            <div><p className="text-[14px] text-ink">Order Number</p><p className="text-[22px] font-extrabold tracking-wide sm:text-[26px]" style={{ color: PINK }}>{order.order_number}</p></div>
          </div>
          <div className="flex items-center gap-3 lg:px-6">
            <CalendarDays className="hidden size-7 shrink-0 sm:block" style={{ color: PINK }} strokeWidth={1.5} />
            <div><p className="text-[14px] text-ink">Order Date</p><p className="text-[15px] font-semibold text-ink sm:text-[16px]">{formatDateTimeFull(order.created_at)}</p></div>
          </div>
          <div className="lg:px-6">
            <p className="text-[14px] text-ink">Order Status</p>
            <span className={cx("mt-1 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[15px] font-semibold", statusTone(status))}>
              <span className={cx("grid size-5 place-items-center rounded-full text-white", status === "cancelled" ? "bg-rose-fg" : status === "pending" ? "bg-amber-fg" : "bg-mint-solid")}>
                {status === "cancelled" ? <X className="size-3" strokeWidth={3.5} /> : <Check className="size-3" strokeWidth={3.5} />}
              </span>
              {statusLabel(status)}
            </span>
          </div>
          <div className="lg:px-6">
            <p className="text-[14px] text-ink">{paid ? "Total Paid" : "Total"}</p>
            <p className="text-[22px] font-extrabold tabular-nums sm:text-[26px]" style={{ color: PINK }}>{kes(order.total_amount)}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_400px]">
          <div className="min-w-0 space-y-6">
            {/* Items */}
            <Panel className="p-4 sm:p-5">
              <h2 className="px-1 text-[20px] font-bold" style={{ color: NAVY }}>Items Ordered ({items.reduce((n, i) => n + i.quantity, 0)})</h2>
              <div className="mt-4 hidden grid-cols-[1fr_110px_60px_120px] rounded-xl bg-surface px-4 py-2.5 text-[14px] font-semibold text-ink sm:grid">
                <span>Item</span><span className="text-right">Price</span><span className="text-center">Qty</span><span className="text-right">Total</span>
              </div>
              <ul className="divide-y divide-line">
                {items.map((i) => (
                  <li key={i.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-1 py-4 sm:grid-cols-[1fr_110px_60px_120px] sm:px-4">
                    <div className="flex min-w-0 items-center gap-4">
                      <ProductImage category={i.variant?.product?.category?.slug ?? ""} name={i.product_name} size="sm"
                        image={i.variant?.image_url ?? i.variant?.product?.image_urls?.[0]} className="!w-[72px] shrink-0 rounded-xl sm:!w-[84px]" />
                      <div className="min-w-0">
                        <p className="text-[15px] font-medium leading-snug text-ink">{i.product_name}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {variantTags(i.variant).map((t) => <span key={t} className="rounded-full bg-surface px-2.5 py-0.5 text-[12px] text-ink">{t}</span>)}
                        </div>
                        <p className="mt-1 text-[13px] text-ink-muted sm:hidden">{i.quantity} × {kes(i.unit_price)}</p>
                      </div>
                    </div>
                    <span className="hidden text-right text-[15px] font-medium tabular-nums text-ink sm:block">{kes(i.unit_price)}</span>
                    <span className="hidden text-center text-[15px] font-medium text-ink sm:block">{i.quantity}</span>
                    <span className="text-right text-[15px] font-semibold tabular-nums text-ink">{kes(i.line_total)}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-2 border-t border-line px-1 pt-4 text-[16px] sm:px-4">
                <div className="flex justify-between"><dt className="text-ink">Subtotal</dt><dd className="tabular-nums text-ink">{kes(order.subtotal)}</dd></div>
                {Number(order.discount_amount) > 0 && <div className="flex justify-between"><dt className="text-ink">Discount</dt><dd className="tabular-nums text-mint-fg">– {kes(order.discount_amount)}</dd></div>}
                {Number(order.tax_amount) > 0 && !order.prices_include_vat && <div className="flex justify-between"><dt className="text-ink">{vatHeading(items.map((i) => Number(i.tax_rate)))}</dt><dd className="tabular-nums text-ink">{kes(order.tax_amount)}</dd></div>}
                {!pickup && <div className="flex justify-between"><dt className="text-ink">Delivery Fee</dt><dd className="tabular-nums text-ink">{deliveryLabel(order.delivery_method, address, Number(order.delivery_amount))}</dd></div>}
              </dl>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-gradient-to-r from-brand-100 to-brand-50 px-4 py-3.5 sm:px-5">
                <span className="text-[20px] font-bold sm:text-[22px]" style={{ color: PINK }}>{paid ? "Total Paid" : "Total"}</span>
                <span className="text-[22px] font-extrabold tabular-nums sm:text-[24px]" style={{ color: NAVY }}>{kes(order.total_amount)}</span>
              </div>
              {Number(order.tax_amount) > 0 && order.prices_include_vat && <p className="mt-2 px-1 text-right text-sm text-ink-muted tabular-nums sm:px-4">{vatIncludedLabel(items.map((i) => Number(i.tax_rate)))}: {kes(order.tax_amount)}</p>}
            </Panel>

            {/* After delivery: ask for a review of each product (the notification links here). */}
            {(status === "delivered" || status === "completed") && (() => {
              const rate = [...new Map(items.filter((i) => i.variant?.product?.slug).map((i) => [i.variant!.product!.slug, i])).values()];
              return rate.length > 0 && (
                <Panel className="scroll-mt-36 p-4 sm:p-5">
                  <h2 id="rate" className="scroll-mt-36 px-1 text-[20px] font-bold" style={{ color: NAVY }}>Rate your items</h2>
                  <p className="mt-1 px-1 text-[15px] text-ink-muted">How did they work for you? Your review helps other shoppers choose.</p>
                  <ul className="mt-3 divide-y divide-line">
                    {rate.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-3 px-1 py-3 sm:px-4">
                        <span className="min-w-0 truncate text-[15px] font-medium text-ink">{i.product_name}</span>
                        <Link href={`/product/${i.variant!.product!.slug}#reviews`} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm font-semibold" style={{ color: PINK }}>
                          <Star className="size-4" aria-hidden /> Write a review
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Panel>
              );
            })()}

            {/* Returns: the customer asks here; the shop approves or declines, then refunds. */}
            {(returns.length > 0 || (returnable.length > 0 && profile.id === order.customer_id)) && (
              <Panel id="returns" className="scroll-mt-36 p-4 sm:p-5">
                <h2 className="px-1 text-[20px] font-bold" style={{ color: NAVY }}>Returns</h2>
                {returns.map((r) => (
                  <div key={r.id} className="mt-3 rounded-xl border border-line p-3 text-[15px]">
                    <p className="flex flex-wrap items-center justify-between gap-2"><Badge tone={RETURN_STATUS_META[r.status].tone}>{RETURN_STATUS_META[r.status].label}</Badge><span className="text-sm text-ink-muted">{formatDateTimeFull(r.created_at)}</span></p>
                    <p className="mt-2">{r.items.map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</p>
                    <p className="text-ink-muted">Your reason: {r.reason}</p>
                    {r.staff_note && <p className="mt-1">Sparkle: {r.staff_note}</p>}
                    {r.status === "approved" && <p className="mt-1 text-ink-muted">We will refund you once the items are back with us.</p>}
                  </div>
                ))}
                {returnable.length > 0 && profile.id === order.customer_id && (
                  <div className="mt-3 px-1">
                    <p className="mb-3 text-[15px] text-ink-muted">Something not right? Tell us what you want to return and why. See our <Link href="/returns" className="font-semibold" style={{ color: PINK }}>return policy</Link>.</p>
                    <ReturnRequest orderId={order.id} lines={returnable} />
                  </div>
                )}
              </Panel>
            )}

            <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-50"><Headphones className="size-5" style={{ color: PINK }} /></span>
                <div><p className="text-[17px] font-bold" style={{ color: NAVY }}>Need Help?</p><p className="text-[14px] text-ink-muted">Contact our support team for any questions about your order.</p></div>
              </div>
              <Link href="/contact" className="inline-flex h-11 items-center rounded-full border-[1.5px] px-6 text-[15px] font-semibold transition hover:bg-brand-50" style={{ borderColor: PINK, color: PINK }}>Contact Support</Link>
            </Panel>
          </div>

          <div className="space-y-6">
            <Panel id="tracking" className="scroll-mt-36 p-5">
              <h2 className="flex items-center gap-2 text-[18px] font-bold" style={{ color: NAVY }}><Truck className="size-5" strokeWidth={1.75} /> Order Timeline</h2>
              <div className="mt-3">{plainHistory ? <OrderTimeline status={status} events={events} /> : <Timeline status={status} events={events} pickup={pickup} createdAt={order.created_at} />}</div>
            </Panel>

            <Panel className="p-5">
              <h2 className="flex items-center gap-2.5 text-[18px] font-bold" style={{ color: NAVY }}><CreditCard className="size-5" style={{ color: PINK }} /> Payment Information</h2>
              <dl className="mt-3">
                <InfoRow label="Payment Method">{payments.length > 1 ? payments.map((p) => `${PAYMENT_LABEL[p.method]} ${kes(p.amount)}`).join(" + ") : payments[0] ? PAYMENT_LABEL[payments[0].method] : "-"}</InfoRow>
                <InfoRow label="Payment Status">
                  <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-semibold", paid ? "bg-mint-bg text-mint-fg" : "bg-amber-bg text-amber-fg")}>
                    {paid && <span className="grid size-4 place-items-center rounded-full bg-mint-solid"><Check className="size-2.5 text-white" strokeWidth={4} /></span>}
                    {PAYMENT_STATUS_META[order.payment_status]?.label ?? order.payment_status}
                  </span>
                </InfoRow>
                {payments.filter((p) => p.provider_reference).map((p, i) => (
                  <InfoRow key={i} label={payments.length > 1 ? `${PAYMENT_LABEL[p.method]} reference` : "Reference"}>
                    <span className="inline-flex items-center gap-1.5 font-semibold">{p.provider_reference}<CopyButton text={p.provider_reference!} label="Copy payment reference" /></span>
                  </InfoRow>
                ))}
                {paidAt && <InfoRow label="Payment Date">{formatDateTimeFull(paidAt)}</InfoRow>}
              </dl>
            </Panel>

            <Panel className="p-5">
              <h2 className="flex items-center gap-2.5 text-[18px] font-bold" style={{ color: NAVY }}><MapPin className="size-5" style={{ color: PINK }} /> {pickup ? "Pickup Information" : "Delivery Information"}</h2>
              <dl className="mt-3">
                {pickup
                  ? <InfoRow label="Pickup at">{store.name}<br /><span className="font-normal text-ink-muted">{store.address}{store.landmark ? `, ${store.landmark}` : ""}</span></InfoRow>
                  : address && <InfoRow label="Delivery Address">{address.address_line1}{address.address_line2 ? `, ${address.address_line2}` : ""}<br />{[address.city, address.county && address.county !== address.city ? address.county : null, "Kenya"].filter(Boolean).join(", ")}{address.courier && <><br />Courier: {address.courier}</>}</InfoRow>}
                {order.customer_phone && <InfoRow label="Contact Phone">{order.customer_phone}</InfoRow>}
                {order.delivered_by && <InfoRow label="Carried by">{order.delivered_by}{order.delivery_reference ? <><br /><span className="font-normal text-ink-muted">Tracking: {order.delivery_reference}</span></> : null}</InfoRow>}
                {order.received_by && <InfoRow label={pickup ? "Collected by" : "Received by"}>{order.received_by}{order.received_at ? <><br /><span className="font-normal text-ink-muted">{formatDateTimeFull(order.received_at)}</span></> : null}</InfoRow>}
                <InfoRow label={pickup ? "Opening Hours" : "Delivery Method"}>{pickup ? store.hours : "Standard Delivery"}</InfoRow>
              </dl>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
