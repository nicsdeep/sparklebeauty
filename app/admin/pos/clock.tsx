"use client";

import { useEffect, useState } from "react";

/**
 * The POS's date and time, in Nairobi time, ticking every second (Nicholas, 2026-12-31). It keeps
 * its own timer so the rest of the POS is not drawn again each second. It appears once the page
 * runs in the browser, because the server's clock and language differ from the cashier's.
 */
export function PosClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);
  if (!now) return null;
  const zone = { timeZone: "Africa/Nairobi" } as const;
  return (
    <time dateTime={now.toISOString()} aria-label="Date and time" className="flex flex-col items-end whitespace-nowrap leading-tight max-sm:hidden">
      <span className="text-sm font-bold text-ink">{now.toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric", ...zone })}</span>
      <span className="font-display text-2xl font-bold tabular-nums text-brand-700">{now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, ...zone })}</span>
    </time>
  );
}
