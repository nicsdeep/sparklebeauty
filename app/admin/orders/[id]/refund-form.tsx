"use client";

import { useState, useTransition } from "react";
import { Button, Field, inputClass } from "@/components/ui";
import { refundOrder } from "../../actions";
import { kes, PAYMENT_LABEL, type PaymentMethod } from "@/lib/format";
import { keepValues, safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";

export type RefundLine = {
  id: string; name: string; sku: string | null;
  /** Units not refunded yet. */
  left: number;
  /** What the customer paid for one unit, after discounts and with VAT. */
  each: number;
  /** A product that is still in the catalogue can go back on the shelf. */
  stocked: boolean;
};

const METHODS: PaymentMethod[] = ["mpesa", "cash", "card", "bank_transfer", "other"];

/** Admin: refund some or all of an order that has left the shop. The database works out the money. */
export function RefundForm({ orderId, lines, deliveryLeft, paidWith, initialQty, initialReason }: {
  orderId: string; lines: RefundLine[]; deliveryLeft: number; paidWith: PaymentMethod | null;
  /** From an approved return: the units coming back, and why. The form then starts open. */
  initialQty?: Record<string, number>; initialReason?: string;
}) {
  const [open, setOpen] = useState(!!initialQty);
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(lines.map((l) => [l.id, Math.min(l.left, initialQty?.[l.id] ?? 0)])));
  const [restock, setRestock] = useState<Record<string, boolean>>({});
  const [delivery, setDelivery] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>(paidWith ?? "mpesa");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState(initialReason ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // An estimate for the button; the refund itself is the database's figure.
  const estimate = lines.reduce((n, l) => n + (qty[l.id] ?? 0) * l.each, 0) + (delivery ? deliveryLeft : 0);

  if (!open) return <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>Refund</Button>;

  const submit = () => start(async () => {
    setError(null);
    const items = lines.filter((l) => (qty[l.id] ?? 0) > 0).map((l) => ({ order_item_id: l.id, quantity: qty[l.id], restock: l.stocked && (restock[l.id] ?? true) }));
    const res = await safeAction(() => refundOrder(orderId, { items, delivery, method, reference, reason }));
    if (!res.ok) setError(res.error ?? "Failed");
    else { notify("Refund recorded."); setOpen(false); setQty({}); setRestock({}); setDelivery(false); setReference(""); setReason(""); }
  });

  return (
    <form className="space-y-3" onSubmit={keepValues(submit)}>
      <p className="text-sm text-ink-muted">Choose what is being refunded. A credit note is issued for exactly that.</p>
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.id} className="rounded-xl border border-line p-3">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`refund-${l.id}`} className="min-w-0 flex-1 text-[15px]">{l.name}<span className="block text-sm text-ink-muted">{l.left} left to refund · {kes(l.each)} each</span></label>
              <div className="w-20 shrink-0">
                <input id={`refund-${l.id}`} type="number" inputMode="numeric" min={0} max={l.left} className={`${inputClass} text-center`}
                  value={qty[l.id] ?? 0} onChange={(e) => setQty({ ...qty, [l.id]: Math.max(0, Math.min(l.left, Math.floor(Number(e.target.value) || 0))) })} />
              </div>
            </div>
            {l.stocked && (qty[l.id] ?? 0) > 0 && (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-brand-600" checked={restock[l.id] ?? true} onChange={(e) => setRestock({ ...restock, [l.id]: e.target.checked })} />
                Put back in stock (untick if damaged or used)
              </label>
            )}
          </li>
        ))}
      </ul>
      {deliveryLeft > 0 && (
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" className="size-4 accent-brand-600" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} />
          Refund the delivery fee ({kes(deliveryLeft)})
        </label>
      )}
      <Field label="Money returned by">
        <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
        </select>
      </Field>
      <Field label={method === "mpesa" ? "M-Pesa code of the money sent back" : "Reference (optional)"} hint={method === "mpesa" ? "Send the money first, then enter its code." : undefined}>
        <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} required={method === "mpesa"} />
      </Field>
      <Field label="Reason">
        <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="e.g. Wrong shade delivered" />
      </Field>
      {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="danger" className="flex-1" disabled={pending || estimate <= 0}>{pending ? "Refunding…" : `Refund ${kes(estimate)}`}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
      </div>
    </form>
  );
}
