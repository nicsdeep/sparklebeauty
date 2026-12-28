import { BackLink } from "@/components/admin/back-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, CreditCard, ExternalLink, Mail, MessageCircle, Package, Phone, Printer, ShoppingBag, Store, Truck, User, Zap } from "lucide-react";
import { Badge, Card, CardBody, CardFooter, CardHeader, CardRow, PaymentBadge, StatusBadge, buttonClass, cx } from "@/components/ui";
import { OrderTimeline, type OrderEvent } from "@/components/order-timeline";
import { OrderActions } from "./order-actions";
import { RefundForm, type RefundLine } from "./refund-form";
import { ReturnDecision } from "./return-decision";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deliveryLabel, formatDateTime, kes, PAYMENT_LABEL, type OrderStatus, type PaymentMethod, channelMeta, RETURN_STATUS_META, type ReturnRequestRow } from "@/lib/format";
import { ETIMS_META, type EtimsStatus } from "@/lib/invoices";
import { getStoreSettings, whatsappHref } from "@/lib/store";

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getStoreSettings();
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders")
    .select("*, tier:pricing_tiers(name, code), order_items(*), payments(method, status, amount, provider_reference, paid_at), order_events(status, note, created_at, by:profiles(full_name)), invoices(id, kind, invoice_number, etims_status), order_refunds(amount, delivery_amount, method, reference, reason, items, created_at), return_requests(id, status, reason, staff_note, items, created_at)")
    .eq("id", id).maybeSingle();
  if (!order) notFound();

  const variantIds = order.order_items.map((i: { variant_id: string }) => i.variant_id).filter(Boolean);
  const { data: levels } = await supabase.from("inventory_levels").select("variant_id, quantity, reserved").in("variant_id", variantIds);
  const stockBy = new Map((levels ?? []).map((l) => [l.variant_id, l]));
  const events = ([...order.order_events] as (OrderEvent & { by: { full_name: string } | null })[]).sort((a, b) => a.created_at.localeCompare(b.created_at));
  // A till sale can be split across methods (e.g. cash and M-Pesa): one payments row each.
  const payments = order.payments as { method: PaymentMethod; status: string; amount: number; provider_reference: string | null; paid_at: string | null }[];
  const address = order.shipping_address as { address_line1?: string; address_line2?: string; city?: string; county?: string; courier?: string } | null;
  const status = order.status as OrderStatus;
  const reserved = ["pending", "confirmed", "paid", "processing", "packed"].includes(status);
  // Refunds so far, and what is left to refund on each line (admins only; refund_order checks again).
  const refunds = ([...order.order_refunds] as { amount: number; delivery_amount: number; method: PaymentMethod; reference: string | null; reason: string; items: { order_item_id: string; quantity: number }[]; created_at: string }[])
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const refundedQty = new Map<string, number>();
  for (const r of refunds) for (const i of r.items) refundedQty.set(i.order_item_id, (refundedQty.get(i.order_item_id) ?? 0) + i.quantity);
  const refundLines: RefundLine[] = (order.order_items as { id: string; variant_id: string | null; product_name: string; sku: string | null; quantity: number; line_total: number; discount_amount: number; tax_amount: number | null }[])
    .map((i) => ({
      id: i.id, name: i.product_name, sku: i.sku, left: i.quantity - (refundedQty.get(i.id) ?? 0), stocked: !!i.variant_id,
      each: (Number(i.line_total) - Number(i.discount_amount) + (order.prices_include_vat ? 0 : Number(i.tax_amount ?? 0))) / i.quantity,
    })).filter((l) => l.left > 0);
  const itemTax = (order.order_items as { tax_amount: number | null }[]).reduce((n, i) => n + Number(i.tax_amount ?? 0), 0);
  const deliveryLeft = Number(order.delivery_amount) > 0 && !refunds.some((r) => Number(r.delivery_amount) > 0)
    ? Number(order.delivery_amount) + (order.prices_include_vat ? 0 : Number(order.tax_amount) - itemTax) : 0;
  const canRefund = (await can("orders.refund")) && ["dispatched", "delivered", "completed"].includes(status)
    && ["paid", "partially_refunded"].includes(order.payment_status) && (refundLines.length > 0 || deliveryLeft > 0);
  const returns = ([...order.return_requests] as ReturnRequestRow[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
  // An approved return fills in the refund form: the units the customer is sending back.
  const approved = returns.find((r) => r.status === "approved");
  const invoices = order.invoices as { id: string; kind: string; invoice_number: string; etims_status: EtimsStatus }[];
  const wa = order.customer_phone && whatsappHref(order.customer_phone, `Hi ${order.customer_name?.split(" ")[0]}, this is Sparkle Beauty about your order ${order.order_number}.`);

  return (
    <div>
      <BackLink fallback="/admin/orders" label="Orders" />
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="flex items-center gap-2.5 text-2xl font-bold"><ShoppingBag className="size-7 text-brand-600" aria-hidden /> Order {order.order_number}</h1>
        {order.is_test && <Badge tone="amber">Test order</Badge>}
        <StatusBadge status={status} />
        <Badge tone={channelMeta(order.channel).tone}>{channelMeta(order.channel).label}</Badge>
        {order.tier?.code === "wholesale" && <Badge tone="info">Wholesale</Badge>}
        <span className="text-ink-muted">{formatDateTime(order.created_at)}</span>
      </div>

      <div className="space-y-4 lg:space-y-5">
        {/* Two rows of two: each pair is one row, so its cards are always the same height. */}
        <CardRow cols="wide">
          <Card>
            <CardHeader icon={User} title="Customer" action={order.customer_id && <Link href={`/admin/customers/${order.customer_id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">Open CRM profile <ExternalLink className="size-4" aria-hidden /></Link>} />
            <CardBody className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-0 sm:divide-x sm:divide-line">
              <div className="sm:pr-5">
                <p className="text-lg font-semibold">{order.customer_name}</p>
                {order.customer_phone && <p className="text-lg">{order.customer_phone}</p>}
                {order.customer_email && <p className="text-ink-muted">{order.customer_email}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {order.customer_phone && <a href={`tel:${order.customer_phone.replace(/\s/g, "")}`} className={buttonClass({ variant: "secondary", size: "sm" })}><Phone className="size-4" /> Call</a>}
                  {wa && <a href={wa} target="_blank" rel="noopener" className={buttonClass({ variant: "secondary", size: "sm" })}><MessageCircle className="size-4" /> WhatsApp</a>}
                  {order.customer_email && <a href={`mailto:${order.customer_email}?subject=Your Sparkle order ${order.order_number}`} className={buttonClass({ variant: "secondary", size: "sm" })}><Mail className="size-4" /> Email</a>}
                </div>
              </div>
              <div className="flex gap-2.5 sm:pl-5">
                {order.delivery_method === "pickup" ? <Store className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden /> : <Truck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />}
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="font-semibold">{order.delivery_method === "pickup" ? "Store pickup" : "Deliver to"}</p>
                    {order.delivery_method === "pickup" ? <p>Shop, {store.address}</p> : address && (
                      <p>{address.address_line1}{address.address_line2 ? `, ${address.address_line2}` : ""}<br />{address.city}{address.county && address.county !== address.city ? `, ${address.county}` : ""}{address.courier && <><br />Courier: <strong>{address.courier}</strong></>}</p>
                    )}
                  </div>
                  {order.delivered_by && <p><span className="text-ink-muted">Carried by</span> {order.delivered_by}{order.delivery_reference ? <> · <span className="font-mono">{order.delivery_reference}</span></> : null}</p>}
                  {order.received_by && <p><span className="text-ink-muted">{order.delivery_method === "pickup" ? "Collected by" : "Received by"}</span> {order.received_by}{order.received_at ? `, ${formatDateTime(order.received_at)}` : ""}</p>}
                  {order.notes && <p className="rounded-lg bg-surface px-3 py-2 text-sm">“{order.notes}”</p>}
                </div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader icon={Zap} title="Next Step" />
            <CardBody>
              <OrderActions orderId={order.id} status={status} paid={order.payment_status === "paid"} canCancel={reserved} delivery={order.delivery_method !== "pickup"} eta={order.estimated_delivery_at}
                carrier={order.delivered_by ?? address?.courier ?? ""} carrierRef={order.delivery_reference ?? ""} />
            </CardBody>
          </Card>
        </CardRow>

        <CardRow cols="wide">
          <Card>
            <CardHeader icon={Package} title="Items" subtitle={reserved ? "Stock is reserved for this order and is deducted when it's dispatched." : status === "cancelled" ? "Reserved stock was released." : status === "refunded" ? "Refunded in full." : "Stock has been deducted."} />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px]">
                  <thead className="bg-brand-50/70 text-sm text-ink-muted"><tr className="border-b border-line">
                  <th className="px-5 py-2.5 font-medium">Product</th><th className="px-3 py-2.5 font-medium">Qty</th><th className="px-3 py-2.5 font-medium">Price</th>
                  <th className="px-3 py-2.5 font-medium">In stock now</th><th className="px-5 py-2.5 text-right font-medium">Total</th></tr></thead>
                <tbody>
                  {order.order_items.map((i: { id: string; variant_id: string; product_name: string; sku: string; quantity: number; unit_price: number; line_total: number }) => {
                    const l = stockBy.get(i.variant_id);
                    return (
                      <tr key={i.id} className="border-b border-line last:border-0">
                        <td className="px-5 py-3">{i.product_name}<span className="block text-xs text-ink-muted">{i.sku}</span></td>
                        <td className="px-3 py-3">{i.quantity}</td>
                        <td className="px-3 py-3">{kes(i.unit_price)}</td>
                        <td className="px-3 py-3 text-sm">{l ? <>{l.quantity - l.reserved} available<span className="block text-ink-muted">{l.quantity} on hand · {l.reserved} reserved</span></> : "-"}</td>
                        <td className="px-5 py-3 text-right font-semibold">{kes(i.line_total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line">
            <dl className="space-y-1 px-5 py-4 text-[15px] sm:ml-auto sm:w-80">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{kes(order.subtotal)}</dd></div>
              {Number(order.discount_amount) > 0 && <div className="flex justify-between text-mint-fg"><dt>Discount</dt><dd>-{kes(order.discount_amount)}</dd></div>}
              <div className="flex justify-between"><dt>Delivery</dt><dd>{deliveryLabel(order.delivery_method, address, Number(order.delivery_amount))}</dd></div>
              {Number(order.tax_amount) > 0 && !order.prices_include_vat && <div className="flex justify-between"><dt>VAT</dt><dd>{kes(order.tax_amount)}</dd></div>}
              <div className="-mx-2 mt-1 flex justify-between rounded-lg bg-brand-50/70 px-2 py-1.5 text-lg font-bold"><dt>Total</dt><dd>{kes(order.total_amount)}</dd></div>
              {Number(order.tax_amount) > 0 && order.prices_include_vat && <div className="flex justify-between text-sm text-ink-muted"><dt>Includes VAT</dt><dd>{kes(order.tax_amount)}</dd></div>}
            </dl>
            </div>
          </Card>
          <Card>
            <CardHeader icon={CreditCard} title="Payment" action={<PaymentBadge status={order.payment_status} />} />
            <CardBody className="gap-1.5">
              <p className="font-semibold">{payments.length > 1 ? "Split payment" : payments[0] ? PAYMENT_LABEL[payments[0].method] : "-"}</p>
              {payments.length ? payments.map((p, i) => (
                <div key={i} className={cx(payments.length > 1 && "border-t border-line pt-1.5")}>
                  <p className={cx("flex justify-between gap-3", payments.length === 1 && "text-xl font-bold")}>{payments.length > 1 && <span>{PAYMENT_LABEL[p.method]}</span>}<span>{kes(p.amount)}</span></p>
                  {p.provider_reference && <p className="text-ink-muted">Ref <span className="font-mono font-semibold text-ink">{p.provider_reference}</span></p>}
                  {p.paid_at && <p className="text-sm text-ink-muted">Paid {formatDateTime(p.paid_at)}</p>}
                </div>
              )) : <p className="text-xl font-bold">{kes(order.total_amount)}</p>}
              {refunds.map((r, i) => (
                <div key={i} className="border-t border-line pt-1.5">
                  <p className="flex justify-between gap-3 font-semibold text-rose-fg"><span>Refunded by {PAYMENT_LABEL[r.method]}</span><span>-{kes(r.amount)}</span></p>
                  <p className="text-sm text-ink-muted">{formatDateTime(r.created_at)} · {r.reason}{r.reference ? <> · Ref <span className="font-mono font-semibold text-ink">{r.reference}</span></> : null}</p>
                </div>
              ))}
            </CardBody>
            {(order.payment_status !== "pending" || invoices.length > 0) && (
              <CardFooter>
                {order.payment_status !== "pending" && <Link href={`/admin/orders/${order.id}/receipt`} className="inline-flex items-center gap-1.5 font-semibold text-brand-700"><Printer className="size-4" /> Print receipt</Link>}
                {invoices.map((inv) => (
                  <span key={inv.id} className="inline-flex flex-wrap items-center gap-2">
                    <Link href={`/admin/invoices/${inv.id}`} className="font-semibold text-brand-700">{inv.kind === "credit_note" ? "Credit note" : "Tax invoice"} {inv.invoice_number}</Link>
                    <Badge tone={ETIMS_META[inv.etims_status].tone}>{ETIMS_META[inv.etims_status].label}</Badge>
                  </span>
                ))}
              </CardFooter>
            )}
          </Card>
        </CardRow>

        {(returns.length > 0 || canRefund) && (
          <CardRow cols={returns.length > 0 && canRefund ? 2 : 1}>
            {returns.length > 0 && (
              <Card>
                <CardHeader title="Returns" subtitle="Asked for by the customer on their order page." />
                <CardBody className="gap-4">
                  {returns.map((r) => (
                    <div key={r.id} className="space-y-2">
                      <p className="flex flex-wrap items-center justify-between gap-2"><Badge tone={RETURN_STATUS_META[r.status].tone}>{RETURN_STATUS_META[r.status].label}</Badge><span className="text-sm text-ink-muted">{formatDateTime(r.created_at)}</span></p>
                      <p>{r.items.map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</p>
                      <p className="text-ink-muted">Reason: {r.reason}</p>
                      {r.staff_note && <p className="text-ink-muted">Reply: {r.staff_note}</p>}
                      {r.status === "requested" && <ReturnDecision returnId={r.id} />}
                      {r.status === "approved" && <p className="rounded-xl bg-surface px-3 py-2 text-sm">Approved. When the items are back, an admin records the refund; that closes this return.</p>}
                    </div>
                  ))}
                </CardBody>
              </Card>
            )}
            {canRefund && (
              <Card>
                <CardHeader title="Refund" subtitle="For goods returned or not received after the order left the shop." />
                <CardBody><RefundForm key={approved?.id ?? "refund"} orderId={order.id} lines={refundLines} deliveryLeft={deliveryLeft} paidWith={payments[0]?.method ?? null}
                  initialQty={approved ? Object.fromEntries(approved.items.map((i) => [i.order_item_id, i.quantity])) : undefined} initialReason={approved ? `Return: ${approved.reason}` : undefined} /></CardBody>
              </Card>
            )}
          </CardRow>
        )}

        <Card>
          <CardHeader icon={Clock} title="Timeline" />
          <div className="p-5"><OrderTimeline status={status} events={events} across pickup={order.delivery_method === "pickup"} /></div>
        </Card>
      </div>
    </div>
  );
}
