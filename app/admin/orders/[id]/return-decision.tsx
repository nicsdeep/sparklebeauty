"use client";

import { useState, useTransition } from "react";
import { Button, inputClass } from "@/components/ui";
import { decideReturn } from "../../actions";
import { useCan } from "@/components/admin/perms";
import { safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";

/** Staff approve or decline a customer's return request. Declining needs a reason the customer will see. */
export function ReturnDecision({ returnId }: { returnId: string }) {
  const can = useCan();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const decide = (approve: boolean) => start(async () => {
    setError(null);
    if (!approve && !note.trim()) return setError("Say why the return is declined; the customer sees it.");
    const res = await safeAction(() => decideReturn(returnId, approve, note));
    if (!res.ok) setError(res.error ?? "Failed"); else notify(approve ? "Return approved." : "Return declined.");
  });
  if (!can("orders.returns")) return <p className="rounded-xl bg-surface px-3 py-2 text-sm">Waiting for a manager to approve or decline.</p>;
  return (
    <div className="space-y-2">
      <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Message to the customer" placeholder="Message to the customer (needed to decline)" />
      <div className="flex gap-2">
        <Button className="flex-1" disabled={pending} onClick={() => decide(true)}>Approve</Button>
        <Button variant="danger" className="flex-1" disabled={pending} onClick={() => decide(false)}>Decline</Button>
      </div>
      {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
    </div>
  );
}
