"use client";

import { useEffect, useState } from "react";
import { CircleCheck, X } from "lucide-react";
import { onNotice } from "@/lib/notify";

/** Shows each success sent with `notify()` for a few seconds, at the top of the screen. */
export function Notices() {
  const [notice, setNotice] = useState<{ text: string; n: number } | null>(null);
  useEffect(() => onNotice((text) => setNotice((was) => ({ text, n: (was?.n ?? 0) + 1 }))), []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-3 z-[70] flex justify-center px-3">
      {notice && (
        <div key={notice.n} className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border border-mint-fg/25 bg-mint-bg py-2.5 pl-3.5 pr-2 text-[15px] font-bold text-mint-fg shadow-lg">
          <CircleCheck className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0">{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-white/60"><X className="size-4" aria-hidden /></button>
        </div>
      )}
    </div>
  );
}
