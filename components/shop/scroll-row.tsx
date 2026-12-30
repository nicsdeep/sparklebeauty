"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * A row of product cards that moves sideways: swipe it on a touch screen, or use the arrows, the
 * keyboard's arrow keys or a trackpad on a computer. Each arrow moves one screen of cards and is
 * shown only while there is more that way. The cards are the shop's own (`product-row`).
 */
export function ScrollRow({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const read = () => setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    read();
    el.addEventListener("scroll", read, { passive: true });
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => { el.removeEventListener("scroll", read); watch.disconnect(); };
  }, []);
  const move = (way: 1 | -1) => row.current?.scrollBy({ left: way * row.current.clientWidth, behavior: "smooth" });
  const arrow = "absolute top-[30%] z-20 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-white text-ink shadow-md transition hover:text-brand-700 desk:grid";

  return (
    <div className="relative">
      <div ref={row} role="group" aria-label={label} tabIndex={0} className="product-grid product-row rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600">
        {children}
      </div>
      {more.left && <button type="button" onClick={() => move(-1)} aria-label={`Earlier ${label}`} className={`${arrow} -left-3`}><ChevronLeft className="size-5" /></button>}
      {more.right && <button type="button" onClick={() => move(1)} aria-label={`More ${label}`} className={`${arrow} -right-3`}><ChevronRight className="size-5" /></button>}
    </div>
  );
}
