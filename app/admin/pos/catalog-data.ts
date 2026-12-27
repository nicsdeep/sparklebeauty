import { listProducts, getStock } from "@/lib/catalog";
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
  const [products, { data: customers }, { data: wholesale }, { data: tier }, { data: cats }, sheet, { data: rates }] = await Promise.all([
    listProducts(),
    supabase.from("profiles").select("id, full_name, phone, email").eq("role", "customer").order("full_name"),
    supabase.from("wholesale_accounts").select("profile_id, business_name"),
    supabase.from("pricing_tiers").select("min_order_quantity").eq("code", "wholesale").single(),
    supabase.from("categories").select("slug, name, sort_order, parent:parent_id(slug)").eq("is_active", true).order("sort_order"),
    posPriceSheet(null),
    fetchAll((from, to) => supabase.rpc("variant_tax_rates").order("variant_id").range(from, to)),
  ]);
  const me = await getProfile();

  // Product activity for the default view. Quick Picks = the shop's best sellers over 90 days and
  // Fast-Moving = over the last 7 days (pos_best_sellers(): the ranking only, for everyone who
  // sells); Recent = what this cashier sold last (their own sales).
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const [{ data: ranks }, { data: mine }] = await Promise.all([
    supabase.rpc("pos_best_sellers"),
    me ? supabase.from("order_items")
      .select("variant_id, order:orders!inner(created_at, created_by, status)")
      .eq("order.created_by", me.id).gte("order.created_at", since).neq("order.status", "cancelled").not("variant_id", "is", null)
      .order("created_at", { referencedTable: "order", ascending: false }).limit(300) : Promise.resolve({ data: null }),
  ]);
  // Only products still on sale count, so a hidden best seller doesn't leave a section short or empty.
  const onSale = new Set(products.flatMap((p) => p.variants.map((v) => v.id)));
  const ranked = ((ranks ?? []) as { variant_id: string; rank_90: number; rank_7: number | null }[]).filter((r) => onSale.has(r.variant_id));
  const top = (key: "rank_90" | "rank_7") => ranked.filter((r) => r[key] != null).sort((a, b) => a[key]! - b[key]!).map((r) => r.variant_id).slice(0, 12);
  const activity = {
    quick: top("rank_90"),
    fast: top("rank_7"),
    recent: [...new Set((mine ?? []).filter((r) => onSale.has(r.variant_id!)).map((r) => r.variant_id!))].slice(0, 12),
  };
  const rateBy = new Map(((rates ?? []) as { variant_id: string; tax_type: TaxType; tax_rate: number }[]).map((r) => [r.variant_id, r]));
  const stock = await getStock(products.flatMap((p) => p.variants.map((v) => v.id)));
  const wholesaleBy = new Map((wholesale ?? []).map((w) => [w.profile_id, w.business_name]));

  const items: PosItem[] = products.flatMap((p) =>
    p.variants.map((v) => ({
      variantId: v.id,
      productId: p.id,
      sku: v.sku,
      barcode: v.barcode,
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
  // Top-level groups first, then hair's sub-categories (Wigs, Braids…), as on the shop.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (cats ?? []).map((c: any) => ({ slug: c.slug as string, name: c.name as string, parent: (c.parent?.slug ?? null) as string | null }));
  const used = new Set(items.flatMap((i) => [i.category, i.group]));
  const categories: PosCategory[] = [
    ...all.filter((c) => !c.parent && used.has(c.slug)),
    ...all.filter((c) => c.parent && used.has(c.slug)),
  ].map(({ slug, name }) => ({ slug, name }));

  const posCustomers: PosCustomer[] = (customers ?? []).map((c) => ({
    id: c.id, name: c.full_name ?? "", phone: c.phone ?? "", email: c.email ?? "",
    business: wholesaleBy.get(c.id) ?? null,
  }));
  return { items, categories, customers: posCustomers, walkInSheet: sheet.ok ? sheet.data : {}, threshold: tier?.min_order_quantity ?? 10, activity };
}
