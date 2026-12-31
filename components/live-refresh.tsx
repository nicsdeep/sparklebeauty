"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLiveTopic, type LiveStatus } from "@/lib/live";

/** Wait this long for a burst to settle, and never re-read more often than this (CONCURRENCY_DOCTRINE.md section 6). */
const SETTLE_MS = 400;
const MIN_GAP_MS = 3000;

/**
 * Re-renders the current page in place (no browser reload; typed input, the cart, search, filters
 * and scroll position are kept) when the database reports a change: stock and products for the
 * shop, plus orders, payments, suspended sales and customers for staff.
 *  - A burst of changes causes one re-read, and a busy shop at most one every few seconds, with a
 *    little randomness so hundreds of screens don't all ask at the same instant.
 *  - A tab in the background waits, and catches up when it is looked at again.
 *  - After the live connection drops and returns, the page re-reads once: it may have missed changes.
 */
export function LiveRefresh({ staff = false }: { staff?: boolean }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef(0);
  const waiting = useRef(false);

  const refresh = useRef(() => {});
  refresh.current = () => {
    // No internet: asking would fail and reload the whole page. The next change after it returns re-reads.
    if (document.visibilityState !== "visible" || !navigator.onLine) { waiting.current = true; return; }
    if (timer.current) return; // one is already on its way
    const wait = Math.max(SETTLE_MS, last.current + MIN_GAP_MS - Date.now()) + Math.random() * SETTLE_MS;
    timer.current = setTimeout(() => {
      timer.current = null; waiting.current = false; last.current = Date.now();
      router.refresh();
    }, wait);
  };
  const changed = () => refresh.current();

  useEffect(() => {
    const seen = () => { if (document.visibilityState === "visible" && waiting.current) refresh.current(); };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", seen);
    return () => { document.removeEventListener("visibilitychange", seen); window.removeEventListener("online", seen); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const status = useLiveTopic("catalog", changed);
  useCatchUp(status, changed);
  return staff ? <StaffRefresh onChange={changed} /> : null;
}

function StaffRefresh({ onChange }: { onChange: () => void }) {
  const status = useLiveTopic("admin", onChange);
  useCatchUp(status, onChange);
  return null;
}

/** Re-read once when the live connection comes back after a gap. */
function useCatchUp(status: LiveStatus, onReturn: () => void) {
  const dropped = useRef(false);
  useEffect(() => {
    if (status === "offline") dropped.current = true;
    else if (status === "live" && dropped.current) { dropped.current = false; onReturn(); }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
}
