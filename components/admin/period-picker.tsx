"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { Calendar, Check, ChevronDown } from "lucide-react";
import { cx } from "@/components/ui";
import { useDismiss } from "@/components/use-dismiss";
import { keepValues } from "@/lib/safe-action";
import { MAX_PERIOD_DAYS, PERIOD_PRESETS, addDays, todayNairobi, type Period } from "@/lib/period";

type Chosen = Pick<Period, "key" | "label" | "fromDay" | "toDay">;

/**
 * Date picker (dashboard, Orders): presets or a custom From–To. The choice lives in the URL
 * (`?period=` or `?from=&to=`), so refresh, links and Back keep it, and the server reads it.
 * With `allLabel` there is also an option for no date limit (a null `period`), and changing the
 * dates starts a paged list again from page 1.
 */
export function PeriodPicker({ period, allLabel, className }: { period: Chosen | null; allLabel?: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const today = todayNairobi();
  const [from, setFrom] = useState(period?.fromDay ?? "");
  const [to, setTo] = useState(period?.toDay ?? "");
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);

  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const k of ["period", "from", "to", "page"]) next.delete(k);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v);
    setOpen(false);
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  const tooLong = from && to && from <= to && addDays(from, MAX_PERIOD_DAYS) <= to;
  const error = !from || !to ? "Choose both dates." : from > to ? "From must be on or before To." : to > today ? "To can't be in the future." : tooLong ? "Choose up to one year." : null;

  return (
    <div className={cx("relative", className)} ref={ref}>
      <button type="button" onClick={() => { setOpen((o) => !o); setFrom(period?.fromDay ?? ""); setTo(period?.toDay ?? ""); }} aria-expanded={open} aria-haspopup="dialog"
        className={cx("flex items-center gap-2 rounded-xl border bg-white px-3.5 py-2 text-sm transition hover:border-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300",
          open ? "border-brand-300" : "border-line", pending && "opacity-60")}>
        <Calendar className="size-4 text-ink-muted" aria-hidden />
        <span className="truncate font-medium">{period?.label ?? allLabel}</span>
        <ChevronDown className={cx("size-4 text-ink-muted transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose dates"
          className="absolute left-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-white shadow-lg sm:left-auto sm:right-0">
          <ul className="grid grid-cols-2 gap-1 p-2">
            {allLabel && (
              <li className="col-span-2">
                <button type="button" onClick={() => go({})} aria-pressed={!period}
                  className={cx("flex w-full items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-left text-sm", !period ? "bg-brand-50 font-semibold text-brand-700" : "hover:bg-surface")}>
                  {allLabel}{!period && <Check className="size-4 shrink-0" aria-hidden />}
                </button>
              </li>
            )}
            {PERIOD_PRESETS.map((p) => {
              const on = period?.key === p.key;
              return (
                <li key={p.key}>
                  <button type="button" onClick={() => go({ period: p.key })} aria-pressed={on}
                    className={cx("flex w-full items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-left text-sm", on ? "bg-brand-50 font-semibold text-brand-700" : "hover:bg-surface")}>
                    {p.label}{on && <Check className="size-4 shrink-0" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          <form className="border-t border-line p-3" onSubmit={keepValues(() => { if (!error) go({ from, to }); })}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">Custom range</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-ink-muted">From</span>
                <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)}
                  className="h-10 w-full rounded-xl border border-line bg-white px-2 text-sm focus:border-brand-300 focus:outline-none" /></label>
              <label className="block min-w-0"><span className="mb-1 block text-xs font-medium text-ink-muted">To</span>
                <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)}
                  className="h-10 w-full rounded-xl border border-line bg-white px-2 text-sm focus:border-brand-300 focus:outline-none" /></label>
            </div>
            {error && (from !== (period?.fromDay ?? "") || to !== (period?.toDay ?? "")) && <p className="mt-2 text-xs text-rose-fg" role="alert">{error}</p>}
            <button type="submit" disabled={!!error}
              className="mt-3 w-full rounded-xl bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">Apply</button>
          </form>
        </div>
      )}
    </div>
  );
}
