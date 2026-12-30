"use client";

import { useEffect, useRef, useState } from "react";
import { safeAction } from "@/lib/safe-action";
import { suggestProductNames } from "../actions";

type Match = { id: string; name: string; category: string };

/**
 * Under the product name: up to ten names already in the catalogue that match what is being typed.
 * Choosing one puts it in the box to finish or change; typing on is never blocked.
 */
export function NameSuggest({ typed, exceptId, onPick }: { typed: string; exceptId?: string; onPick: (name: string) => void }) {
  const [matches, setMatches] = useState<Match[]>([]);
  // The name just chosen (or loaded with the product) is not looked up again.
  const settled = useRef(typed);

  useEffect(() => {
    const q = typed.trim();
    if (q.length < 2 || typed === settled.current) { setMatches([]); return; }
    let stale = false;
    const wait = setTimeout(async () => {
      const res = await safeAction(() => suggestProductNames(q, exceptId));
      if (!stale) setMatches(res.ok ? res.data : []);
    }, 250);
    return () => { stale = true; clearTimeout(wait); };
  }, [typed, exceptId]);

  if (!matches.length) return null;
  const same = matches.some((m) => m.name.trim().toLowerCase() === typed.trim().toLowerCase());
  return (
    <div className="mt-1.5 rounded-xl border border-line bg-white p-1.5" role="group" aria-label="Names already in the shop">
      <p className="px-2 pb-1 pt-0.5 text-xs text-ink-muted">
        {same ? "A product with this name is already in the shop." : "Already in the shop. Choose one to start from it, or keep typing."}
      </p>
      <ul>
        {matches.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => { settled.current = m.name; setMatches([]); onPick(m.name); }}
              className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-[15px] hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
              <span className="min-w-0 truncate font-medium">{m.name}</span>
              <span className="shrink-0 text-xs text-ink-muted">{m.category}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
