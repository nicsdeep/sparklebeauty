"use client";

import { useState } from "react";
import { Eye, Loader2 } from "lucide-react";
import { ReceiptDialog } from "@/components/receipt-dialog";
import { cx } from "@/components/ui";
import type { ReceiptData } from "@/lib/receipt";
import { receiptForPreview } from "@/lib/receipt-preview";
import { safeAction } from "@/lib/safe-action";
import type { StoreSettings } from "@/lib/store-types";

/**
 * "Preview Receipt", with the eye (Nicholas, 2027-01-02): opens the receipt on top of the page the
 * person is on, exactly as it will print, and Print is inside it. The one way to a receipt from a
 * sale, an order or a list; nothing prints before it has been seen.
 */
export function ReceiptPreviewButton({ orderId, className, label = "Preview Receipt" }: { orderId: string; className?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<{ receipt: ReceiptData; store: StoreSettings } | null>(null);

  async function open() {
    setBusy(true); setError(null);
    const res = await safeAction(() => receiptForPreview(orderId));
    setBusy(false);
    if (res.ok) setShown(res.data); else setError(res.error);
  }

  return (
    <>
      <button type="button" onClick={open} disabled={busy} className={cx("inline-flex items-center gap-1.5 disabled:opacity-60", className)}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Eye className="size-4" aria-hidden />} {label}
      </button>
      {error && <span className="text-sm text-rose-fg" role="alert">{error}</span>}
      {shown && <ReceiptDialog receipt={shown.receipt} store={shown.store} onClose={() => setShown(null)} />}
    </>
  );
}
