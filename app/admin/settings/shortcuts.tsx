"use client";

import { ChevronRight, FileText, type LucideIcon, Share2, Store, Tag, Truck, Users } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { shop: Store, users: Users, delivery: Truck, tax: FileText, prices: Tag, channels: Share2 };

export type Shortcut = { id: string; title: string; note: string };

/** Jumps to a section of the Settings page, opening it first if it is closed. */
export function openSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (el instanceof HTMLDetailsElement) el.open = true;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function Shortcuts({ items }: { items: Shortcut[] }) {
  return (
    <nav aria-label="Settings sections" className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 2xl:grid-cols-6">
      {items.map((s) => {
        const Icon = ICONS[s.id];
        return (
          <a key={s.id} href={`#${s.id}`} onClick={(e) => { e.preventDefault(); openSection(s.id); }}
            className="flex items-center gap-2.5 rounded-2xl border border-line bg-white p-2.5 transition hover:border-brand-200 sm:gap-3 sm:p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 sm:size-10"><Icon className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold leading-tight">{s.title}</span>
              <span className="block truncate text-xs text-ink-muted">{s.note}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-ink-muted max-sm:hidden" aria-hidden />
          </a>
        );
      })}
    </nav>
  );
}
