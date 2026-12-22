import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import { kes } from "@/lib/format";
import { cx } from "@/components/ui";

/** KES in short form for chart axes: 0, 50K, 1.2M. */
const short = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : String(Math.round(v)));

/** A round axis maximum (1, 2 or 5 × 10ⁿ steps) so gridlines land on tidy values. */
function niceMax(max: number) {
  const step = 10 ** Math.floor(Math.log10(Math.max(1, max / 3)));
  const unit = [1, 2, 5, 10].map((m) => m * step).find((u) => u * 3 >= max) ?? step * 10;
  return unit * 3;
}

/**
 * Vertical bar chart (no chart library) with a KES axis and gridlines. The highlighted bar
 * (e.g. today) is solid pink with a callout; the others are a soft pink gradient.
 */
/** `sparseLabels` shows every other date at all widths, for a chart in a narrow card. */
export function BarChart({ data, height = 190, sparseLabels = false }: { data: { label: string; value: number; highlight?: boolean }[]; height?: number; sparseLabels?: boolean }) {
  const top = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const ticks = [3, 2, 1, 0].map((i) => (top / 3) * i);
  // Up to ~14 date labels on wide screens, half that on phones.
  const step = Math.ceil(data.length / 14);
  // Many bars (a year by week) need hairline gaps, or the gaps leave the bars no width.
  const gap = data.length > 31 ? "gap-px" : "gap-1.5 sm:gap-2.5";
  return (
    <div className="flex gap-3">
      <div className="flex flex-col justify-between pb-6 text-right text-[11px] text-ink-muted" style={{ height: height + 24 }} aria-hidden>
        {ticks.map((t) => <span key={t} className="-translate-y-1/2 leading-none">{t ? `KES ${short(t)}` : "0"}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height }}>
          {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${100 - (t / top) * 100}%` }} aria-hidden />)}
          <div className={cx("relative flex h-full items-end", gap)} role="img" aria-label="Sales chart">
            {data.map((d) => (
              <div key={d.label} className="group relative flex h-full flex-1 flex-col justify-end">
                {d.highlight && (
                  <span className="absolute right-0 z-10 whitespace-nowrap rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] leading-tight shadow-sm"
                    style={{ bottom: `calc(${Math.max(2, (d.value / top) * 100)}% + 8px)` }}>
                    <span className="block text-ink-muted">{d.label}</span>
                    <span className="flex items-center gap-1 font-bold"><span className="size-1.5 rounded-full bg-brand-600" />{kes(d.value)}</span>
                  </span>
                )}
                <div className={cx("w-full rounded-t-md transition-colors", d.highlight ? "bg-brand-600" : "bg-gradient-to-t from-brand-200 to-brand-300/80 group-hover:from-brand-300 group-hover:to-brand-500")}
                  style={{ height: `${Math.max(2, (d.value / top) * 100)}%` }} />
                {!d.highlight && (
                  <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-white group-hover:block">
                    {kes(d.value)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
        {/* The end labels line up with the chart's edges, and no label can reach past them (even a hidden one would widen the page). */}
        <div className={cx("mt-2 flex overflow-hidden", gap)}>
          {data.map((d, i) => (
            <span key={d.label} className={cx("min-w-0 flex-1 whitespace-nowrap text-center text-[11px] text-ink-muted", i === 0 && "text-left", i === data.length - 1 && "text-right",
              (i / step) % 2 === 1 && (sparseLabels ? "invisible" : "max-sm:invisible"), i % step !== 0 && "invisible")}>{d.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

const SPLIT_COLOURS = ["bg-brand-600", "bg-logo-blue/70", "bg-teal-fg"];

/** Share of a total split into 2–3 parts, e.g. Online / POS / Wholesale. */
export function SplitBar({ parts }: { parts: { label: string; value: number }[] }) {
  const total = parts.reduce((t, p) => t + p.value, 0) || 1;
  const pct = parts.map((p) => Math.round((p.value / total) * 100));
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-surface">
        {parts.map((p, i) => <div key={p.label} className={SPLIT_COLOURS[i]} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </div>
      <div className={cx("mt-3 grid gap-3 text-sm", parts.length > 2 ? "grid-cols-3" : "grid-cols-2")}>
        {parts.map((p, i) => (
          <div key={p.label}><span className={cx("mr-1.5 inline-block size-2.5 rounded-full", SPLIT_COLOURS[i])} />{p.label}<p className="font-semibold">{kes(p.value)} · {pct[i]}%</p></div>
        ))}
      </div>
    </div>
  );
}

/**
 * Shares of one whole as a donut, with the total in the middle and a legend of each part's share
 * and amount. Parts come largest first; `colours` are hex values (the PDF draws the same ones).
 */
export function Donut({ parts, colours, caption }: { parts: { label: string; value: number }[]; colours: string[]; caption: string }) {
  const total = parts.reduce((t, p) => t + p.value, 0);
  const R = 42, C = 2 * Math.PI * R;
  let before = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${caption}: ${parts.map((p) => `${p.label} ${total ? Math.round((p.value / total) * 1000) / 10 : 0}%`).join(", ")}`}>
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="13" className="stroke-surface" />
          {total > 0 && parts.map((p, i) => {
            const len = (p.value / total) * C, offset = -before;
            before += len;
            return <circle key={p.label} cx="50" cy="50" r={R} fill="none" strokeWidth="13" stroke={colours[i % colours.length]} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={offset} />;
          })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <span className="text-sm font-bold leading-tight tabular-nums">{kes(total)}</span>
          <span className="text-xs text-ink-muted">{caption}</span>
        </div>
      </div>
      <ul className="min-w-44 flex-1 space-y-2.5 text-sm">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colours[i % colours.length] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium">{p.label}</span>
            <span className="tabular-nums text-ink-muted">{total ? Math.round((p.value / total) * 1000) / 10 : 0}%</span>
            <span className="w-28 text-right font-semibold tabular-nums">{kes(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars for rankings (categories, payment methods…). */
export function HBars({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between text-sm"><span className="font-medium">{r.label}</span><span className="font-semibold">{r.note ?? kes(r.value)}</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

type KpiTone = "brand" | "info" | "teal" | "amber";
const KPI_TONE: Record<KpiTone, string> = {
  brand: "bg-brand-50 text-brand-600",
  info: "bg-info-bg text-info-fg",
  teal: "bg-teal-bg text-teal-fg",
  amber: "bg-amber-bg text-amber-fg",
};

/** Dashboard stat card: coloured icon tile, value, and a trend or note line underneath. */
export function KpiCard({ label, value, Icon, tone, note, trend, href }: {
  label: string;
  value: string;
  Icon: LucideIcon;
  tone: KpiTone;
  note?: { text: string; direction?: "up" | "down"; tone?: "mint" | "rose" | "brand" | "muted" };
  /** Change against a comparison period, e.g. +12 for 12% up. */
  trend?: number | null;
  href?: string;
}) {
  const noteColour = { mint: "text-mint-fg", rose: "text-rose-fg", brand: "text-brand-700", muted: "text-ink-muted" }[note?.tone ?? "muted"];
  const body = (
    <div className="relative flex h-full items-start gap-4 rounded-2xl border border-line bg-white p-3 transition hover:border-brand-200 hover:shadow-sm sm:p-4 xl:p-5">
      {/* Phones: a small icon in the corner so the label gets the card's full width (2 × 2 grid). */}
      <span className={cx("absolute right-3 top-3 grid size-7 shrink-0 place-items-center rounded-lg sm:static sm:size-12 sm:rounded-2xl", KPI_TONE[tone])}><Icon className="size-4 sm:size-6" strokeWidth={1.6} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1 pr-8 sm:pr-0">
          <p className="truncate text-xs font-medium leading-snug text-ink-muted sm:text-sm">{label}</p>
          {trend != null && Number.isFinite(trend) ? (
            <span className={cx("rounded-full px-2 py-0.5 text-xs font-bold", trend >= 0 ? "bg-mint-bg text-mint-fg" : "bg-rose-bg text-rose-fg")}
              title="Compared with yesterday">{trend >= 0 ? "↑" : "↓"} {Math.abs(Math.round(trend))}%</span>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-xl font-extrabold leading-tight tracking-tight sm:mt-1 sm:text-[1.6rem] xl:text-[1.75rem]">{value}</p>
        {note && (
          <p className={cx("mt-0.5 flex items-center gap-1 text-xs font-medium leading-snug sm:mt-1 sm:text-sm", noteColour)}>
            {note.direction === "up" && <ArrowUp className="size-3.5 shrink-0" />}{note.direction === "down" && <ArrowDown className="size-3.5 shrink-0" />}{note.text}
          </p>
        )}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

/** A compact summary card: the figure, what it is, and a short note. Use inside StatGrid. */
export function Stat({ label, value, note, change, tone, icon: Icon, iconTone = "bg-brand-50 text-brand-600", href }: {
  label: string; value: string; note?: string; tone?: "amber" | "rose"; icon?: LucideIcon; iconTone?: string; href?: string;
  /** Percent change on the comparison period (e.g. 12.5 for 12.5% up), shown before the note. */
  change?: number | null;
}) {
  const body = (
    <div className={cx("flex h-full items-center gap-3 rounded-2xl border border-line bg-white p-3 sm:p-4", href && "transition hover:border-brand-200")}>
      {Icon && <span data-stat-icon className={cx("grid size-10 shrink-0 place-items-center rounded-xl", iconTone)}><Icon className="size-5" /></span>}
      <div className="min-w-0">
        <p data-stat-value className={cx("truncate text-xl font-bold leading-tight tabular-nums sm:text-2xl", tone === "amber" && "text-amber-fg", tone === "rose" && "text-rose-fg")}>{value}</p>
        <p className="text-sm leading-tight">{label}</p>
        {(note || change != null) && (
          <p className="line-clamp-2 text-xs text-ink-muted">
            {change != null && <span className={cx("mr-1 inline-flex items-center gap-0.5 font-semibold", change >= 0 ? "text-mint-fg" : "text-rose-fg")}>
              {change >= 0 ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}{change >= 0 ? "+" : "-"}{Math.abs(change)}%</span>}
            {note}
          </p>
        )}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/** Summary cards: 2 across on phones, `cols` across on desktops. Five cards are laid out so a figure in the millions fits: the first spans the row on phones, they sit 3 + 2 on tablets and laptops, and 5 across (without icons) on wide screens. */
export function StatGrid({ cols = 4, children }: { cols?: 3 | 4 | 5; children: ReactNode }) {
  return <div className={cx("grid grid-cols-2 gap-2.5 sm:gap-3", cols === 3 ? "lg:grid-cols-3" : cols === 5 ? "max-md:[&>*:first-child]:col-span-2 md:grid-cols-6 md:[&>*]:col-span-2 md:[&>*:nth-child(n+4)]:col-span-3 2xl:grid-cols-5 2xl:[&>*]:col-span-1! max-xl:[&_[data-stat-icon]]:hidden 2xl:[&_[data-stat-icon]]:hidden max-xl:[&_[data-stat-value]]:text-xl 2xl:[&_[data-stat-value]]:text-xl print:[&_[data-stat-value]]:text-lg" : "lg:grid-cols-4")}>{children}</div>;
}
