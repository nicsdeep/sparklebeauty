import Link from "next/link";
import { Banknote, BarChart3, ChevronRight, Package, ReceiptText, ShoppingCart, Users } from "lucide-react";
import { Card, CardHeader, PageHeader, cx } from "@/components/ui";
import { ViewTabs } from "@/components/admin/rows";
import { BarChart, Donut, HBars, Stat, StatGrid } from "@/components/admin/charts";
import { PeriodPicker } from "@/components/admin/period-picker";
import { loadReport, reportDoc } from "@/lib/report";
import { DONUT_COLOURS, REPORT_TABS, type Cell, type Column, type ReportParams, type ReportSection } from "@/lib/report-types";
import { formatDateTimeFull, kes } from "@/lib/format";
import { ExportMenu, ReportFilters } from "./report-controls";
import { ReportInsight } from "./report-insight";

export const metadata = { title: "Reports" };
// The "In plain words" summary (summariseReport) waits for OpenAI.
export const maxDuration = 60;

const KPI_ICON = {
  revenue: { icon: Banknote, tone: "bg-mint-bg text-mint-fg" }, orders: { icon: ShoppingCart, tone: undefined }, units: { icon: Package, tone: undefined },
  average: { icon: ReceiptText, tone: "bg-info-bg text-info-fg" }, customers: { icon: Users, tone: "bg-info-bg text-info-fg" },
} as const;

const show = (v: Cell, c: Column) => (typeof v !== "number" ? v : c.kind === "kes" ? v.toLocaleString("en-KE", { maximumFractionDigits: 2 }) : c.kind === "pct" ? `${v}%` : v.toLocaleString("en-KE"));

/**
 * Sales reports. The dates, tab and filters are in the URL; `loadReport()` reads them, and the same
 * report feeds this page, its print layout and the CSV, PDF and DOCX exports (lib/report.ts).
 */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<ReportParams> }) {
  const params = await searchParams;
  const model = await loadReport(params);
  const doc = reportDoc(model);
  const tabHref = (tab: string) => {
    const q = new URLSearchParams(Object.entries(params).filter(([k, v]) => k !== "tab" && typeof v === "string") as [string, string][]);
    if (tab !== "overview") q.set("tab", tab);
    return `/admin/reports${q.size ? `?${q}` : ""}`;
  };
  const section = (key: string) => doc.sections.find((s) => s.key === key);
  const overview = doc.tab === "overview";
  const trend = doc.trend && (
    <Card className="print:break-inside-avoid">
      <CardHeader title={doc.trend.title} />
      <div className="p-4 pt-9 sm:p-5 sm:pt-10"><BarChart data={doc.trend.data} height={overview ? 170 : 200} sparseLabels={overview} /></div>
    </Card>
  );

  return (
    <div className="report-print space-y-4 lg:space-y-5">
      {/* Print only: the report's own heading instead of the admin's header and controls. */}
      <div className="hidden items-center gap-4 border-b-2 border-brand-600 pb-3 print:flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/sparkle-logo.svg" alt="Sparkle Beauty and Cosmetics" width={1466} height={1073} className="h-16 w-auto" />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold">{doc.title}</p>
          <p className="text-sm">{doc.rangeLabel}{doc.filters.map(([l, v]) => ` · ${l}: ${v}`).join("")}</p>
        </div>
        <p className="text-right text-xs text-ink-muted">Generated<br />{formatDateTimeFull(doc.generatedAt)}</p>
      </div>

      <div className="no-print space-y-4 lg:space-y-5">
        <PageHeader icon={BarChart3} title="Reports" subtitle="Sales across the website and the shop. Cancelled and test orders are excluded."
          action={<><PeriodPicker period={model.period} className="max-sm:w-full [&>button]:w-full [&>button]:justify-between" /><ExportMenu doc={doc} /></>} />
        <ReportFilters />
        <ViewTabs label="Report type" current={doc.tab} tabs={REPORT_TABS.map((t) => ({ key: t.key, label: t.label, href: tabHref(t.key) }))} />
      </div>

      <StatGrid cols={5}>
        {doc.kpis.map((k) => (
          <Stat key={k.key} icon={KPI_ICON[k.key as keyof typeof KPI_ICON].icon} iconTone={KPI_ICON[k.key as keyof typeof KPI_ICON].tone} label={k.label} value={k.value}
            change={k.change} note={k.change != null ? "vs period before" : undefined} />
        ))}
      </StatGrid>

      <ReportInsight />

      {overview ? (
        <>
          <div className="grid gap-4 lg:gap-5 xl:grid-cols-[1.5fr_1fr_1fr] print:grid-cols-1">
            {trend}
            <Bars section={section("category")!} />
            <Bars section={section("channel")!} />
          </div>
          <div className="grid gap-4 lg:gap-5 xl:grid-cols-[2fr_1fr] print:grid-cols-1">
            <Table section={section("products")!} moreHref={tabHref("products")} />
            <Bars section={section("method")!} />
          </div>
        </>
      ) : (
        <>
          {trend}
          {doc.sections.map((s) => (s.key === "hours" ? <Bars key={s.key} section={s} /> : <Table key={s.key} section={s} />))}
        </>
      )}

      <p className="hidden border-t border-line pt-2 text-center text-xs text-ink-muted print:block">Sparkle Beauty and Cosmetics · {doc.title} · {doc.rangeLabel}</p>
    </div>
  );
}

/** A ranking or split drawn as bars (or a donut, for shares of one whole): each row's figure and its share. */
function Bars({ section: s }: { section: ReportSection }) {
  const pct = s.columns.findIndex((c) => c.kind === "pct");
  return (
    <Card className="print:break-inside-avoid">
      <CardHeader title={s.title} />
      <div className="p-4 sm:p-5">
        {!s.rows.length ? <p className="py-6 text-center text-sm text-ink-muted">No sales in this period.</p>
          : s.donut ? <Donut caption="Product sales" colours={DONUT_COLOURS} parts={s.rows.map((r) => ({ label: String(r[0]), value: Number(r[s.bars!]) }))} />
          : <HBars rows={s.rows.map((r) => ({ label: String(r[0]), value: Number(r[s.bars!]), note: `${kes(Number(r[s.bars!]))}${pct >= 0 ? ` · ${r[pct]}%` : ""}` }))} />}
        {s.note && <p className="mt-3 text-xs text-ink-muted">{s.note}</p>}
      </div>
    </Card>
  );
}

/**
 * A report table: compact rows on phones and tablets, the table on desktops and in print. The
 * screen shows the first `screenRows`; print shows every row.
 */
function Table({ section: s, moreHref }: { section: ReportSection; moreHref?: string }) {
  const limit = s.screenRows ?? s.rows.length;
  const primary = s.primary ?? s.columns.findIndex((c) => c.kind === "text");
  const money = s.columns.findIndex((c) => c.kind === "kes");
  const right = (c: Column) => c.kind !== "text";
  return (
    <Card className="overflow-hidden">
      <CardHeader title={s.title} subtitle={s.note}
        action={s.more && moreHref && <Link href={moreHref} className="no-print inline-flex items-center gap-0.5 text-sm font-semibold text-brand-700 hover:underline">{s.more.label}<ChevronRight className="size-4" aria-hidden /></Link>} />
      {!s.rows.length ? <p className="px-5 py-10 text-center text-sm text-ink-muted">No sales in this period.</p> : (
        <>
          <ul className="divide-y divide-line lg:hidden print:hidden">
            {s.rows.slice(0, limit).map((r, i) => {
              const body = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold [overflow-wrap:anywhere]">{r[primary]}</span>
                    <span className="block text-sm text-ink-muted">{s.columns.map((c, j) => (j === primary || j === money || c.label === "#" || r[j] === "" ? null
                      : c.kind === "text" ? String(r[j]) : c.kind === "pct" ? `${r[j]}% share` : `${show(r[j], c)} ${r[j] === 1 ? c.label.toLowerCase().replace(/s$/, "") : c.label.toLowerCase()}`)).filter(Boolean).join(" · ")}</span>
                  </span>
                  {money >= 0 && <span className="whitespace-nowrap font-bold tabular-nums">{kes(Number(r[money]))}</span>}
                  {s.hrefs && <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />}
                </>
              );
              return <li key={i}>{s.hrefs ? <Link href={s.hrefs[i]} className="flex items-center gap-3 px-4 py-3">{body}</Link> : <div className="flex items-center gap-3 px-4 py-3">{body}</div>}</li>;
            })}
          </ul>
          <div className="overflow-x-auto max-lg:hidden print:block">
            <table className="w-full text-left text-[15px] print:text-xs">
              <thead className="bg-surface text-sm text-ink-muted print:text-xs"><tr>
                {s.columns.map((c) => <th key={c.label} className={cx("px-4 py-3 font-medium print:px-2 print:py-1.5", right(c) && "text-right")}>{c.label}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-line">
                {s.rows.map((r, i) => (
                  <tr key={i} className={cx("print:break-inside-avoid", i >= limit && "hidden print:table-row")}>
                    {r.map((v, j) => (
                      <td key={j} className={cx("px-4 py-2.5 print:px-2 print:py-1", right(s.columns[j]) && "text-right tabular-nums", s.columns[j].kind === "kes" && "font-semibold", s.columns[j].kind === "text" && j !== primary && "text-sm print:text-xs")}>
                        {j === primary && s.hrefs ? <Link href={s.hrefs[i]} className="font-semibold text-brand-700 hover:underline">{v}</Link> : show(v, s.columns[j])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {s.total && (
                <tfoot><tr className="border-t-2 border-line bg-surface/60 font-bold">
                  {s.total.map((v, j) => <td key={j} className={cx("px-4 py-2.5 print:px-2 print:py-1", right(s.columns[j]) && "text-right tabular-nums")}>{show(v, s.columns[j])}</td>)}
                </tr></tfoot>
              )}
            </table>
          </div>
          {s.total && money >= 0 && (
            <p className="flex items-center justify-between border-t-2 border-line bg-surface/60 px-4 py-3 font-bold lg:hidden print:hidden">Total <span className="tabular-nums">{kes(Number(s.total[money]))}</span></p>
          )}
          {s.rows.length > limit && <p className="no-print border-t border-line px-4 py-3 text-sm text-ink-muted">Showing the first {limit} of {(s.of ?? s.rows.length).toLocaleString("en-KE")}. Print or export for the full list.</p>}
        </>
      )}
    </Card>
  );
}
