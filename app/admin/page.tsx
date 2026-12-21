import Link from "next/link";
import { BarChart3, ChevronRight, ClipboardList, Megaphone, Package, PackagePlus, ShoppingBag, ShoppingCart, TriangleAlert, Trophy, UserPlus, Users, Zap } from "lucide-react";
import { Badge, Card, StatusBadge, cx } from "@/components/ui";
import { BarChart, KpiCard } from "@/components/admin/charts";
import { PeriodPicker } from "@/components/admin/period-picker";
import { ProductImage } from "@/components/shop/product-image";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, kes, startOfTodayNairobi, channelMeta } from "@/lib/format";
import { dayKey, loadSales, loadSalesBetween, loadStock, stockState } from "@/lib/sales-data";
import { dayLabel, rangeLabel, readPeriod, todayNairobi } from "@/lib/period";

export const metadata = { title: "Dashboard" };

const initials = (name: string | null) =>
  (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "WC";

function SectionTitle({ Icon, title, subtitle, action, tone = "text-brand-600" }: { Icon: typeof BarChart3; title: string; subtitle?: string; action?: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4 lg:px-5">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className={cx("mt-0.5 size-5 shrink-0", tone)} strokeWidth={1.8} />
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-tight lg:text-lg">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

const ViewAll = ({ href, label = "View All" }: { href: string; label?: string }) => (
  <Link href={href} className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-brand-700 hover:text-brand-600">{label} <ChevronRight className="size-4" aria-hidden /></Link>
);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const supabase = await createClient();
  // The date picker's period drives Sales trend and Best sellers; the figures on top are "now".
  const period = readPeriod(await searchParams);
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const inLast30 = period.from >= since30;
  const [sales, stock, { data: recent }, { count: customers }, { count: newCustomers }, olderSales] = await Promise.all([
    loadSales(30),
    loadStock(),
    supabase.from("orders").select("id, order_number, customer_name, customer_id, channel, status, total_amount, created_at, order_items(quantity)")
      .eq("is_test", false).order("created_at", { ascending: false }).limit(5),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "customer"),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "customer").gte("created_at", new Date(Date.now() - 90 * 86400000).toISOString()),
    // A period inside the last 30 days is cut from those sales; an older one is read on its own.
    inLast30 ? null : loadSalesBetween(period.from, period.to),
  ]);
  const periodSales = olderSales ?? sales.filter((s) => s.created_at >= period.from && s.created_at < period.to);

  const sum = (xs: typeof sales) => xs.reduce((t, s) => t + s.total, 0);
  const today = startOfTodayNairobi();
  const yesterday = new Date(new Date(today).getTime() - 86400000).toISOString();
  const todays = sales.filter((s) => s.created_at >= today);
  const yesterdays = sales.filter((s) => s.created_at >= yesterday && s.created_at < today);
  const change = sum(yesterdays) > 0 ? ((sum(todays) - sum(yesterdays)) / sum(yesterdays)) * 100 : null;
  const open = sales.filter((s) => ["pending", "confirmed", "paid", "processing", "packed"].includes(s.status));
  const pending = sales.filter((s) => s.status === "pending").length;
  const attention = stock.filter((r) => stockState(r) !== "ok")
    .sort((a, b) => a.available / Math.max(1, a.reorder_level) - b.available / Math.max(1, b.reorder_level));
  const outCount = attention.filter((r) => stockState(r) === "out").length;

  // Sales trend: by hour for one day, by day up to two months, by week beyond.
  const todayDay = todayNairobi();
  const oneDay = period.days.length === 1;
  const weekly = period.days.length > 62;
  const hourOf = (iso: string) => Number(new Date(iso).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Nairobi" })) % 24;
  const buckets = oneDay
    ? [...Array(24)].map((_, h) => ({ key: String(h), label: `${String(h).padStart(2, "0")}:00` }))
    : weekly
      ? period.days.filter((_, i) => i % 7 === 0).map((d) => ({ key: d, label: dayLabel(d, false) }))
      : period.days.map((d) => ({ key: d, label: dayLabel(d, false) }));
  const bucketOf = (iso: string) => {
    if (oneDay) return String(hourOf(iso));
    const d = dayKey(iso);
    if (!weekly) return d;
    const i = period.days.indexOf(d);
    return i < 0 ? d : period.days[i - (i % 7)];
  };
  const byBucket = new Map(buckets.map((b) => [b.key, 0]));
  for (const s of periodSales) { const k = bucketOf(s.created_at); if (byBucket.has(k)) byBucket.set(k, byBucket.get(k)! + s.total); }
  // The current day (or week) is highlighted with its total; an hour-by-hour day highlights nothing.
  const nowBucket = period.toDay === todayDay && !oneDay ? bucketOf(new Date().toISOString()) : null;
  const trend = buckets.map((b) => ({ label: b.label, value: byBucket.get(b.key)!, highlight: b.key === nowBucket }));
  const periodTotal = sum(periodSales);
  const reportDays = ({ "7d": 7, "30d": 30, "90d": 90 } as Record<string, number>)[period.key];

  // Best sellers by product over the period, with each product's photo.
  const best = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const s of periodSales) for (const l of s.lines) {
    const key = l.product_id ?? l.product_name;
    const b = best.get(key) ?? { name: l.product_name.split(" – ")[0], qty: 0, revenue: 0 };
    b.qty += l.quantity; b.revenue += l.line_total;
    best.set(key, b);
  }
  const bestSellers = [...best.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5);
  const ids = [...new Set([...bestSellers.map(([id]) => id), ...attention.slice(0, 4).map((r) => r.product_id)])];
  const { data: photos } = await supabase.from("products").select("id, image_urls, category:categories(slug)").in("id", ids);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const photo = new Map((photos ?? []).map((p: any) => [p.id, { image: p.image_urls?.[0] ?? null, category: p.category?.slug ?? "" }]));

  const actions = [
    { href: "/admin/pos", label: "Create Order", Icon: ShoppingCart },
    { href: "/admin/customers/new", label: "New Customer", Icon: UserPlus },
    { href: "/admin/products/new", label: "Add Product", Icon: PackagePlus },
    { href: "/admin/promotions/new", label: "Create Promotion", Icon: Megaphone },
  ];
  const lowList = attention.slice(0, 4);

  // One screen that answers: what we sold, what needs doing, what is running out, what sells, the
  // latest orders and the next action. Everything else is one click away (Reports, Orders, Inventory).
  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight lg:text-3xl">Dashboard</h1>
          <p className="mt-0.5 text-sm text-ink-muted lg:text-[15px]">Today at Sparkle Beauty &amp; Cosmetics, online and in-store.</p>
        </div>
        <PeriodPicker period={{ key: period.key, label: period.label, fromDay: period.fromDay, toDay: period.toDay }} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:gap-4 xl:grid-cols-4">
        <KpiCard label="Today's sales" value={kes(sum(todays))} Icon={ShoppingBag} tone="brand" trend={change}
          note={{ text: `${todays.length} order${todays.length === 1 ? "" : "s"} today` }} href="/admin/reports" />
        <KpiCard label="Orders to process" value={String(open.length)} Icon={ClipboardList} tone="info"
          note={pending ? { text: `${pending} new`, direction: "up", tone: "mint" } : { text: "No new orders" }} href="/admin/orders?tab=new" />
        <KpiCard label="Customers" value={String(customers ?? 0)} Icon={Users} tone="teal"
          note={{ text: `${newCustomers ?? 0} new in 90 days`, direction: newCustomers ? "up" : undefined, tone: newCustomers ? "mint" : "muted" }} href="/admin/customers" />
        <KpiCard label="Low-stock items" value={String(attention.length)} Icon={Package} tone="amber"
          note={outCount ? { text: `${outCount} out of stock`, direction: "down", tone: "rose" } : { text: "At or below reorder level" }} href="/admin/inventory?filter=low" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:gap-5 min-[1024px]:grid-cols-2 min-[1440px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
        <Card className="min-[1024px]:col-span-2 min-[1440px]:col-span-1">
          <SectionTitle Icon={BarChart3} title={oneDay ? "Sales by hour" : weekly ? "Sales by week" : "Sales trend"}
            subtitle={`${rangeLabel(period.fromDay, period.toDay)} · ${kes(periodTotal)} · ${periodSales.length} order${periodSales.length === 1 ? "" : "s"}`}
            action={<ViewAll href={reportDays ? `/admin/reports?days=${reportDays}` : "/admin/reports"} label="Reports" />} />
          <div className="px-4 pb-4 pt-9 lg:px-5"><BarChart data={trend} height={170} sparseLabels /></div>
        </Card>

        <Card>
          <SectionTitle Icon={Trophy} title="Best sellers" subtitle={period.label} tone="text-amber-fg" action={<ViewAll href={reportDays ? `/admin/reports?days=${reportDays}` : "/admin/reports"} />} />
          {bestSellers.length ? (
            <ol className="p-2 lg:p-3">
              {bestSellers.map(([id, b], i) => {
                const p = photo.get(id);
                return (
                  <li key={id} className={cx("flex items-center gap-3 rounded-xl px-2 py-1.5 text-[15px]", i >= 3 && "hidden min-[1440px]:flex")}>
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
                    <span className="size-10 shrink-0"><ProductImage category={p?.category ?? ""} name={b.name} image={p?.image} size="sm" className="rounded-lg" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{b.name}</span><span className="text-xs text-ink-muted">{b.qty} sold</span></span>
                    <span className="whitespace-nowrap font-bold">{kes(b.revenue)}</span>
                  </li>
                );
              })}
            </ol>
          ) : <p className="p-5 text-sm text-ink-muted">No sales in this period.</p>}
        </Card>

        <Card>
          <SectionTitle Icon={Zap} title="Quick actions" />
          <div className="grid grid-cols-2 gap-2 p-4 lg:p-5 min-[1440px]:grid-cols-1">
            {actions.map(({ href, label, Icon }) => (
              <Link key={href} href={href} className="group flex items-center gap-2 rounded-xl border border-line px-2 py-2.5 text-[13px] font-semibold sm:gap-2.5 sm:px-3 sm:text-sm transition hover:border-brand-200 hover:bg-brand-50">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-50 sm:size-8 text-brand-600 group-hover:bg-white"><Icon className="size-[18px]" strokeWidth={1.8} /></span>
                <span className="min-w-0 flex-1 leading-tight">{label}</span>
                <ChevronRight className="hidden size-4 shrink-0 text-ink-muted min-[1440px]:block" aria-hidden />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:gap-5 min-[1440px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <SectionTitle Icon={ClipboardList} title="Recent orders" action={<ViewAll href="/admin/orders" label="All orders" />} />
          {/* Phones, tablets and small laptops: compact rows, each opening the order. Wide screens: the table. */}
          <ul className="mt-2 divide-y divide-line xl:hidden">
            {(recent ?? []).map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface/60">
                  <span className={cx("grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold", o.customer_id ? "bg-brand-100 text-brand-700" : "bg-surface text-ink-muted")}>
                    {o.customer_id ? initials(o.customer_name) : "WC"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2"><span className="font-bold text-brand-700">{o.order_number}</span>
                      <Badge tone={channelMeta(o.channel).tone} className="px-2 text-[11px]">{channelMeta(o.channel).label}</Badge></span>
                    <span className="block truncate text-sm text-ink-muted">{o.customer_name || "Walk-in customer"}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="whitespace-nowrap font-bold">{kes(o.total_amount)}</span>
                    <StatusBadge status={o.status} />
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <div className="relative mt-3 hidden overflow-x-auto xl:block">
            <table className="w-full text-left text-[15px]">
              <thead className="bg-surface text-sm text-ink-muted"><tr>
                <th className="px-4 py-2.5 font-medium">Order</th><th className="px-2 py-2.5 font-medium">Customer</th><th className="px-2 py-2.5 font-medium">Channel</th>
                <th className="px-2 py-2.5 text-right font-medium">Amount</th><th className="px-2 py-2.5 font-medium">Status</th>
                <th className="px-2 py-2.5 font-medium">Date</th><th className="w-12 px-2 py-2.5"><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {(recent ?? []).map((o) => (
                  <tr key={o.id} className="border-b border-line last:border-0 hover:bg-surface/60">
                    <td className="whitespace-nowrap px-4 py-2.5"><Link href={`/admin/orders/${o.id}`} className="font-bold text-brand-700">{o.order_number}</Link></td>
                    <td className="px-2 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold", o.customer_id ? "bg-brand-100 text-brand-700" : "bg-surface text-ink-muted")}>
                          {o.customer_id ? initials(o.customer_name) : "WC"}</span>
                        <span className="max-w-[9rem] truncate 2xl:max-w-[13rem]" title={o.customer_name ?? undefined}>{o.customer_name || "Walk-in customer"}</span>
                      </span>
                    </td>
                    <td className="px-2 py-2.5"><Badge tone={channelMeta(o.channel).tone}>{channelMeta(o.channel).label}</Badge></td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right font-bold">{kes(o.total_amount)}</td>
                    <td className="px-2 py-2.5"><StatusBadge status={o.status} /></td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-[13px] text-ink-muted">{formatDateTime(o.created_at)}</td>
                    <td className="px-2 py-2.5"><Link href={`/admin/orders/${o.id}`} aria-label={`Open ${o.order_number}`} className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><ChevronRight className="size-5" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!recent?.length && <p className="p-5 text-sm text-ink-muted">No orders yet.</p>}
        </Card>

        <Card>
          <SectionTitle Icon={TriangleAlert} title="Low-stock items" subtitle={attention.length ? `${attention.length} at or below reorder level` : undefined} tone="text-rose-fg"
            action={<ViewAll href="/admin/inventory?filter=low" />} />
          {lowList.length ? (
            <ul className="p-2 lg:p-3">
              {lowList.map((r) => {
                const p = photo.get(r.product_id);
                const out = r.available <= 0;
                return (
                  <li key={r.variant_id}>
                    <Link href="/admin/inventory?filter=low" className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface/60">
                      <span className="size-10 shrink-0"><ProductImage category={p?.category ?? r.category} name={r.product_name} image={p?.image} size="sm" className="rounded-lg" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{r.product_name}</span>
                        {r.variant_name && <span className="block truncate text-xs text-ink-muted">{r.variant_name}</span>}
                      </span>
                      <Badge tone={out ? "rose" : "amber"}>{out ? "Out of stock" : `${r.available} left`}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="p-5 text-sm text-ink-muted">Everything is above its reorder level.</p>}
        </Card>
      </div>
    </div>
  );
}
