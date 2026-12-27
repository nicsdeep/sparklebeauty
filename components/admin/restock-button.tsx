"use client";

import { useState, useTransition } from "react";
import { Truck } from "lucide-react";
import { Button } from "@/components/ui";
import { adjustStock } from "@/app/admin/actions";
import { useCan } from "@/components/admin/perms";
import { safeAction } from "@/lib/safe-action";

/** Receive or remove stock for one variant. Used on the inventory page and by the restock suggestions. */
export function RestockButton({ variantId, suggested, label }: { variantId: string; suggested?: number; label?: string }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(String(suggested ?? 10));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const can = useCan();

  function save(sign: 1 | -1) {
    start(async () => {
      const res = await safeAction(() => adjustStock(variantId, sign * Number(qty), sign > 0 ? "Stock received" : "Stock count correction"));
      setMsg(res.ok ? `Saved. ${res.data.quantity} on hand.` : res.error);
      if (res.ok) setOpen(false);
    });
  }

  if (!can("inventory.adjust")) return null;
  if (!open) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {suggested
          ? <Button size="sm" className="whitespace-nowrap" onClick={() => { setOpen(true); setMsg(null); }}><Truck className="size-4" aria-hidden /> {label}</Button>
          : <button onClick={() => { setOpen(true); setMsg(null); }} className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold hover:bg-surface">{label ?? "Adjust"}</button>}
        {msg && <span className="text-sm text-mint-fg">{msg}</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))} className="h-9 w-20 rounded-lg border border-line px-2 text-right" inputMode="numeric" aria-label="Quantity" autoFocus />
      <Button size="sm" disabled={pending || !Number(qty)} onClick={() => save(1)}>{pending ? "Saving…" : `Receive +${qty || 0}`}</Button>
      {!suggested && <Button size="sm" variant="ghost" disabled={pending || !Number(qty)} onClick={() => save(-1)}>Remove</Button>}
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      {msg && <span className="text-sm text-rose-fg">{msg}</span>}
    </span>
  );
}
