"use client";

import { useState, useTransition } from "react";
import { Button, Field, inputClass } from "@/components/ui";
import { requestReturn } from "../../actions";
import { keepValues, safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";

/** The customer asks to return items from a delivered order; staff then approve or decline it. */
export function ReturnRequest({ orderId, lines }: { orderId: string; lines: { id: string; name: string; left: number }[] }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const chosen = lines.filter((l) => (qty[l.id] ?? 0) > 0);

  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Request a return</Button>;

  const submit = () => start(async () => {
    setError(null);
    const res = await safeAction(() => requestReturn(orderId, chosen.map((l) => ({ order_item_id: l.id, quantity: qty[l.id] })), reason));
    if (!res.ok) setError(res.error ?? "Failed"); else notify("Return requested. We will answer soon.");
  });

  return (
    <form className="mt-3 space-y-3" onSubmit={keepValues(submit)}>
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
            <label htmlFor={`return-${l.id}`} className="min-w-0 flex-1 text-[15px]">{l.name}<span className="block text-sm text-ink-muted">You bought {l.left}</span></label>
            <div className="w-20 shrink-0">
              <input id={`return-${l.id}`} type="number" inputMode="numeric" min={0} max={l.left} className={`${inputClass} text-center`}
                value={qty[l.id] ?? 0} onChange={(e) => setQty({ ...qty, [l.id]: Math.max(0, Math.min(l.left, Math.floor(Number(e.target.value) || 0))) })} />
            </div>
          </li>
        ))}
      </ul>
      <Field label="Why are you returning them?">
        <textarea className={inputClass} rows={3} maxLength={500} required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The shade is different from the one I ordered" />
      </Field>
      {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || chosen.length === 0}>{pending ? "Sending…" : "Send return request"}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
      </div>
    </form>
  );
}
