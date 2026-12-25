"use client";

import { useEffect, useState } from "react";

const EVERY = 250; // milliseconds between looks
const FOR = 10_000; // how long to keep looking after the last click or key

/**
 * Keeps a view switch from hanging (tabs, filters, search, page numbers on the same admin page).
 * The React inside Next.js 15.5 can miss the signal that a page's data has finished arriving,
 * and then waits for ever with the old view on screen; any later update makes it look again.
 * So for a few seconds after each click or key this renders nothing, again and again, which is
 * that update. Remove it once Next.js is upgraded past the fault (docs/PROJECT_STATE.md, Known issues).
 */
export function NavNudge() {
  const [, setTick] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    let until = 0;
    const stop = () => { if (timer) clearInterval(timer); timer = null; };
    const nudge = () => {
      until = Date.now() + FOR;
      timer ??= setInterval(() => { if (Date.now() > until) stop(); else setTick((t) => t + 1); }, EVERY);
    };
    const events = ["click", "input", "keyup"];
    events.forEach((e) => document.addEventListener(e, nudge, true));
    return () => { stop(); events.forEach((e) => document.removeEventListener(e, nudge, true)); };
  }, []);
  return null;
}
