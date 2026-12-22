import { CHANNEL_META, PAYMENT_LABEL, PAYMENT_STATUS_META, formatDateTimeFull, kes, type Channel, type PaymentMethod } from "@/lib/format";
import { getProfile } from "@/lib/auth";
import { addDays, rangeLabel, readPeriod, type Period } from "@/lib/period";
import { GROUP_LABEL, loadSalesBetween, trendBuckets, type Sale } from "@/lib/sales-data";
import { REPORT_CHANNELS, REPORT_METHODS, REPORT_PAY_STATUS, REPORT_TABS, type Cell, type Column, type ReportDoc, type ReportKpi, type ReportParams, type ReportSection, type ReportTab } from "@/lib/report-types";

// The one source of every sales report: the Reports page, its print layout and its CSV, PDF and
// DOCX exports are all made from `loadReport()` with the same URL parameters, so they always show
// the same orders. Cancelled orders and test orders (real-money payment tests included) are left
// out by `loadSalesBetween()`.

export type ReportModel = { tab: ReportTab; period: Period; channel: string; method: string; pay: string; sales: Sale[]; previous: Sale[]; /** The signed-in staff member. */ preparedBy: string };

/** The most orders listed in a PDF or DOCX; the CSV always has every order. */
const DOC_ORDER_ROWS = 300;

const pick = (value: string | undefined, options: [string, string][]) => (options.some(([k]) => k === value) ? value! : "");
const units = (s: Sale) => s.lines.reduce((t, l) => t + l.quantity, 0);
const sum = (sales: Sale[]) => sales.reduce((t, s) => t + s.total, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
const productName = (name: string) => name.split(" – ")[0];

/** Reads the report the URL asks for: the period, the tab and the filters, and its orders from the database. */
export async function loadReport(params: ReportParams): Promise<ReportModel> {
  // Reports open on the last 30 days until dates are chosen.
  const period = readPeriod(params.period || params.from ? params : { period: "30d" });
  const tab = (REPORT_TABS.find((t) => t.key === params.tab)?.key ?? "overview") as ReportTab;
  const channel = pick(params.channel, REPORT_CHANNELS), method = pick(params.method, REPORT_METHODS), pay = pick(params.pay, REPORT_PAY_STATUS);
  // One read covers this period and the equally long one before it (for the changes).
  const before = new Date(`${addDays(period.fromDay, -period.days.length)}T00:00:00+03:00`).toISOString();
  const all = (await loadSalesBetween(before, period.to)).filter((s) =>
    (!channel || s.channel === channel) && (!method || s.payment_method === method) && (!pay || s.payment_status === pay));
  return { tab, period, channel, method, pay, sales: all.filter((s) => s.created_at >= period.from), previous: all.filter((s) => s.created_at < period.from),
    preparedBy: (await getProfile())?.full_name || "Sparkle staff" };
}

function tally<K extends string>(sales: Sale[], key: (s: Sale) => K) {
  const m = new Map<K, { orders: number; units: number; revenue: number }>();
  for (const s of sales) {
    const t = m.get(key(s)) ?? { orders: 0, units: 0, revenue: 0 };
    t.orders += 1; t.units += units(s); t.revenue += s.total;
    m.set(key(s), t);
  }
  return m;
}

/** "2026-12-16 14:05" in Nairobi time: sorts and parses in a spreadsheet. */
const csvTime = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Africa/Nairobi" }).slice(0, 16);

function orderRows(sales: Sale[], csv = false): Cell[][] {
  return sales.map((s) => [csv ? csvTime(s.created_at) : formatDateTimeFull(s.created_at), s.order_number, s.customer_name ?? "Walk-in customer", CHANNEL_META[s.channel]?.label ?? s.channel,
    s.payment_method ? PAYMENT_LABEL[s.payment_method] ?? s.payment_method : "Not paid yet", PAYMENT_STATUS_META[s.payment_status]?.label ?? s.payment_status, units(s), round2(s.total)]);
}
const ORDER_COLUMNS: Column[] = [{ label: "Date", kind: "text" }, { label: "Order No.", kind: "text" }, { label: "Customer", kind: "text" }, { label: "Channel", kind: "text" },
  { label: "Payment", kind: "text" }, { label: "Payment status", kind: "text" }, { label: "Units", kind: "num" }, { label: "Revenue (KES)", kind: "kes" }];

/** Everything the report shows, worked out once from the model's orders. */
function figures({ sales, previous }: ReportModel) {
  const revenue = sum(sales);
  const customers = (list: Sale[]) => new Set(list.filter((s) => s.customer_id).map((s) => s.customer_id)).size;
  const now = { revenue, orders: sales.length, units: sales.reduce((t, s) => t + units(s), 0), average: sales.length ? revenue / sales.length : 0, customers: customers(sales) };
  const prevRevenue = sum(previous);
  const prev = { revenue: prevRevenue, orders: previous.length, units: previous.reduce((t, s) => t + units(s), 0), average: previous.length ? prevRevenue / previous.length : 0, customers: customers(previous) };

  const categories = new Map<string, { units: number; revenue: number }>();
  const products = new Map<string, { category: string; units: number; revenue: number }>();
  for (const s of sales) for (const l of s.lines) {
    const group = GROUP_LABEL[l.group] ?? "Other";
    const c = categories.get(group) ?? { units: 0, revenue: 0 };
    c.units += l.quantity; c.revenue += l.line_total; categories.set(group, c);
    const p = products.get(productName(l.product_name)) ?? { category: group, units: 0, revenue: 0 };
    p.units += l.quantity; p.revenue += l.line_total; products.set(productName(l.product_name), p);
  }
  const lineRevenue = [...categories.values()].reduce((t, c) => t + c.revenue, 0);
  const people = new Map<string, { name: string; orders: number; units: number; revenue: number; last: string }>();
  for (const s of sales) {
    const id = s.customer_id ?? "walk-in";
    const p = people.get(id) ?? { name: s.customer_id ? s.customer_name ?? "Customer" : "Walk-in customers", orders: 0, units: 0, revenue: 0, last: "" };
    p.orders += 1; p.units += units(s); p.revenue += s.total; if (s.created_at > p.last) p.last = s.created_at;
    people.set(id, p);
  }
  const hours = new Map<number, number>();
  for (const s of sales) if (s.channel === "pos") {
    const h = Number(new Date(s.created_at).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Nairobi" })) % 24;
    hours.set(h, (hours.get(h) ?? 0) + s.total);
  }
  return {
    now, prev, revenue, lineRevenue,
    categories: [...categories.entries()].sort((a, b) => b[1].revenue - a[1].revenue),
    products: [...products.entries()].sort((a, b) => b[1].revenue - a[1].revenue),
    people: [...people.values()].sort((a, b) => b.revenue - a.revenue),
    channels: tally(sales, (s) => s.channel), methods: tally(sales, (s) => s.payment_method ?? "unpaid"),
    statuses: tally(sales, (s) => s.payment_status), tiers: tally(sales, (s) => s.tier),
    hours: [...hours.entries()].sort((a, b) => a[0] - b[0]),
  };
}

const methodLabel = (m: string) => (m === "unpaid" ? "Not paid yet" : PAYMENT_LABEL[m as PaymentMethod] ?? m);
const fileSlug = (m: ReportModel) => `sparkle-${REPORT_TABS.find((t) => t.key === m.tab)!.title.toLowerCase().replace(/ report$/, "").replace(/\s+/g, "-")}-${m.period.fromDay}-to-${m.period.toDay}`;

/** The report as the page, print, PDF and DOCX show it. */
export function reportDoc(model: ReportModel): ReportDoc {
  const { tab, period, sales } = model;
  const f = figures(model);
  const change = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
  const kpis: ReportKpi[] = [
    { key: "revenue", label: "Revenue", value: kes(f.now.revenue), change: change(f.now.revenue, f.prev.revenue) },
    { key: "orders", label: "Orders", value: f.now.orders.toLocaleString("en-KE"), change: change(f.now.orders, f.prev.orders) },
    { key: "units", label: "Units sold", value: f.now.units.toLocaleString("en-KE"), change: change(f.now.units, f.prev.units) },
    { key: "average", label: "Average order", value: kes(f.now.average), change: change(f.now.average, f.prev.average) },
    { key: "customers", label: "Unique customers", value: f.now.customers.toLocaleString("en-KE"), change: change(f.now.customers, f.prev.customers) },
  ];

  const { oneDay, weekly, buckets, bucketOf } = trendBuckets(period);
  const byBucket = new Map(buckets.map((b) => [b.key, 0]));
  for (const s of sales) { const k = bucketOf(s.created_at); if (byBucket.has(k)) byBucket.set(k, byBucket.get(k)! + s.total); }
  const trend = { title: oneDay ? "Revenue by hour" : weekly ? "Revenue by week" : "Revenue by day", data: buckets.map((b) => ({ label: b.label, value: round2(byBucket.get(b.key)!) })) };

  const split = <K extends string>(key: string, title: string, first: string, m: Map<K, { orders: number; units: number; revenue: number }>, label: (k: K) => string, order?: K[], note?: string): ReportSection => {
    const keys = order ?? [...m.entries()].sort((a, b) => b[1].revenue - a[1].revenue).map(([k]) => k);
    return {
      key, title, note, bars: 3,
      columns: [{ label: first, kind: "text" }, { label: "Orders", kind: "num" }, { label: "Units", kind: "num" }, { label: "Revenue (KES)", kind: "kes" }, { label: "Share", kind: "pct" }],
      rows: keys.map((k) => { const t = m.get(k) ?? { orders: 0, units: 0, revenue: 0 }; return [label(k), t.orders, t.units, round2(t.revenue), share(t.revenue, f.revenue)]; }),
      total: ["Total", f.now.orders, f.now.units, round2(f.revenue), 100],
    };
  };
  const category: ReportSection = {
    key: "category", title: "Sales by category", bars: 2, donut: true, note: "Product lines only: delivery fees and order discounts are not split by category.",
    columns: [{ label: "Category", kind: "text" }, { label: "Units", kind: "num" }, { label: "Revenue (KES)", kind: "kes" }, { label: "Share", kind: "pct" }],
    rows: f.categories.map(([name, c]) => [name, c.units, round2(c.revenue), share(c.revenue, f.lineRevenue)]),
    total: ["Total", f.now.units, round2(f.lineRevenue), 100],
  };
  const productsTable = (limit?: number): ReportSection => ({
    key: "products", title: limit ? "Top products" : "Products sold", more: limit && f.products.length > limit ? { tab: "products", label: "View all products" } : undefined,
    columns: [{ label: "#", kind: "num" }, { label: "Product", kind: "text" }, { label: "Category", kind: "text" }, { label: "Units", kind: "num" }, { label: "Revenue (KES)", kind: "kes" }, { label: "Share", kind: "pct" }],
    rows: f.products.slice(0, limit).map(([name, p], i) => [i + 1, name, p.category, p.units, round2(p.revenue), share(p.revenue, f.lineRevenue)]),
    total: limit ? undefined : ["", "Total", "", f.now.units, round2(f.lineRevenue), 100], screenRows: 25,
  });
  const channels = split("channel", "Sales by channel", "Channel", f.channels, (c) => CHANNEL_META[c as Channel]?.label ?? c, Object.keys(CHANNEL_META) as Channel[]);
  const methods = split("method", "Payment methods", "Method", f.methods, methodLabel, undefined, "An order paid in parts counts under its first payment's method.");
  const orders: ReportSection = {
    key: "orders", title: "Orders", primary: 1, columns: ORDER_COLUMNS, rows: orderRows(sales.slice(0, DOC_ORDER_ROWS)), hrefs: sales.slice(0, DOC_ORDER_ROWS).map((s) => `/admin/orders/${s.id}`),
    total: ["Total", "", "", "", "", "", f.now.units, round2(f.revenue)], screenRows: 25, of: sales.length > DOC_ORDER_ROWS ? sales.length : undefined,
    note: sales.length > DOC_ORDER_ROWS ? `The latest ${DOC_ORDER_ROWS} of ${sales.length.toLocaleString("en-KE")} orders. The totals cover all of them, and the CSV lists every order.` : undefined,
  };

  const sections: ReportSection[] =
    tab === "overview" ? [category, channels, productsTable(5), methods]
    : tab === "sales" ? [
      { key: "hours", title: "Shop sales by hour", note: "Till sales, Nairobi time.", bars: 1,
        columns: [{ label: "Hour", kind: "text" }, { label: "Revenue (KES)", kind: "kes" }], rows: f.hours.map(([h, v]) => [`${String(h).padStart(2, "0")}:00`, round2(v)]) },
      orders]
    : tab === "products" ? [category, productsTable()]
    : tab === "customers" ? [{
      key: "customers", title: "Customers", note: "Sales with no customer chosen are grouped as walk-in customers.", screenRows: 25,
      columns: [{ label: "Customer", kind: "text" }, { label: "Orders", kind: "num" }, { label: "Units", kind: "num" }, { label: "Revenue (KES)", kind: "kes" }, { label: "Share", kind: "pct" }, { label: "Last order", kind: "text" }],
      rows: f.people.map((p) => [p.name, p.orders, p.units, round2(p.revenue), share(p.revenue, f.revenue), formatDateTimeFull(p.last)]),
      total: ["Total", f.now.orders, f.now.units, round2(f.revenue), 100, ""],
    }]
    : tab === "payments" ? [methods, split("status", "Payment status", "Status", f.statuses, (k) => PAYMENT_STATUS_META[k]?.label ?? k)]
    : [channels, split("tier", "Retail vs wholesale prices", "Price list", f.tiers, (k) => (k === "wholesale" ? "Wholesale" : "Retail"), ["retail", "wholesale"])];

  const filters: [string, string][] = [];
  if (model.channel) filters.push(["Sales channel", CHANNEL_META[model.channel as Channel].label]);
  if (model.method) filters.push(["Payment method", PAYMENT_LABEL[model.method as PaymentMethod]]);
  if (model.pay) filters.push(["Payment status", PAYMENT_STATUS_META[model.pay].label]);

  const range = rangeLabel(period.fromDay, period.toDay);
  const best = f.products[0], top = [...f.channels.entries()].sort((a, b) => b[1].revenue - a[1].revenue)[0];
  const summary = !sales.length
    ? `No sales were recorded for ${range}${filters.length ? " with these filters" : ""}.`
    : `For ${range}, Sparkle recorded ${kes(f.revenue)} in revenue from ${f.now.orders.toLocaleString("en-KE")} order${f.now.orders === 1 ? "" : "s"} and ${f.now.units.toLocaleString("en-KE")} unit${f.now.units === 1 ? "" : "s"} sold, an average of ${kes(f.now.average)} an order.`
      + (kpis[0].change != null ? ` Revenue is ${kpis[0].change >= 0 ? "up" : "down"} ${Math.abs(kpis[0].change)}% on the ${period.days.length} day${period.days.length === 1 ? "" : "s"} before.` : "")
      + (top ? ` ${CHANNEL_META[top[0]]?.label ?? top[0]} was the largest channel (${share(top[1].revenue, f.revenue)}% of revenue).` : "")
      + (best ? ` The best seller was ${best[0]} (${kes(best[1].revenue)}).` : "")
      + " Cancelled and test orders are excluded.";

  return { tab, title: REPORT_TABS.find((t) => t.key === tab)!.title, rangeLabel: range, fromDay: period.fromDay, toDay: period.toDay, generatedAt: new Date().toISOString(),
    days: period.days.length, preparedBy: model.preparedBy,
    filters, summary, kpis, trend: tab === "overview" || tab === "sales" ? trend : null, sections, fileName: fileSlug(model) };
}

/**
 * The report as plain data for a spreadsheet: one row per record, numbers as numbers, no titles or
 * totals. Overview and Sales list every order; the other tabs list their own records.
 */
export function reportCsv(model: ReportModel): { fileName: string; columns: string[]; rows: Cell[][] } {
  const fileName = fileSlug(model);
  if (model.tab === "overview" || model.tab === "sales") return { fileName, columns: ORDER_COLUMNS.map((c) => c.label), rows: orderRows(model.sales, true) };
  const doc = reportDoc(model);
  const main = doc.sections[model.tab === "products" ? 1 : 0];
  return { fileName, columns: main.columns.map((c) => (c.kind === "pct" ? `${c.label} (%)` : c.label)), rows: main.rows };
}
