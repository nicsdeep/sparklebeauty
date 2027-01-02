"use client";

import { useEffect, type ReactNode } from "react";
import { ReceiptActions } from "@/components/receipt-actions";
import { ReceiptDocument } from "@/components/receipt-document";
import type { ReceiptData } from "@/lib/receipt";
import type { StoreSettings } from "@/lib/store-types";

/**
 * The one receipt window (Nicholas, 2027-01-02): the receipt exactly as it prints, seen before it
 * is printed, with Print, PDF and WhatsApp under it. The POS opens it after a sale; everywhere
 * else "Preview Receipt" opens it (`ReceiptPreviewButton`). It only places `ReceiptDocument` and
 * `ReceiptActions`: the receipt itself is never redrawn here.
 */
export function ReceiptDialog({ receipt, store, heading, phone = "", onClose, children }: {
  receipt: ReceiptData; store: StoreSettings; heading?: ReactNode; phone?: string; onClose: () => void;
  /** Buttons for the last row; the window's own Close button when left out. */
  children?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  return (
    <div data-small-dialog className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4" role="dialog" aria-modal="true" aria-label="Receipt"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="my-auto w-full max-w-sm space-y-4">
        {heading && <p className="no-print flex items-center justify-center gap-2 font-semibold text-white">{heading}</p>}
        <ReceiptDocument receipt={receipt} store={store} />
        {/* Stays at the bottom of the screen while the receipt scrolls, so Print is never out of sight. */}
        <div className="no-print sticky bottom-0 space-y-2 rounded-3xl bg-white p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.18)]">
          <ReceiptActions receipt={receipt} store={store} phone={phone} />
          {children ?? <button type="button" onClick={onClose} className="h-11 w-full rounded-full border border-line font-semibold hover:bg-surface">Close</button>}
        </div>
      </div>
    </div>
  );
}
