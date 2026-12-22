import { CHANNEL_META, PAYMENT_LABEL, PAYMENT_STATUS_META, type Channel, type PaymentMethod } from "@/lib/format";

// The shape of a sales report, shared by the server (lib/report.ts builds it) and the browser (the
// Reports page's controls and the PDF and DOCX writers). Browser-safe: no database code here.

export const REPORT_TABS = [
  { key: "overview", label: "Overview", title: "Sales Overview" },
  { key: "sales", label: "Sales", title: "Sales Report" },
  { key: "products", label: "Products", title: "Product Sales Report" },
  { key: "customers", label: "Customers", title: "Customer Sales Report" },
  { key: "payments", label: "Payments", title: "Payments Report" },
  { key: "channels", label: "Channels", title: "Sales Channels Report" },
] as const;
export type ReportTab = (typeof REPORT_TABS)[number]["key"];

export const REPORT_CHANNELS: [string, string][] = (Object.keys(CHANNEL_META) as Channel[]).map((c) => [c, CHANNEL_META[c].label]);
export const REPORT_METHODS: [string, string][] = (Object.keys(PAYMENT_LABEL) as PaymentMethod[]).map((m) => [m, PAYMENT_LABEL[m]]);
export const REPORT_PAY_STATUS: [string, string][] = Object.entries(PAYMENT_STATUS_META).map(([k, v]) => [k, v.label]);

export type ReportParams = { tab?: string; period?: string; from?: string; to?: string; channel?: string; method?: string; pay?: string };

export type Cell = string | number;
/** `kes` and `num` are numbers (right-aligned); `pct` is a share of the total, 0–100. */
export type Column = { label: string; kind: "text" | "kes" | "num" | "pct" };
export type ReportSection = {
  key: string; title: string; note?: string; columns: Column[]; rows: Cell[][];
  /** The column that names a row (the first text column unless set). */
  primary?: number;
  /** A link for each row on screen (an order's page). */
  hrefs?: string[];
  /** The totals row, where one makes sense. */
  total?: Cell[];
  /** Draw the rows as bars of this column (rankings and splits). */
  bars?: number;
  /** Draw those rows as a donut instead where there is room (the Overview and the PDF): shares of one whole. */
  donut?: boolean;
  /** How many rows the screen shows before "all in the export"; print and the exports show every row. */
  screenRows?: number;
  /** The tab that holds the full version of a shortened table. */
  more?: { tab: ReportTab; label: string };
  /** Set when the table was cut for the PDF and DOCX: how many records there are in all. */
  of?: number;
};
/** Donut slice colours, largest first: Sparkle pinks, then the logo blue, teal and grey. Shared by the page and the PDF. */
export const DONUT_COLOURS = ["#d0237a", "#ec7fb5", "#f6c3dd", "#0aa8f2", "#0f6e66", "#9b9398"];

export type ReportKpi = { key: string; label: string; value: string; /** Percent change on the period before; null when that had nothing to compare. */ change: number | null };
export type ReportDoc = {
  tab: ReportTab; title: string; rangeLabel: string; fromDay: string; toDay: string; generatedAt: string;
  /** How many days the period covers, and the staff member who made the report (for the PDF). */
  days: number; preparedBy: string;
  /** The filters in force, as label and value ("Sales channel", "Online"). Empty when there are none. */
  filters: [string, string][];
  summary: string;
  kpis: ReportKpi[];
  trend: { title: string; data: { label: string; value: number }[] } | null;
  sections: ReportSection[];
  /** File name without extension, e.g. sparkle-sales-overview-2026-12-16-to-2026-12-22. */
  fileName: string;
};
