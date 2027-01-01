import { listProducts, getStock, type Product, type Stock } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getProfile } from "@/lib/auth";
import type { TaxType } from "@/lib/tax";
import { posPriceSheet } from "../actions";
import type { PosCatalog, PosCategory, PosCustomer, PosItem } from "./terminal";

/**
 * Everything the till sells from, straight from the shared catalogue, stock, price and customer
 * tables. Served by `catalog/route.ts` and loaded by the till after it opens rather than inlined
 * in the page, where every variant made the page about 2 MB.
 */
export async function loadPosCatalog(): Promise<PosCatalog> {
  const supabase = await createClient();
  const me = await getProfile();
  // Frequently Sold, the POS's default view: what this cashier sells most (their own sales of the
  // last 90 days, without cancelled and test orders), then the shop's best sellers
  // (pos_best_sellers(): the ranking only), so a new cashier still starts with a useful screen.
  // The screen shows the first 12 of these that are in stock.
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  // Everything is asked for at once (stock as soon as the products are known): the POS waits for
  // the slowest answer, not for one after another.
  const productsP = listProducts();
  const [products, stock, { data: customers }, { data: wholesale }, { data: tier }, { data: cats }, sheet, { data: rates }, { data: ranks }, { data: mine }] = await Promise.all([
    productsP,
    productsP.then((ps) => getStock(ps.flatMap((p) => p.variants.map((v) => v.id)))),
    supabase.from("profiles").select("id, full_name, phone, email").eq("role", "customer").order("full_name"),
    supabase.from("wholesale_accounts").select("profile_id, business_name"),
    supabase.from("pricing_tiers").select("min_order_quantity").eq("code", "wholesale").single(),
    supabase.from("categories").select("slug, name, sort_order, parent:parent_id(slug)").eq("is_active", true).order("sort_order"),
    posPriceSheet(null),
    fetchAll((from, to) => supabase.rpc("variant_tax_rates").order("variant_id").range(from, to)),
    supabase.rpc("pos_best_sellers"),
    me ? supabase.from("order_items")
      .select("variant_id, quantity, order:orders!inner(created_at, created_by, status, is_test)")
      .eq("order.created_by", me.id).eq("order.is_test", false).gte("order.created_at", since).neq("order.status", "cancelled").not("variant_id", "is", null).limit(3000) : Promise.resolve({ data: null }),
  ]);
  // Only products still on sale count, so a hidden best seller doesn't leave the row short.
  const onSale = new Set(products.flatMap((p) => p.variants.map((v) => v.id)));
  const sold = new Map<string, number>();
  for (const r of mine ?? []) if (onSale.has(r.variant_id!)) sold.set(r.variant_id!, (sold.get(r.variant_id!) ?? 0) + r.quantity);
  const own = [...sold.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 12);
  const shop = ((ranks ?? []) as { variant_id: string; rank_90: number }[]).filter((r) => onSale.has(r.variant_id) && !sold.has(r.variant_id))
    .sort((a, b) => a.rank_90 - b.rank_90).map((r) => r.variant_id);
  const activity = { frequent: [...own, ...shop].slice(0, 48), own: own.length > 0 };
  const rateBy = new Map(((rates ?? []) as Rate[]).map((r) => [r.variant_id, r]));
  const wholesaleBy = new Map((wholesale ?? []).map((w) => [w.profile_id, w.business_name]));

  const items = toItems(products, stock, rateBy);
  // Top-level groups first, then hair's sub-categories (Wigs, Braids…), as on the shop.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (cats ?? []).map((c: any) => ({ slug: c.slug as string, name: c.name as string, parent: (c.parent?.slug ?? null) as string | null }));
  const used = new Set(items.flatMap((i) => [i.category, i.group]));
  const categories: PosCategory[] = [
    ...all.filter((c) => !c.parent && used.has(c.slug)),
    ...all.filter((c) => c.parent && used.has(c.slug)),
  ].map(({ slug, name, parent }) => ({ slug, name, top: !parent }));

  const posCustomers: PosCustomer[] = (customers ?? []).map((c) => ({
    id: c.id, name: c.full_name ?? "", phone: c.phone ?? "", email: c.email ?? "",
    business: wholesaleBy.get(c.id) ?? null,
  }));
  return { items, categories, customers: posCustomers, walkInSheet: sheet.ok ? sheet.data : {}, threshold: tier?.min_order_quantity ?? 10, activity };
}

type Rate = { variant_id: string; tax_type: TaxType; tax_rate: number };

function toItems(products: Product[], stock: Record<string, Stock>, rateBy: Map<string, Rate>): PosItem[] {
  return products.flatMap((p) =>
    p.variants.map((v) => ({
      variantId: v.id,
      productId: p.id,
      sku: v.sku,
      barcode: v.barcode,
      listName: v.list_name,
      name: p.name,
      variantName: v.name ?? v.size ?? v.shade ?? v.hair_length ?? v.color ?? null,
      brand: p.brand ?? null,
      color: v.color, shade: v.shade, size: v.size, length: v.hair_length,
      image: p.image,
      category: p.category.slug,
      group: p.category.parentSlug ?? p.category.slug,
      retail: v.price,
      available: stock[v.id]?.available ?? 0,
      low: stock[v.id]?.low ?? false,
      taxType: rateBy.get(v.id)?.tax_type ?? "B",
      taxRate: Number(rateBy.get(v.id)?.tax_rate ?? 0),
    })),
  );
}

/**
 * The first screen only: the Frequently Sold options (this cashier's own, then the shop's best
 * sellers), with their stock, prices and tax, plus the categories and customers. It is a small,
 * quick answer for a device that has no list yet; the POS shows it (`partial`) while the whole
 * list from loadPosCatalog() is on its way and replaces it. Same tables, same rules.
 */
export async function loadPosFirst(): Promise<PosCatalog> {
  const supabase = await createClient();
  const me = await getProfile();
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const [{ data: customers }, { data: wholesale }, { data: tier }, { data: cats }, { data: ranks }, { data: mine }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, email").eq("role", "customer").order("full_name"),
    supabase.from("wholesale_accounts").select("profile_id, business_name"),
    supabase.from("pricing_tiers").select("min_order_quantity").eq("code", "wholesale").single(),
    supabase.from("categories").select("slug, name, sort_order, parent:parent_id(slug)").eq("is_active", true).order("sort_order"),
    supabase.rpc("pos_best_sellers"),
    me ? supabase.from("order_items")
      .select("variant_id, quantity, order:orders!inner(created_at, created_by, status, is_test)")
      .eq("order.created_by", me.id).eq("order.is_test", false).gte("order.created_at", since).neq("order.status", "cancelled").not("variant_id", "is", null).limit(3000) : Promise.resolve({ data: null }),
  ]);
  const sold = new Map<string, number>();
  for (const r of mine ?? []) sold.set(r.variant_id!, (sold.get(r.variant_id!) ?? 0) + r.quantity);
  // More than the screen needs, since some will turn out to be hidden or out of stock.
  const ownAll = [...sold.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 40);
  const shopAll = ((ranks ?? []) as { variant_id: string; rank_90: number }[]).filter((r) => !sold.has(r.variant_id))
    .sort((a, b) => a.rank_90 - b.rank_90).map((r) => r.variant_id).slice(0, 60);
  const wanted = [...ownAll, ...shopAll];
  // Stock, prices and tax are asked for by option id at the same time as the products themselves.
  const [products, stock, { data: prices }, { data: rates }] = wanted.length ? await Promise.all([
    supabase.from("product_variants").select("product_id").in("id", wanted)
      .then(({ data }) => listProducts({ ids: [...new Set((data ?? []).map((o) => o.product_id))] })),
    getStock(wanted),
    supabase.rpc("pos_price_sheet", { p_customer_id: null }).in("variant_id", wanted).order("variant_id").order("min_qty"),
    supabase.rpc("variant_tax_rates").in("variant_id", wanted),
  ]) : [[], {}, { data: [] }, { data: [] }];
  const want = new Set(wanted);
  const kept = products.map((p) => ({ ...p, variants: p.variants.filter((v) => want.has(v.id)) })).filter((p) => p.variants.length);
  const ids = kept.flatMap((p) => p.variants.map((v) => v.id));
  const sheet: PosCatalog["walkInSheet"] = {};
  for (const r of (prices ?? []) as { variant_id: string; min_qty: number; unit_price: number; rule: PosCatalog["walkInSheet"][string][number]["rule"] }[]) {
    (sheet[r.variant_id] ??= []).push({ min_qty: Number(r.min_qty), unit_price: Number(r.unit_price), rule: r.rule });
  }
  const onSale = new Set(ids);
  const own = ownAll.filter((id) => onSale.has(id)).slice(0, 12);
  const activity = { frequent: [...own, ...shopAll.filter((id) => onSale.has(id))].slice(0, 48), own: own.length > 0 };
  const wholesaleBy = new Map((wholesale ?? []).map((w) => [w.profile_id, w.business_name]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (cats ?? []).map((c: any) => ({ slug: c.slug as string, name: c.name as string, parent: (c.parent?.slug ?? null) as string | null }));
  return {
    partial: true,
    items: toItems(kept, stock, new Map(((rates ?? []) as Rate[]).map((r) => [r.variant_id, r]))),
    categories: [...all.filter((c) => !c.parent), ...all.filter((c) => c.parent)].map(({ slug, name, parent }) => ({ slug, name, top: !parent })),
    customers: (customers ?? []).map((c) => ({ id: c.id, name: c.full_name ?? "", phone: c.phone ?? "", email: c.email ?? "", business: wholesaleBy.get(c.id) ?? null })),
    walkInSheet: sheet, threshold: tier?.min_order_quantity ?? 10, activity,
  };
}
