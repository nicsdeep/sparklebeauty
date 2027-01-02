"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, Loader2, Play } from "lucide-react";
import { ReceiptDialog } from "@/components/receipt-dialog";
import { buttonClass, cx } from "@/components/ui";
import { suspensionForPreview } from "@/lib/receipt-preview";
import { safeAction } from "@/lib/safe-action";

type Shown = Extract<Awaited<ReturnType<typeof suspensionForPreview>>, { ok: true }>["data"];

/**
 * "Preview", with the eye, on a suspended sale (Nicholas, 2027-01-02): opens its slip in the one
 * receipt window, over the page the person is on, so what is in it is seen without resuming it.
 * While it is active, Resume is under Print; Extend and Release stay on the page behind it.
 */
export function SuspensionSlipButton({ reference, className, label = "Preview" }: { reference: string; className?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);

  async function open() {
    setBusy(true); setError(null);
    const res = await safeAction(() => suspensionForPreview(reference));
    setBusy(false);
    if (res.ok) setShown(res.data); else setError(res.error);
  }

  return (
    <>
      <button type="button" onClick={open} disabled={busy} aria-label={`${label} ${reference}`} className={cx("inline-flex items-center gap-1.5 disabled:opacity-60", className)}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Eye className="size-4" aria-hidden />} {label}
      </button>
      {error && <span className="text-sm text-rose-fg" role="alert">{error}</span>}
      {shown && (
        <ReceiptDialog receipt={shown.receipt} store={shown.store} onClose={() => setShown(null)}>
          {shown.active && <Link href={`/admin/pos?resume=${shown.id}`} className={cx(buttonClass({}), "w-full")}><Play className="size-4" aria-hidden /> Resume</Link>}
        </ReceiptDialog>
      )}
    </>
  );
}
