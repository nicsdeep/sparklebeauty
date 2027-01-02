import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createPublicClient, type SupabaseClient } from "@supabase/supabase-js";
import { cleanDetails, type ProductDetails } from "@/lib/product-details";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chunks, fetchAll } from "@/lib/supabase/fetch-all";
import { CATALOG_TAG } from "@/lib/catalog-tag";
import { toFacets, type Facets, type RawFacets, type ShopQuery } from "@/lib/shop-filters";

export type Variant = {
  id: string;
  sku: string;
  /** Printed barcode (for imported products: the old POS code on the shelf labels). */
  barcode: string | null;
  /** The name as written in the shop's own product list (the old POS). For search only: never shown. */
  list_name: string | null;
  name: string | null;
  color: string | null;
  shade: string | null;
  size: string | null;
  hair_length: string | null;
  hair_texture: string | null;
  hair_type: string | null;
  hair_style: string | null;
  /** This option's own photo (e.g. the 400 ml bottle), or null to use the product photos. */
  image: string | null;
  price: number;
  compare_at: number | null;
  wholesale_price: number | null;
};

export type Stock = { available: number; inStock: boolean; low: boolean };

export type Product = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  rating: number;
  review_count: number;
  is_featured: boolean;
  /** False when staff hid the product from the shop (only admin lists include these). */
  is_active: boolean;
  created_at: string;
  /** First product photo, or null (the UI then draws a "Photo coming soon" tile). */
  image: string | null;
  /** All product photos, in order (products.image_urls). */
  images: string[];
  benefits: string[];
  how_to_use: string | null;
  ingredients: string | null;
  /** The category's extra facts (products.details; lib/product-details.ts). */
  details: ProductDetails;
  category: { slug: string; name: string; parentSlug: string | null };
  brand: string | null;
  variants: Variant[];
};

export type Category = { id: string; name: string; slug: string; description: string | null; parent_id: string | null; sort_order: number };

const PRODUCT_SELECT = `id, name, slug, description, rating, review_count, is_featured, is_active, created_at, image_urls,
  benefits, how_to_use, ingredients, details,
  category:categories!inner(id, slug, name, parent:parent_id(slug)),
  brand:brands(name),
  product_variants(id, sku, barcode, list_name, name, color, shade, size, hair_length, hair_texture, hair_type, hair_style, image_url, is_active,
    product_prices(amount, compare_at_amount, tier:pricing_tiers(code)))`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toProduct(row: any): Product {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    rating: Number(row.rating),
    review_count: row.review_count,
    is_featured: row.is_featured,
    is_active: row.is_active,
    created_at: row.created_at,
    image: row.image_urls?.[0] ?? null,
    images: row.image_urls ?? [],
    benefits: row.benefits ?? [],
    how_to_use: row.how_to_use,
    ingredients: row.ingredients,
    details: cleanDetails(row.details),
    category: { slug: row.category.slug, name: row.category.name, parentSlug: row.category.parent?.slug ?? null },
    brand: row.brand?.name ?? null,
    variants: (row.product_variants ?? [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((v: any) => v.is_active)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((v: any) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const retail = v.product_prices.find((p: any) => p.tier?.code === "retail");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const wholesale = v.product_prices.find((p: any) => p.tier?.code === "wholesale");
        return {
          id: v.id, sku: v.sku, barcode: v.barcode ?? null, list_name: v.list_name ?? null, name: v.name, color: v.color, shade: v.shade, size: v.size,
          hair_length: v.hair_length, hair_texture: v.hair_texture, hair_type: v.hair_type, hair_style: v.hair_style,
          image: v.image_url ?? null,
          price: Number(retail?.amount ?? 0),
          compare_at: retail?.compare_at_amount ? Number(retail.compare_at_amount) : null,
          wholesale_price: wholesale ? Number(wholesale.amount) : null,
        };
      })
      .sort((a: Variant, b: Variant) => a.price - b.price || a.sku.localeCompare(b.sku)),
  };
}

export const getCategories = cache(async (): Promise<Category[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name, slug, description, parent_id, sort_order").order("sort_order");
  return (data ?? []) as Category[];
});

export type ProductFilters = {
  category?: string; offers?: boolean; brand?: string; sort?: string; featured?: boolean; limit?: number; includeHidden?: boolean;
  /** Only products with at least one photo of their own (home page sections). */
  withPhoto?: boolean;
  /** Only these products (e.g. the best sellers). */
  ids?: string[];
};

export async function listProducts(filters: ProductFilters = {}, client?: SupabaseClient): Promise<Product[]> {
  // A long id list goes in several requests: the ids are part of the request's URL.
  if (filters.ids && filters.ids.length > 150) {
    return (await Promise.all(chunks(filters.ids, 150).map((ids) => listProducts({ ...filters, ids }, client)))).flat();
  }
  const supabase = client ?? await createClient();
  let categoryIds: string[] | null = null;
  if (filters.category) {
    const cats = await getCategories();
    const parent = cats.find((c) => c.slug === filters.category);
    if (!parent) return [];
    categoryIds = [parent.id, ...cats.filter((c) => c.parent_id === parent.id).map((c) => c.id)];
  }
  const build = () => {
    let query = supabase.from("products").select(PRODUCT_SELECT);
    if (!filters.includeHidden) query = query.eq("is_active", true);
    if (categoryIds) query = query.in("category_id", categoryIds);
    if (filters.featured) query = query.eq("is_featured", true);
    if (filters.withPhoto) query = query.not("image_urls", "eq", "{}");
    if (filters.ids) query = query.in("id", filters.ids);
    return query;
  };

  // A short list with nothing to filter in memory (home page sections) is limited in the database;
  // anything else reads every page (PostgREST returns at most 1,000 rows per request).
  const inDb = filters.limit && !filters.brand && !filters.offers && (!filters.sort || filters.sort === "newest");
  const { data } = inDb
    ? await (filters.sort === "newest" ? build().order("created_at", { ascending: false }) : build().order("is_featured", { ascending: false }).order("name")).order("id").limit(filters.limit!)
    : await fetchAll((from, to) => build().order("is_featured", { ascending: false }).order("name").order("id").range(from, to));
  let products = (data ?? []).map(toProduct).filter((p) => p.variants.length > 0);

  if (filters.brand) products = products.filter((p) => p.brand === filters.brand);
  if (filters.offers) products = products.filter((p) => p.variants.some((v) => v.compare_at));
  if (filters.sort === "price-asc") products.sort((a, b) => a.variants[0].price - b.variants[0].price);
  if (filters.sort === "price-desc") products.sort((a, b) => b.variants[0].price - a.variants[0].price);
  // Ties (products added in one batch) break on id, as the database query does, so Home and Shop agree.
  if (filters.sort === "newest") products.sort((a, b) => b.created_at.localeCompare(a.created_at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (filters.sort === "rating") products.sort((a, b) => b.rating - a.rating);
  return filters.limit ? products.slice(0, filters.limit) : products;
}

export async function getProduct(slug: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("products").select(PRODUCT_SELECT).eq("slug", slug).eq("is_active", true).maybeSingle();
  return data ? toProduct(data) : null;
}

/**
 * One page of the Shop: the database (shop_search()) filters, sorts and pages the catalogue and
 * works out the filter options; then only the products shown are read. `perPage` products from
 * `offset`, the total, and the filter options. Customers never see a sold-out option or product
 * (Nicholas, 2026-12-25), so only what is in stock is searched; staff lists pass `withSoldOut`.
 */
export async function searchShop(sp: ShopQuery, offset: number, perPage: number, opts: { withSoldOut?: boolean } = {}): Promise<{ products: Product[]; total: number; facets: Facets }> {
  const num = (v?: string) => (v && Number.isFinite(Number(v)) ? Number(v) : null);
  const args = {
    p_category: sp.category || null, p_q: sp.q?.trim() || null, p_brand: sp.brand || null,
    p_color: sp.color || null, p_length: sp.length || null, p_size: sp.size || null,
    p_min: num(sp.min), p_max: num(sp.max), p_in_stock: !opts.withSoldOut, p_offers: sp.offers === "1",
    p_sort: sp.sort || null, p_offset: offset, p_limit: perPage,
  };
  // Customers' pages share one remembered answer per search; staff lists always read afresh.
  const { result, rows } = opts.withSoldOut ? await readShop(args, await createClient()) : await rememberedShop(JSON.stringify(args));
  const byId = new Map(rows.map((p) => [p.id, p]));
  return {
    products: result.ids.map((id) => byId.get(id)).filter((p): p is Product => !!p),
    total: result.total,
    facets: toFacets(result),
  };
}

type ShopAnswer = { result: RawFacets & { total: number; ids: string[] }; rows: Product[] };

async function readShop(args: Record<string, unknown>, supabase: SupabaseClient): Promise<ShopAnswer> {
  const { data, error } = await supabase.rpc("shop_search", args);
  if (error) throw new Error(`Shop search failed: ${error.message}`);
  const result = data as ShopAnswer["result"];
  return { result, rows: result.ids.length ? await listProducts({ ids: result.ids }, supabase) : [] };
}

/**
 * A customer search and its products, remembered for one minute and shared by every visitor, so
 * a busy shop asks the database once per search, not once per visitor (the catalogue is the same
 * for everyone: it is read as a signed-out visitor). Stock is never remembered: every page reads
 * it afresh (`getStock`) and drops what has sold out (`inStockOnly`), and the cart and checkout
 * price and check stock on the server. A change made in Admin clears it at once.
 */
const freshShop = unstable_cache(
  (key: string) => patiently(() => readShop(JSON.parse(key), createPublicClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }))),
  ["shop-search"], { revalidate: 60, tags: [CATALOG_TAG] },
);

/**
 * A busy moment at the database must not put "Something went wrong" in front of a customer
 * (Nicholas, 2027-01-02): the search is tried once more, a little later. Not when the database
 * said it ran out of time: asking a slow database again only makes it slower (the shop went down
 * that day), so the last good answer is shown instead (`rememberedShop`).
 */
async function patiently<T>(read: () => Promise<T>): Promise<T> {
  try { return await read(); } catch (e) {
    if (/timeout|canceling statement/i.test(e instanceof Error ? e.message : String(e))) throw e;
    await new Promise((done) => setTimeout(done, 600));
    return read();
  }
}

// The last answer this server gave for each search. Shown only if the database still cannot
// answer after the tries above: the same products a visitor saw a moment ago, with today's stock
// applied as always, instead of an error page.
const lastGood = new Map<string, ShopAnswer>();

async function rememberedShop(key: string): Promise<ShopAnswer> {
  try {
    const answer = await freshShop(key);
    if (lastGood.size > 200) lastGood.clear();
    lastGood.set(key, answer);
    return answer;
  } catch (error) {
    const kept = lastGood.get(key);
    if (kept) return kept;
    throw error;
  }
}

export type Review = { id: string; reviewer_name: string; rating: number; body: string; created_at: string };

/** Written reviews for a product, newest first. */
export async function getReviews(productId: string): Promise<Review[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("product_reviews").select("id, reviewer_name, rating, body, created_at")
    .eq("product_id", productId).order("created_at", { ascending: false }).limit(20);
  return (data ?? []) as Review[];
}

/**
 * Real units sold of a product (not cancelled, since store_settings.sales_count_since), shown as a rounded
 * "Sold 10+ times". Null below 10, so a product never shows a small or made-up number.
 */
export async function soldLabel(productId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("product_sold_counts", { p_ids: [productId] });
  const units = (data as { units: number }[] | null)?.[0]?.units ?? 0;
  const step = [1000, 500, 200, 100, 50, 20, 10].find((n) => units >= n);
  return step ? `Sold ${step.toLocaleString("en-KE")}+ times` : null;
}

/**
 * Whether the signed-in customer may review the product: signed in, has a delivered or
 * completed order containing it, and hasn't reviewed it yet (submit_review() enforces the same).
 */
export async function reviewEligibility(productId: string, userId: string | null): Promise<"signin" | "eligible" | "reviewed" | "not-bought"> {
  if (!userId) return "signin";
  const supabase = await createClient();
  const [{ data: mine }, { data: bought }] = await Promise.all([
    supabase.from("product_reviews").select("id").eq("product_id", productId).eq("customer_id", userId).maybeSingle(),
    supabase.from("order_items").select("id, order:orders!inner(customer_id, status), variant:product_variants!inner(product_id)")
      .eq("variant.product_id", productId).eq("order.customer_id", userId).in("order.status", ["delivered", "completed"]).limit(1),
  ]);
  if (mine) return "reviewed";
  return bought?.length ? "eligible" : "not-bought";
}

/** Live availability (on hand minus reserved) for the given variants. */
export async function getStock(variantIds: string[]): Promise<Record<string, Stock>> {
  if (variantIds.length === 0) return {};
  const supabase = await createClient();
  // In chunks: one request per 500 variants (each answer stays under the 1,000-row limit).
  const parts = await Promise.all(chunks(variantIds).map((ids) => supabase.rpc("get_variant_stock", { p_variant_ids: ids })));
  const out: Record<string, Stock> = {};
  for (const row of parts.flatMap((p) => p.data ?? []) as { variant_id: string; quantity_available: number; in_stock: boolean; low_stock: boolean }[]) {
    out[row.variant_id] = { available: row.quantity_available, inStock: row.in_stock, low: row.low_stock };
  }
  return out;
}

/** Stock summary for a product: in stock if any variant is. */
export function productStock(product: Product, stock: Record<string, Stock>): Stock {
  const rows = product.variants.map((v) => stock[v.id]).filter(Boolean);
  const available = rows.reduce((s, r) => s + r.available, 0);
  return { available, inStock: available > 0, low: available > 0 && rows.every((r) => !r.inStock || r.low) };
}

/**
 * What customers may see (Nicholas, 2026-12-25): only options in stock, and only products that have
 * one. Staff see sold-out products in Admin (Products, Inventory, POS), never customers in the shop.
 */
export function inStockOnly(products: Product[], stock: Record<string, Stock>): Product[] {
  return products.map((p) => ({ ...p, variants: p.variants.filter((v) => stock[v.id]?.inStock) })).filter((p) => p.variants.length > 0);
}

/** Product IDs on the signed-in customer's wishlist (empty when signed out). */
export async function getWishlistIds(): Promise<string[]> {
  const user = await getUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("wishlist_items").select("product_id, wishlist:wishlists!inner(user_id)").eq("wishlist.user_id", user.id);
  return (data ?? []).map((r) => r.product_id);
}
