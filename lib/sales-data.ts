import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import type { Channel, OrderStatus, PaymentMethod } from "@/lib/format";
import { dayLabel, type Period } from "@/lib/period";

export type SaleLine = {
  variant_id: string | null;
  product_id: string | null;
  product_name: string;
  quantity: number;
  line_total: number;
  category: string;
  group: string;
};

export type Sale = {
  id: string;
  order_number: string;
  status: OrderStatus;
  channel: Channel;
  payment_status: string;
  payment_method: PaymentMethod | null;
  tier: "retail" | "wholesale";
  total: number;
  created_at: string;
  customer_id: string | null;
  customer_name: string | null;
  lines: SaleLine[];
};

export type StockRow = {
  variant_id: string;
  sku: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  variant_name: string | null;
  category: string;
  quantity: number;
  reserved: number;
  available: number;
  reorder_level: number;
};

/** Orders (not cancelled, not test orders) from the last `days` days, with their lines, for dashboards, reports and insights. */
export function loadSales(days: number): Promise<Sale[]> {
  return loadSalesBetween(new Date(Date.now() - days * 86400000).toISOString());
}

/** Orders (not cancelled, not refunded in full, not test orders; part refunds taken off) created from `since` (included) up to `until` (excluded; open-ended if null). */
export async function loadSalesBetween(since: string, until: string | null = null): Promise<Sale[]> {
  const supabase = await createClient();
  // Paged: a long period can hold more than the 1,000 rows one request returns.
  const { data } = await fetchAll((from, to) => {
    let query = supabase
      .from("orders")
      .select(`id, order_number, status, channel, payment_status, total_amount, created_at, customer_id, customer_name,
        tier:pricing_tiers(code), payments(method),
        order_refunds(amount, items),
        order_items(id, variant_id, product_id, product_name, quantity, line_total, product:products(category:categories(slug, parent:parent_id(slug))))`)
      .gte("created_at", since)
      .not("status", "in", "(cancelled,refunded)")
      .eq("is_test", false); // test orders and real-money payment tests are never sales
    if (until) query = query.lt("created_at", until);
    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((o: any) => {
    // Part refunds come off the sale: the money off its total, the returned units off its lines.
    const back = new Map<string, { quantity: number; amount: number }>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of o.order_refunds ?? []) for (const i of r.items as any[]) {
      const b = back.get(i.order_item_id) ?? { quantity: 0, amount: 0 };
      back.set(i.order_item_id, { quantity: b.quantity + i.quantity, amount: b.amount + Number(i.amount) });
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const refunded = (o.order_refunds ?? []).reduce((n: number, r: any) => n + Number(r.amount), 0);
    return {
    id: o.id,
    order_number: o.order_number,
    status: o.status,
    channel: o.channel,
    payment_status: o.payment_status,
    payment_method: o.payments?.[0]?.method ?? null,
    tier: o.tier?.code === "wholesale" ? "wholesale" : "retail",
    total: Number(o.total_amount) - refunded,
    created_at: o.created_at,
    customer_id: o.customer_id,
    customer_name: o.customer_name,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    lines: o.order_items.map((i: any) => ({
      variant_id: i.variant_id,
      product_id: i.product_id,
      product_name: i.product_name,
      quantity: i.quantity - (back.get(i.id)?.quantity ?? 0),
      line_total: Number(i.line_total) - (back.get(i.id)?.amount ?? 0),
      category: i.product?.category?.slug ?? "other",
      group: i.product?.category?.parent?.slug ?? i.product?.category?.slug ?? "other",
    })),
    };
  });
}

export async function loadStock(): Promise<StockRow[]> {
  const supabase = await createClient();
  const { data } = await fetchAll((from, to) => supabase
    .from("inventory_levels")
    .select("quantity, reserved, reorder_level, variant:product_variants!inner(id, sku, name, is_active, product:products!inner(id, name, slug, category:categories(slug)))")
    .order("id").range(from, to));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((l: any) => ({
    variant_id: l.variant.id,
    sku: l.variant.sku,
    product_id: l.variant.product.id,
    product_name: l.variant.product.name,
    product_slug: l.variant.product.slug,
    variant_name: l.variant.name,
    category: l.variant.product.category?.slug ?? "other",
    quantity: l.quantity,
    reserved: l.reserved,
    available: l.quantity - l.reserved,
    reorder_level: l.reorder_level,
  }));
}

export const stockState = (r: Pick<StockRow, "available" | "reorder_level">): "out" | "low" | "ok" =>
  r.available <= 0 ? "out" : r.available <= r.reorder_level ? "low" : "ok";

export const fullName = (r: Pick<StockRow, "product_name" | "variant_name">) =>
  r.variant_name ? `${r.product_name} (${r.variant_name})` : r.product_name;

export const GROUP_LABEL: Record<string, string> = {
  hair: "Hair",
  cosmetics: "Cosmetics",
  skincare: "Skincare",
  perfumes: "Perfumes",
  accessories: "Accessories",
};

/** Day key (YYYY-MM-DD) in Nairobi time. */
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });

/**
 * How a period's sales are charted (dashboard and Reports): by hour for one day, by day up to two
 * months, by week beyond. `bucketOf` gives the bucket key of a sale's time.
 */
export function trendBuckets(period: Pick<Period, "days">) {
  const oneDay = period.days.length === 1;
  const weekly = period.days.length > 62;
  const hourOf = (iso: string) => Number(new Date(iso).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Nairobi" })) % 24;
  const buckets = oneDay
    ? [...Array(24)].map((_, h) => ({ key: String(h), label: `${String(h).padStart(2, "0")}:00` }))
    : period.days.filter((_, i) => !weekly || i % 7 === 0).map((d) => ({ key: d, label: dayLabel(d, false) }));
  const bucketOf = (iso: string) => {
    if (oneDay) return String(hourOf(iso));
    const d = dayKey(iso);
    if (!weekly) return d;
    const i = period.days.indexOf(d);
    return i < 0 ? d : period.days[i - (i % 7)];
  };
  return { oneDay, weekly, buckets, bucketOf };
}
