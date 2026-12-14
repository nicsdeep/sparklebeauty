import Link from "next/link";
import type { Metadata } from "next";
import { Brush, Droplets, Gem, LayoutGrid, SprayCan } from "lucide-react";
import { SearchSuggest } from "@/components/search-suggest";
import { CARDS_PER_PAGE, ProductGrid } from "@/components/shop/product-card";
import { ActiveFilters, FilterButton, FilterPanel, MoreCategories, SortMenu, type ShopCategory } from "@/components/shop/shop-controls";
import { Pagination } from "@/components/admin/list-controls";
import { EmptyState, cx } from "@/components/ui";
import { getCategories, getStock, getWishlistIds, listProducts } from "@/lib/catalog";
import { applyFilters, facets as facetsOf, type ShopQuery } from "@/lib/shop-filters";
import { pageParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Shop" };

/** A simple hair silhouette (lucide has no hair icon). */
function HairIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 21c-2-3-3-7-2.5-10.5C5 6 8 3 12 3s7 3 7.5 7.5C20 14 19 18 17 21" />
      <path d="M9 20c-1-2.5-1.3-5-.8-7.5C8.7 10 10 8.5 12 8.5s3.3 1.5 3.8 4c.5 2.5.2 5-.8 7.5" />
    </svg>
  );
}
const TILE: Record<string, { Icon: typeof Brush | typeof HairIcon; label?: string }> = {
  hair: { Icon: HairIcon, label: "Hair & Wigs" },
  cosmetics: { Icon: Brush },
  skincare: { Icon: Droplets },
  perfumes: { Icon: SprayCan },
  accessories: { Icon: Gem },
};

/** Quick category tiles shown before "More" (they fit one phone-width row). */
const QUICK = 4;

/**
 * The Shop page is the product-discovery workspace (Nicholas, 2026-12-02: nothing between the
 * controls and the products): heading and count, search, one row of quick categories, Filter / Sort
 * and the active filters, then products straight away. Brands are in the Filter panel. Everything is in the URL, so Back from a
 * product returns to the same search, filters, sort, page and scroll position.
 */
export default async function ShopPage({ searchParams }: { searchParams: Promise<ShopQuery> }) {
  const sp = await searchParams;
  const [categories, allProducts, wishlist] = await Promise.all([
    getCategories(),
    listProducts({ category: sp.category, q: sp.q, sort: sp.sort }),
    getWishlistIds(),
  ]);
  let base = allProducts;
  if (sp.sort === "bestselling") {
    const supabase = await createClient();
    const { data } = await supabase.rpc("popular_product_ids", { p_limit: 48 });
    const rank = new Map(((data ?? []) as string[]).map((id, index) => [id, index]));
    base = allProducts.filter((product) => rank.has(product.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  }
  const stock = await getStock(base.flatMap((p) => p.variants.map((v) => v.id)));
  // Products with their own photo come first (a stable sort keeps each sort's order within both
  // groups), so "View all" from a home section opens with the same products the section showed.
  const filtered = applyFilters(base, sp, stock);
  const products = sp.sort?.startsWith("price-") ? filtered : [...filtered].sort((a, b) => Number(!a.image) - Number(!b.image));
  const facets = facetsOf(base, sp, stock);
  const { page } = pageParams({ page: sp.page });
  const size = CARDS_PER_PAGE;
  const shown = products.slice((page - 1) * size, page * size);

  const tree: ShopCategory[] = categories.filter((c) => !c.parent_id)
    .map((c) => ({ slug: c.slug, name: TILE[c.slug]?.label ?? c.name, children: categories.filter((ch) => ch.parent_id === c.id).map((ch) => ({ slug: ch.slug, name: ch.name })) }));
  const categoryNames = Object.fromEntries(categories.map((c) => [c.slug, TILE[c.slug]?.label ?? c.name]));
  const current = categories.find((c) => c.slug === sp.category);
  const title = current ? categoryNames[current.slug] : sp.offers === "1" ? "Offers & Deals" : sp.sort === "bestselling" ? "Best Sellers" : sp.sort === "newest" ? "New Arrivals" : "All Products";
  // The first few top categories, plus the open one if it is further down the list; the rest are under "More".
  const activeTop = tree.find((c) => sp.category === c.slug || c.children.some((ch) => ch.slug === sp.category));
  const quick = tree.slice(0, QUICK);
  if (activeTop && !quick.includes(activeTop)) quick[QUICK - 1] = activeTop;

  return (
    <div className="-mt-2 md:mt-0">
      <h1 className="text-[28px] font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-0.5 text-ink-muted">{products.length} product{products.length === 1 ? "" : "s"}</p>

      <SearchSuggest scope="shop" live id="search" placeholder="Search products, brands, categories..." defaultValue={sp.q ?? ""}
        className="mt-3 max-w-2xl" inputClassName="h-12 rounded-full border border-line bg-white text-[16px] shadow-[0_1px_6px_-2px_rgba(31,26,29,0.08)] focus:border-brand-500 [&::-webkit-search-cancel-button]:hidden" />

      {/* Quick categories: one compact row; the rest are under More */}
      <nav aria-label="Categories" className="mt-3">
        <ul className="flex justify-between gap-1 sm:justify-start sm:gap-3">
          {quick.map((c) => {
            const { Icon } = TILE[c.slug] ?? { Icon: LayoutGrid };
            const active = sp.category === c.slug || c.children.some((ch) => ch.slug === sp.category);
            return (
              <li key={c.slug}>
                <Link href={active ? "/shop" : `/shop?category=${c.slug}`} aria-current={active ? "page" : undefined} className="group flex w-[54px] shrink-0 flex-col min-[375px]:w-[62px] min-[390px]:w-[68px] items-center gap-1 text-center sm:w-[84px]">
                  <span className={cx("grid size-12 place-items-center rounded-2xl transition sm:size-14", active ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600 group-hover:bg-brand-100")}>
                    <Icon className="size-[22px]" />
                  </span>
                  <span className={cx("text-xs leading-tight sm:text-sm", active ? "font-semibold text-brand-700" : "font-medium")}>{c.name}</span>
                </Link>
              </li>
            );
          })}
          <li><MoreCategories categories={tree} /></li>
        </ul>
      </nav>

      <div className="mt-3 grid gap-6 border-t border-line pt-3 lg:grid-cols-[240px_1fr] lg:gap-8">
        <aside id="brands" className="hidden scroll-mt-40 lg:block" aria-label="Filters">
          <div className="sticky top-36"><FilterPanel categories={tree} facets={facets} /></div>
        </aside>
        <div id="products" className="min-w-0 scroll-mt-36">
          <div className="flex items-center gap-3">
            <FilterButton categories={tree} facets={facets} total={products.length} />
            <span className="hidden h-6 w-px bg-line sm:block lg:hidden" aria-hidden />
            <p className="hidden text-sm text-ink-muted lg:block">{products.length} product{products.length === 1 ? "" : "s"}</p>
            <div className="ml-auto min-w-0"><SortMenu /></div>
          </div>
          <div className="mt-2.5 empty:hidden"><ActiveFilters categoryNames={categoryNames} /></div>

          <div className="mt-3">
            {shown.length ? (
              <ProductGrid products={shown} stock={stock} wishlist={wishlist} />
            ) : (
              <EmptyState title={sp.q ? `No products found for “${sp.q}”` : "No products match these filters"}>
                Try another search or <Link href="/shop" className="font-semibold text-brand-700">clear the filters</Link>.
              </EmptyState>
            )}
          </div>
          {products.length > size && <div className="mt-6"><Pagination page={page} size={size} total={products.length} noun="products" anchor="products" /></div>}
        </div>
      </div>
    </div>
  );
}
