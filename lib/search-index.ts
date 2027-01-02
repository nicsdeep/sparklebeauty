import "server-only";
import { unstable_cache } from "next/cache";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { CATALOG_TAG } from "@/lib/catalog-tag";
import { chunks, fetchAll } from "@/lib/supabase/fetch-all";

/** One thing the shop's search box can suggest. `text` is what typed words are matched against. */
export type ShopSuggestion = { kind: "product" | "brand" | "category"; href: string; title: string; detail: string; image?: string | null; text: string };

/**
 * Everything the shop's search box suggests (products on sale and in stock, brands, categories),
 * read as a signed-out visitor and remembered for one minute for every visitor (Nicholas,
 * 2027-01-02: searching must answer at once, without each visitor's browser reading the whole
 * catalogue). Each browser used to make about ten requests for this; now the server makes them at
 * most once a minute and a browser makes one. A product that sold out in the last minute can
 * still be suggested; its own page reads stock afresh. An Admin change clears it at once.
 */
export const shopSearchIndex = unstable_cache(async (): Promise<ShopSuggestion[]> => {
  const supabase = createPublicClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  type Row = { name: string; slug: string; image_urls: string[] | null; brand: { name: string } | null; category: { name: string } | null; product_variants: { id: string; sku: string; list_name: string | null }[] | null };
  const [{ data: found, error }, { data: categories }, { data: brands }] = await Promise.all([
    fetchAll((from, to) => supabase.from("products").select("name, slug, image_urls, brand:brands(name), category:categories(name), product_variants(id, sku, list_name)")
      .eq("is_active", true).order("name").order("id").range(from, to)),
    supabase.from("categories").select("name, slug"),
    supabase.from("brands").select("name").eq("is_active", true).order("name"),
  ]);
  if (error) throw new Error("Search index: the products could not be read.");
  const rows = found as unknown as Row[];
  // Customers never see what is sold out (AGENTS §10 rule 14). If stock can't be read, nothing is remembered.
  const parts = await Promise.all(chunks(rows.flatMap((p) => (p.product_variants ?? []).map((v) => v.id))).map((ids) => supabase.rpc("get_variant_stock", { p_variant_ids: ids })));
  if (parts.some((r) => r.error)) throw new Error("Search index: stock could not be read.");
  const inStock = new Set(parts.flatMap((r) => (r.data ?? []) as { variant_id: string; in_stock: boolean }[]).filter((r) => r.in_stock).map((r) => r.variant_id));
  return [
    ...(categories ?? []).map((c): ShopSuggestion => ({ kind: "category", href: `/shop?category=${c.slug}`, title: c.name, detail: "Category", text: c.name })),
    ...(brands ?? []).map((b): ShopSuggestion => ({ kind: "brand", href: `/shop?brand=${encodeURIComponent(b.name)}`, title: b.name, detail: "Brand", text: b.name })),
    ...rows.filter((p) => (p.product_variants ?? []).some((v) => inStock.has(v.id))).map((p): ShopSuggestion => {
      const brand = p.brand?.name ?? "", category = p.category?.name ?? "";
      return { kind: "product", href: `/product/${p.slug}`, title: p.name, detail: [brand, category].filter(Boolean).join(" · "), image: p.image_urls?.[0] ?? null,
        text: `${p.name} ${brand} ${category} ${(p.product_variants ?? []).map((v) => `${v.sku} ${v.list_name ?? ""}`).join(" ")}` };
    }),
  ];
}, ["shop-search-index"], { revalidate: 60, tags: [CATALOG_TAG] });
