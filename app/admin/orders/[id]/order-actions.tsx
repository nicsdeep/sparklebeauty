"use client";

import { useState, useTransition } from "react";
import { Button, Field, inputClass } from "@/components/ui";
import { advanceOrder, cancelOrder, setDeliveryDetails, setDeliveryEstimate } from "../../actions";
import { nextAction, type OrderStatus } from "@/lib/format";
// The estimate is entered and shown in Nairobi time, whatever the device's timezone.
import { fromNairobiInput, toNairobiInput } from "@/lib/nairobi-time";
import { safeAction } from "@/lib/safe-action";
import { useCan } from "@/components/admin/perms";

export function OrderActions({ orderId, status, paid, canCancel: cancellable, delivery, eta, carrier, carrierRef }: {
  orderId: string; status: OrderStatus; canCancel: boolean;
  /** Already paid (at checkout or by staff): the confirm and payment steps are skipped. */
  paid: boolean;
  /** Delivered by rider (not collected at the shop). */
  delivery: boolean;
  /** Estimated delivery shown on the customer's tracking page. */
  eta: string | null;
  /** Who carries the delivery, if already recorded; otherwise the courier the customer asked for. */
  carrier: string;
  carrierRef: string;
}) {
  const [note, setNote] = useState("");
  const [estimate, setEstimate] = useState(toNairobiInput(eta));
  const [deliveredBy, setDeliveredBy] = useState(carrier);
  const [reference, setReference] = useState(carrierRef);
  const [receivedBy, setReceivedBy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isTest, setIsTest] = useState(false);
  const [pending, start] = useTransition();
  // Only what this person may do is shown (the database refuses the rest either way).
  const can = useCan();
  const mayFulfil = can("orders.fulfil");
  const canCancel = cancellable && can("orders.cancel");
  const label = mayFulfil ? nextAction(status, paid) : null;
  // Set when dispatching, and can be corrected while the rider is out.
  const showEstimate = mayFulfil && delivery && (status === "packed" || status === "dispatched");
  const estimateIso = estimate ? fromNairobiInput(estimate) : null;
  const estimateChanged = estimateIso !== (eta ? new Date(eta).toISOString() : null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await safeAction(fn);
      if (!res.ok) setError(res.error ?? "Failed");
      else { setNote(""); setReceivedBy(""); setConfirmCancel(false); }
    });

  // Proof of delivery: who carries it is recorded on dispatch, who received it on delivery (the database checks too).
  const askCarrier = mayFulfil && delivery && status === "packed";
  const askReceiver = mayFulfil && status === "dispatched";

  const advance = async () => {
    if (askCarrier && !deliveredBy.trim()) return { ok: false, error: "Enter the rider or courier taking this order." };
    if (askReceiver && !receivedBy.trim()) return { ok: false, error: delivery ? "Enter who received the order." : "Enter who collected the order." };
    if (askCarrier || askReceiver) {
      const res = await setDeliveryDetails(orderId, askCarrier ? { deliveredBy, reference } : { receivedBy });
      if (!res.ok) return res;
    }
    if (showEstimate && estimateChanged) {
      const res = await setDeliveryEstimate(orderId, estimateIso);
      if (!res.ok) return res;
    }
    return advanceOrder(orderId, note);
  };

  if (!label && !canCancel) {
    const more = !mayFulfil ? nextAction(status, paid) : cancellable ? "Cancel" : null;
    return <p className="text-ink-muted">{more ? "The next step on this order is for a manager." : `No further actions. This order is ${status === "completed" ? "complete" : status}.`}</p>;
  }

  return (
    // The fields sit at the top of the card and the buttons at its bottom edge.
    <div className="@container flex flex-1 flex-col gap-3">
      {/* Two fields across where the card is wide enough, so a long form doesn't stretch the row. */}
      <div className="grid items-start gap-3 @md:grid-cols-2">
      {showEstimate && (
        <Field label="Estimated delivery (Nairobi time)" hint="Shown to the customer on their tracking page.">
          <div className="flex gap-2">
            <input type="datetime-local" className={inputClass} value={estimate} onChange={(e) => setEstimate(e.target.value)} />
            {status === "dispatched" && (
              <Button variant="secondary" disabled={pending || !estimateChanged} onClick={() => run(() => setDeliveryEstimate(orderId, estimateIso))}>Save</Button>
            )}
          </div>
        </Field>
      )}
      {askCarrier && (
        <>
          <Field label="Rider or courier" hint="The rider's name, or the courier company.">
            <input className={inputClass} value={deliveredBy} onChange={(e) => setDeliveredBy(e.target.value)} placeholder="e.g. James (rider)" />
          </Field>
          <Field label="Waybill or tracking number (optional)">
            <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
        </>
      )}
      {askReceiver && (
        <Field label={delivery ? "Received by" : "Collected by"} hint="The name of the person who took the order.">
          <input className={inputClass} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} placeholder="e.g. Mary Wanjiru" />
        </Field>
      )}
      {label && (
        // The note fills the row when it would otherwise sit alone in it.
        <div className={(Number(showEstimate) + (askCarrier ? 2 : 0) + Number(askReceiver)) % 2 === 0 ? "@md:col-span-2" : undefined}>
          <Field label="Note (optional)">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
      </div>
      <div className="mt-auto space-y-3">
      {label && (
        <Button size="lg" className="w-full" disabled={pending} onClick={() => run(advance)}>
          {pending ? "Updating…" : label}
        </Button>
      )}
      {canCancel && !confirmCancel && <Button variant="danger" className="w-full" disabled={pending} onClick={() => setConfirmCancel(true)}>Cancel Order</Button>}
      {confirmCancel && (
        <div className="space-y-2 rounded-xl bg-rose-bg p-3">
          <p className="text-sm text-rose-fg">Cancel this order? Reserved stock goes back on sale{status === "pending" ? "" : " and any payment is marked refunded"}.</p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={isTest} onChange={(e) => setIsTest(e.target.checked)} />
            <span>This was a test order <span className="block text-ink-muted">The customer isn&apos;t notified, and it&apos;s left out of order lists.</span></span>
          </label>
          <div className="flex gap-2">
            <Button variant="danger" size="sm" disabled={pending} onClick={() => run(() => cancelOrder(orderId, note || (isTest ? "Test order" : "Cancelled by staff"), isTest))}>Yes, Cancel Order</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmCancel(false)}>Keep Order</Button>
          </div>
        </div>
      )}
      {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
      </div>
    </div>
  );
}
