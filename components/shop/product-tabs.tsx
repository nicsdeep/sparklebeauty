"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "@/components/ui";

export type ProductTab = { id: string; label: string; content: ReactNode };

/**
 * The product page's information (About this product, How to use, Ingredients, … Reviews): tabs on
 * tablets and computers; on phones a list of sections that open in place, the first one open. Each
 * section's content is rendered once; which layout shows is decided by the screen width (CSS).
 */
export function ProductTabs({ tabs }: { tabs: ProductTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const [open, setOpen] = useState<Set<string>>(() => new Set(tabs[0] ? [tabs[0].id] : []));
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  // A link to /product/<slug>#reviews (e.g. "Rate this item" on an order) opens that section and scrolls to it.
  useEffect(() => {
    const show = () => {
      const id = window.location.hash.slice(1);
      if (!tabs.some((t) => t.id === id)) return;
      setActive(id);
      setOpen((o) => new Set(o).add(id));
      const target = window.matchMedia("(min-width: 640px)").matches ? refs.current[id]?.closest("section") : document.getElementById(`section-${id}`);
      target?.scrollIntoView({ block: "start" });
    };
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, [tabs]);

  function onKey(e: KeyboardEvent, i: number) {
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (next === null) return;
    const tab = tabs[(next + tabs.length) % tabs.length];
    setActive(tab.id);
    refs.current[tab.id]?.focus();
  }
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="h-full sm:rounded-3xl sm:border sm:border-line sm:bg-white">
      <div className="flex overflow-x-auto border-b border-line px-2 max-sm:hidden sm:px-4" role="tablist" aria-label="Product information">
        {tabs.map((t, i) => (
          <button key={t.id} ref={(el) => { refs.current[t.id] = el; }} type="button" role="tab" id={`tab-${t.id}`}
            aria-selected={active === t.id} aria-controls={`panel-${t.id}`} tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)} onKeyDown={(e) => onKey(e, i)}
            className={cx("-mb-px shrink-0 border-b-[3px] px-4 py-4 text-[15px] font-semibold transition-colors sm:px-5",
              active === t.id ? "border-brand-600 text-brand-700" : "border-transparent text-ink-muted hover:text-ink")}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="space-y-2.5 sm:space-y-0">
        {tabs.map((t) => (
          <div key={t.id} id={`section-${t.id}`} className="scroll-mt-28 max-sm:rounded-2xl max-sm:border max-sm:border-line max-sm:bg-white">
            {/* Phones: each section opens in place. */}
            <button type="button" onClick={() => toggle(t.id)} aria-expanded={open.has(t.id)} aria-controls={`panel-${t.id}`}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-[16px] font-semibold sm:hidden">
              {t.label}
              <ChevronDown className={cx("size-5 shrink-0 text-brand-600 transition-transform", open.has(t.id) && "rotate-180")} aria-hidden />
            </button>
            <div id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`}
              className={cx("px-4 pb-4 sm:p-7", open.has(t.id) ? "max-sm:block" : "max-sm:hidden", active === t.id ? "sm:block" : "sm:hidden")}>
              {t.content}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
