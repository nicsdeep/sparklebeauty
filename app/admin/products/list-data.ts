import { listProducts, type Product } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";

// The admin product list and its CSV export read the same filtered, sorted rows. The database
// (admin_product_search()) filters, sorts, pages and counts the summary cards; only the products
// shown are read.

export type ProductListParams = { q?: string; category?: string; brand?: string; stock?: string; show?: string; sort?: string };

// low and out count options (sizes, colours) as Inventory and its sidebar badge do: low = options low
// or out (the badge's number), lowOnly = just low, out = just out.
type Totals = { products: number; addedLast30: number; low: number; lowOnly: number; out: number; featured: number; hidden: number };
type RowStock = { available: number; state: "in" | "low" | "out" };

/** `limit` products from `offset` (the CSV export asks for all of them). */
export async function loadProductList(sp: ProductListParams, offset = 0, limit = 5000) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_product_search", {
    p_q: sp.q?.trim() || null, p_category: sp.category || null, p_brand: sp.brand || null,
    p_stock: sp.stock || null, p_show: sp.show || null, p_sort: sp.sort || null, p_offset: offset, p_limit: limit,
  });
  if (error) throw new Error(`Product list failed: ${error.message}`);
  // Every option is one item (a shade, length or size sold by itself, with its own code), as the
  // shop's earlier system counted them (Maureen, 2027-01-02: "total items").
  const { count: items } = await supabase.from("product_variants").select("id", { count: "exact", head: true });
  const result = data as { total: number; ids: string[]; stock: Record<string, RowStock>; totals: Totals; brands: string[] };
  const products = result.ids.length ? await listProducts({ ids: result.ids, includeHidden: true }) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const shown = result.ids.map((id) => byId.get(id)).filter((p): p is Product => !!p);
  // Each row's stock and state as Inventory reads it (hidden products included), from the database.
  const rows = shown.map((p) => ({ p, s: { available: result.stock[p.id]?.available ?? 0 }, state: result.stock[p.id]?.state ?? "out" }));
  return { rows, total: result.total, totals: result.totals, items: items ?? 0, brands: [...result.brands].sort((a, b) => a.localeCompare(b)) };
}

/** "KES 18,500" or "KES 18,500 – 26,850". */
export function priceRange(xs: number[]) {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  const f = (n: number) => n.toLocaleString("en-KE", { maximumFractionDigits: 0 });
  return lo === hi ? `KES ${f(lo)}` : `KES ${f(lo)} – ${f(hi)}`;
}

/** What tells the options apart, e.g. "14", 18", 22"" or "1B Natural Black, 27 Honey Blonde". */
export function optionsSummary(p: Product) {
  if (p.variants.length < 2) return "";
  return [...new Set(p.variants.map((v) => v.hair_length ?? v.size ?? v.shade ?? v.color ?? v.name).filter(Boolean))].join(", ");
}
