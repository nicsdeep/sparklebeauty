"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { ChevronDown, Filter, Layers, Monitor, SlidersHorizontal, Store, X } from "lucide-react";
import { cx } from "@/components/ui";
import { useDismiss } from "@/components/use-dismiss";
import { keepValues } from "@/lib/safe-action";
import { MAX_PERIOD_DAYS, PERIOD_PRESETS, addDays, todayNairobi, type Period } from "@/lib/period";
import { ORDER_TABS } from "./tabs";

const CHANNELS = [
  { id: "", label: "All Channels", Icon: null },
  { id: "online", label: "Online", Icon: Monitor },
  { id: "pos", label: "POS", Icon: Store },
  { id: "wholesale", label: "Wholesale", Icon: Layers },
] as const;

const chip = (on: boolean) => cx("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
  on ? "bg-brand-600 text-white" : "border border-line bg-white hover:border-brand-200");

/**
 * The Filters button and its panel: order status, channel and dates in one place (a bottom sheet on
 * phones, a dropdown on desktop). Choices apply together and live in the URL, like every admin filter.
 */
export function OrdersFilters({ tab, channel, period }: { tab: string; channel: string; period: Pick<Period, "key" | "fromDay" | "toDay"> | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const today = todayNairobi();

  const [status, setStatus] = useState(tab);
  const [chan, setChan] = useState(channel);
  const [when, setWhen] = useState<string>(period?.key ?? "");
  const [from, setFrom] = useState(period?.fromDay ?? "");
  const [to, setTo] = useState(period?.toDay ?? "");
  const active = (tab !== "all" ? 1 : 0) + (channel ? 1 : 0) + (period ? 1 : 0);
  const chosen = (status !== "all" ? 1 : 0) + (chan ? 1 : 0) + (when ? 1 : 0);

  const reopen = () => {
    setStatus(tab); setChan(channel); setWhen(period?.key ?? ""); setFrom(period?.fromDay ?? ""); setTo(period?.toDay ?? "");
    setOpen((o) => !o);
  };
  const customError = when !== "custom" ? null : !from || !to ? "Choose both dates." : from > to ? "From must be on or before To."
    : to > today ? "To can't be in the future." : addDays(from, MAX_PERIOD_DAYS) <= to ? "Choose up to one year." : null;

  const apply = (s: string, c: string, w: string) => {
    const next = new URLSearchParams(params.toString());
    for (const k of ["tab", "channel", "period", "from", "to", "page", "order"]) next.delete(k);
    if (s !== "all") next.set("tab", s);
    if (c) next.set("channel", c);
    if (w === "custom") { next.set("from", from); next.set("to", to); } else if (w) next.set("period", w);
    setOpen(false);
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  return (
    <div className="relative shrink-0" ref={ref}>
      <button type="button" onClick={reopen} aria-expanded={open} aria-haspopup="dialog" aria-label={`Filters${active ? `, ${active} on` : ""}`}
        className={cx("relative flex h-10 items-center gap-1.5 rounded-full border bg-white px-3 text-sm font-semibold transition hover:border-brand-200 lg:px-3.5",
          open || active ? "border-brand-300 text-brand-700" : "border-line", pending && "opacity-60")}>
        <SlidersHorizontal className="size-[18px] lg:hidden" aria-hidden /><Filter className="hidden size-4 lg:block" aria-hidden />
        <span className="hidden lg:inline">Filters</span>
        {active > 0 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{active}</span>}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-ink/30 sm:hidden" onClick={close} aria-hidden />
          <div role="dialog" aria-label="Filter orders"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl drawer-up sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 sm:rounded-2xl sm:border sm:border-line sm:p-4">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden />
            <div className="mb-4 flex items-center justify-between">
              <p className="flex items-center gap-2 text-lg font-bold"><Filter className="size-5 text-brand-600" aria-hidden /> Filter orders</p>
              <button type="button" onClick={close} aria-label="Close filters" className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-surface"><X className="size-5" /></button>
            </div>

            <form onSubmit={keepValues(() => { if (!customError) apply(status, chan, when); })} className="space-y-5">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Order status</legend>
                <div className="flex flex-wrap gap-2">
                  {ORDER_TABS.map((t) => <button key={t.id} type="button" onClick={() => setStatus(t.id)} aria-pressed={status === t.id} className={chip(status === t.id)}>{t.label}</button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Channel</legend>
                <div className="flex flex-wrap gap-2">
                  {CHANNELS.map(({ id, label, Icon }) => (
                    <button key={id} type="button" onClick={() => setChan(id)} aria-pressed={chan === id} className={chip(chan === id)}>
                      {Icon && <Icon className="size-4" strokeWidth={1.8} aria-hidden />}{label}</button>
                  ))}
                </div>
              </fieldset>
              <div>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold">Date range</span>
                  <span className="relative block">
                    <select value={when} onChange={(e) => setWhen(e.target.value)}
                      className="h-11 w-full appearance-none rounded-xl border border-line bg-white pl-3 pr-9 text-[15px] focus:border-brand-300 focus:outline-none">
                      <option value="">All dates</option>
                      {PERIOD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                      <option value="custom">Custom range…</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
                  </span>
                </label>
                {when === "custom" && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-ink-muted">From</span>
                      <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)}
                        className="h-10 w-full rounded-xl border border-line bg-white px-2 text-sm focus:border-brand-300 focus:outline-none" /></label>
                    <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-ink-muted">To</span>
                      <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)}
                        className="h-10 w-full rounded-xl border border-line bg-white px-2 text-sm focus:border-brand-300 focus:outline-none" /></label>
                  </div>
                )}
                {customError && <p className="mt-2 text-xs text-rose-fg" role="alert">{customError}</p>}
              </div>

              <div className="grid grid-cols-[1fr_2fr] gap-2 border-t border-line pt-4">
                <button type="button" onClick={() => apply("all", "", "")}
                  className="rounded-full border border-brand-300 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">Clear</button>
                <button type="submit" disabled={!!customError}
                  className="rounded-full bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">Apply Filters{chosen ? ` (${chosen})` : ""}</button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
