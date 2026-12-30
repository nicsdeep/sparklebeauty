"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { cx } from "@/components/ui";

type SparkleAi = { open: boolean; setOpen: (open: boolean) => void };
const Context = createContext<SparkleAi | null>(null);

/** Holds whether the Sparkle AI chat is open, so the buttons beside every search box can open it. Present only when the assistant is switched on. */
export function SparkleAiProvider({ on, children }: { on: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return on ? <Context.Provider value={value}>{children}</Context.Provider> : <>{children}</>;
}

/** Null where the assistant is off, and outside the shop (Admin's search). */
export const useSparkleAi = () => useContext(Context);

/**
 * "Sparkle AI", beside every search box in the shop (Nicholas, 2026-12-31): search for a product,
 * or ask a question. `icon` is the small round one in the phone header.
 */
export function SparkleAiButton({ icon, className }: { icon?: boolean; className?: string }) {
  const ai = useSparkleAi();
  if (!ai) return null;
  return (
    <button type="button" onClick={() => ai.setOpen(true)} aria-haspopup="dialog" aria-label={icon ? "Sparkle AI" : undefined}
      className={cx(icon ? "rounded-full p-2.5 text-brand-600 hover:bg-surface"
        : "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-brand-600 bg-white px-4 font-bold text-brand-700 transition hover:bg-brand-50", className)}>
      <Sparkles className="size-5" aria-hidden />{!icon && "Sparkle AI"}
    </button>
  );
}
