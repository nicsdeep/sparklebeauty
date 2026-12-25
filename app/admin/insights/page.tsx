import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, ChevronRight, Info, Lightbulb, type LucideIcon, Megaphone, Package, PackageMinus, PackageX, Store, TrendingUp, Users } from "lucide-react";
import { ButtonLink, EmptyState, PageHeader, SuggestionCard, cx } from "@/components/ui";
import { Stat, StatGrid } from "@/components/admin/charts";
import { ViewTabs } from "@/components/admin/rows";
import { RestockButton } from "@/components/admin/restock-button";
import { ProductImage } from "@/components/shop/product-image";
import { createClient } from "@/lib/supabase/server";
import { loadSales, loadStock } from "@/lib/sales-data";
import { customerAdvice, customerInsights, promotionSuggestions, salesInsights, stockAdvice, stockInsights, stockUrgency, type SalesInsight } from "@/lib/insights";

export const metadata = { title: "Suggestions" };

type View = "all" | "stock" | "sales" | "customers";
const VIEWS: { key: View; label: string; icon: LucideIcon }[] = [
  { key: "all", label: "All", icon: Lightbulb },
  { key: "stock", label: "Stock and Restock", icon: Package },
  { key: "sales", label: "Sales Opportunities", icon: TrendingUp },
  { key: "customers", label: "Customer Insights", icon: Users },
];
const hrefOf = (view: View) => (view === "all" ? "/admin/insights" : `/admin/insights?view=${view}`);
/** Shown per section on the All view; the rest is behind View all. A full view shows up to FULL. */
const TOP = 3;
const FULL = 30;
const INSIGHT: Record<SalesInsight["key"], { icon: LucideIcon; href: string; action: string }> = {
  weekly: { icon: CalendarDays, href: "/admin/reports?tab=sales", action: "Open sales report" },
  trending: { icon: TrendingUp, href: "/admin/reports?tab=products&period=7d", action: "Open product report" },
  channels: { icon: Store, href: "/admin/reports?tab=channels", action: "Open channel report" },
};

const Open = ({ href, children }: { href: string; children: ReactNode }) => <ButtonLink href={href} variant="secondary" size="sm">{children}</ButtonLink>;

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const wanted = (await searchParams).view;
  const view: View = VIEWS.some((v) => v.key === wanted) ? (wanted as View) : "all";
  const [sales, stock] = await Promise.all([loadSales(30), loadStock()]);

  // The rules (lib/insights.ts) decide what is suggested and in what order; this page only groups and lays them out.
  const stockItems = stockInsights(sales, stock);
  const trends = salesInsights(sales);
  const promos = promotionSuggestions(sales, stock);
  const customers = customerInsights(sales);
  const weekly = trends.filter((t) => t.key === "weekly");
  const opportunities = trends.filter((t) => t.key !== "weekly");
  const count = { stock: stockItems.length, sales: promos.length + opportunities.length, customers: weekly.length + customers.length };
  const out = stockItems.filter((i) => stockUrgency(i) === "out").length;

  const take = (section: Exclude<View, "all">) => (view === section ? FULL : TOP);
  const stockShown = stockItems.slice(0, view === "stock" ? FULL : TOP + 1);
  const promosShown = promos.slice(0, take("sales"));
  const ids = [...new Set([...stockShown.map((i) => i.productId), ...promosShown.map((p) => p.productId)])];
  const supabase = await createClient();
  const { data: photos } = ids.length ? await supabase.from("products").select("id, image_urls").in("id", ids) : { data: [] };
  const photo = new Map((photos ?? []).map((p) => [p.id as string, (p.image_urls as string[] | null)?.[0] ?? null]));
  const picture = (productId: string, category: string, name: string) => <ProductImage category={category} name={name} image={photo.get(productId)} size="sm" className="size-full" />;

  const insightCard = (t: SalesInsight) => {
    const { icon: Icon, href, action } = INSIGHT[t.key];
    return <SuggestionCard key={t.key} lead={<Icon className="size-6" aria-hidden />} title={t.title} badge={t.badge} insight={t.insight} recommendation={t.recommendation} metric={t.metric} action={<Open href={href}>{action}</Open>} />;
  };
  const stockCards = stockShown.map((i, at) => (
    <SuggestionCard key={i.variantId} {...stockAdvice(i)} title={i.name} lead={picture(i.productId, i.category, i.name)}
      // The All view shows one more on desktops, so its two columns end on a full row.
      className={cx(view === "all" && at === TOP && "max-lg:hidden")}
      action={i.restock > 0
        ? <RestockButton variantId={i.variantId} suggested={i.restock} label={`Record delivery of ${i.restock} units`} />
        : <Open href={`/admin/products/${i.productId}/edit`}>Open product</Open>} />
  ));
  const salesCards = [
    ...promosShown.map((p) => <SuggestionCard key={p.productId} {...p} title={p.name} lead={picture(p.productId, p.category, p.name)} action={<Open href="/admin/promotions/new"><Megaphone className="size-4" aria-hidden /> Create promotion</Open>} />),
    ...opportunities.map(insightCard),
  ].slice(0, take("sales"));
  const customerCards = [
    ...weekly.map(insightCard),
    ...customers.map((c) => <SuggestionCard key={c.customerId} {...customerAdvice(c)} title={c.name} lead={<Users className="size-6" aria-hidden />} action={<Open href={`/admin/customers/${c.customerId}`}>Open profile</Open>} />),
  ].slice(0, take("customers"));

  const section = (key: Exclude<View, "all">, cards: ReactNode[], columns: string) => {
    const { label, icon: Icon } = VIEWS.find((v) => v.key === key)!;
    if (view !== "all" && view !== key) return null;
    if (!cards.length) return view === key ? <EmptyState title="Nothing to suggest here right now">There isn&apos;t enough sales or stock data for a suggestion of this kind.</EmptyState> : null;
    return (
      <section aria-labelledby={`suggest-${key}`} className="min-w-0">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 id={`suggest-${key}`} className="flex items-center gap-2 text-base font-semibold"><Icon className="size-5 text-brand-600" aria-hidden /> {label}</h2>
          {view === "all" && count[key] > TOP && <Link href={hrefOf(key)} className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-brand-700">View all ({count[key]}) <ChevronRight className="size-4" aria-hidden /></Link>}
        </div>
        <div className={cx("grid gap-3", columns)}>{cards}</div>
        {view === key && count[key] > cards.length && <p className="mt-3 text-sm text-ink-muted">Showing the first {cards.length} of {count[key]}.{key === "stock" && <> <Link href="/admin/inventory?filter=low" className="font-semibold text-brand-700">Review inventory</Link></>}</p>}
      </section>
    );
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <div>
        <PageHeader icon={Lightbulb} title="Suggestions" subtitle="Ideas from your sales and stock to help you restock, sell more and know your customers." />
        <p className="flex items-start gap-2.5 rounded-2xl border border-brand-100 bg-brand-50/60 px-3 py-2.5 text-sm sm:items-center sm:px-4">
          <Info className="mt-0.5 size-5 shrink-0 text-brand-600 sm:mt-0" aria-hidden />
          <span><strong className="font-semibold text-brand-700">How it works:</strong> simple rules (no AI) applied to the last 30 days of sales and current stock. Nothing changes until you choose an action.</span>
        </p>
      </div>

      <StatGrid>
        <Stat label="Out of stock" value={String(out)} icon={PackageX} iconTone="bg-rose-bg text-rose-fg" href={hrefOf("stock")} />
        <Stat label="Running low" value={String(count.stock - out)} icon={PackageMinus} iconTone="bg-amber-bg text-amber-fg" href={hrefOf("stock")} />
        <Stat label="Sales opportunities" value={String(count.sales)} icon={TrendingUp} iconTone="bg-mint-bg text-mint-fg" href={hrefOf("sales")} />
        <Stat label="Customer insights" value={String(count.customers)} icon={Users} href={hrefOf("customers")} />
      </StatGrid>

      <ViewTabs label="Suggestion types" current={view} tabs={VIEWS.map((v) => ({ key: v.key, label: v.label, href: hrefOf(v.key), count: v.key === "all" ? count.stock + count.sales + count.customers : count[v.key] }))} />

      {count.stock + count.sales + count.customers === 0 && <EmptyState title="No suggestions yet">Suggestions appear once there are sales and stock to work from.</EmptyState>}
      {section("stock", stockCards, "lg:grid-cols-2")}
      {view === "all"
        ? <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">{section("sales", salesCards, "")}{section("customers", customerCards, "")}</div>
        : <>{section("sales", salesCards, "lg:grid-cols-2")}{section("customers", customerCards, "lg:grid-cols-2")}</>}
    </div>
  );
}
