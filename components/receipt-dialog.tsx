"use client";

import { useEffect, type ReactNode } from "react";
import { Printer, X } from "lucide-react";
import { ReceiptActions } from "@/components/receipt-actions";
import { ReceiptDocument } from "@/components/receipt-document";
import { Button } from "@/components/ui";
import type { ReceiptData } from "@/lib/receipt";
import type { StoreSettings } from "@/lib/store-types";

/**
 * The one receipt window (Nicholas, 2027-01-02): the receipt exactly as it prints, seen before it
 * is printed, with Print, Download and WhatsApp at its top, joined to it. The POS opens it after a sale; everywhere
 * else "Preview Receipt" opens it (`ReceiptPreviewButton`). It only places `ReceiptDocument` and
 * `ReceiptActions`: the receipt itself is never redrawn here.
 */
export function ReceiptDialog({ receipt, store, heading, phone = "", onClose, children }: {
  receipt: ReceiptData; store: StoreSettings; heading?: ReactNode; phone?: string; onClose: () => void;
  /** Extra buttons under the receipt's own (the POS's New Sale). */
  children?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  return (
    <div data-small-dialog className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4" role="dialog" aria-modal="true" aria-label={receipt.held ? "Suspended sale" : "Receipt"}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {/* One piece (Nicholas, 2027-01-02): what can be done with the receipt sits at its top, joined to it,
          so Print is on the first screen; none of it is printed, downloaded or shared. */}
      <div className="my-auto w-full max-w-sm">
        <div className="no-print relative z-10 mx-auto -mb-2 w-full max-w-[320px] space-y-3 rounded-t-2xl border-b border-dashed border-line bg-white px-5 pb-4 pt-3">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-bold">{heading ?? (receipt.held ? "Suspended sale preview" : "Receipt preview")}</p>
            <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-surface"><X className="size-5" aria-hidden /></button>
          </div>
          {/* A suspended sale's slip is only printed: it is not a receipt, so it is not downloaded or sent as one. */}
          {receipt.held
            ? <Button variant="secondary" className="no-print w-full gap-1.5" onClick={() => window.print()}><Printer className="size-4 shrink-0" aria-hidden /> Print</Button>
            : <ReceiptActions receipt={receipt} store={store} phone={phone} />}
          {children}
        </div>
        <ReceiptDocument receipt={receipt} store={store} />
      </div>
    </div>
  );
}
