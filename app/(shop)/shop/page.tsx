import Link from "next/link";
import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";
import { CATEGORY_ICONS } from "@/components/shop/category-icons";
import { SearchSuggest } from "@/components/search-suggest";
import { ProductGrid } from "@/components/shop/product-card";
import { cardsPerShopPage } from "@/lib/cards";
import { categoryIcon, categoryName, categoryTile } from "@/components/shop/category-tile";
import { ActiveFilters, FilterButton, FilterPanel, MoreCategories, SortMenu, type ShopCategory } from "@/components/shop/shop-controls";
import { Pagination } from "@/components/admin/list-controls";
import { EmptyState } from "@/components/ui";
import { getCategories, getStock, getWishlistIds, searchShop, inStockOnly } from "@/lib/catalog";
import type { ShopQuery } from "@/lib/shop-filters";
import { pageParams } from "@/lib/pagination";

export const metadata: Metadata = { title: "Shop" };

const TILE: Record<string, { Icon: (typeof CATEGORY_ICONS)[string]; label?: string }> = {
  hair: { Icon: CATEGORY_ICONS.hair, label: "Hair and Wigs" },
  cosmetics: { Icon: CATEGORY_ICONS.cosmetics },
  skincare: { Icon: CATEGORY_ICONS.skincare },
  perfumes: { Icon: CATEGORY_ICONS.perfumes },
  accessories: { Icon: CATEGORY_ICONS.accessories },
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
  const { page } = pageParams({ page: sp.page });
  const size = await cardsPerShopPage();
  // The database filters, sorts and pages (best sellers first for ?sort=bestselling; products with
  // their own photo first except in price sorts), so the page reads only the products it shows.
  const [categories, { products: found, total, facets }, wishlist] = await Promise.all([
    getCategories(),
    searchShop(sp, (page - 1) * size, size),
    getWishlistIds(),
  ]);
  const stock = await getStock(found.flatMap((p) => p.variants.map((v) => v.id)));
  const shown = inStockOnly(found, stock);

  const tree: ShopCategory[] = categories.filter((c) => !c.parent_id)
    .map((c) => ({ slug: c.slug, name: TILE[c.slug]?.label ?? c.name, children: categories.filter((ch) => ch.parent_id === c.id).map((ch) => ({ slug: ch.slug, name: ch.name })) }));
  const categoryNames = Object.fromEntries(categories.map((c) => [c.slug, TILE[c.slug]?.label ?? c.name]));
  const current = categories.find((c) => c.slug === sp.category);
  const title = current ? categoryNames[current.slug] : sp.offers === "1" ? "Offers and Deals" : sp.sort === "bestselling" ? "Best Sellers" : sp.sort === "newest" ? "New Arrivals" : "All Products";
  // The first few top categories, plus the open one if it is further down the list; the rest are under "More".
  const activeTop = tree.find((c) => sp.category === c.slug || c.children.some((ch) => ch.slug === sp.category));
  const quick = tree.slice(0, QUICK);
  if (activeTop && !quick.includes(activeTop)) quick[QUICK - 1] = activeTop;

  return (
    // Back shares the title's line (Nicholas, 2027-01-02): the page starts on the line the shop layout gives its Back button.
    <div className="-mt-11">
      {/* Compact: Back and the title share a line, and on a computer so does the search, which stays centred on the page at its one width. */}
      <div className="lg:grid lg:grid-cols-[1fr_minmax(0,48rem)_1fr] lg:items-center lg:gap-4">
        <div className="flex min-h-9 flex-wrap items-center gap-x-3 pl-[5.75rem] lg:block">
          <h1 className="text-2xl font-bold leading-tight tracking-tight">{title}</h1>
          <p className="text-ink-muted lg:text-sm">{total} product{total === 1 ? "" : "s"}</p>
        </div>
        {/* The one shop search: the same box, Search button and Sparkle AI, at the same width, as on the home page and above every other shop page. */}
        <SearchSuggest scope="shop" button live id="search" placeholder="Search for wigs, braids, skincare…" defaultValue={sp.q ?? ""}
          className="mx-auto mt-2 w-full max-w-3xl lg:mt-0" inputClassName="h-12 rounded-full border border-line bg-white text-base focus:border-brand-500 [&::-webkit-search-cancel-button]:hidden" />
      </div>

      {/* Quick categories: small tiles on a phone, one row of equal buttons across the page from tablets up; the rest are under More. */}
      <nav aria-label="Categories" className="mt-2.5">
        <ul className="grid grid-cols-5 gap-1 sm:gap-3">
          {quick.map((c) => {
            const { Icon } = TILE[c.slug] ?? { Icon: LayoutGrid };
            const active = sp.category === c.slug || c.children.some((ch) => ch.slug === sp.category);
            return (
              <li key={c.slug}>
                <Link href={active ? "/shop" : `/shop?category=${c.slug}`} aria-current={active ? "page" : undefined} className={categoryTile(active)}>
                  <span className={categoryIcon(active)}><Icon className="size-[22px] sm:size-5" /></span>
                  <span className={categoryName(active)}>{c.name}</span>
                </Link>
              </li>
            );
          })}
          <li><MoreCategories categories={tree} /></li>
        </ul>
      </nav>

      <div className="mt-3 grid gap-6 lg:grid-cols-[240px_1fr] lg:gap-6">
        <aside id="brands" className="hidden scroll-mt-40 lg:block" aria-label="Filters">
          <div className="sticky top-36 rounded-2xl border border-line p-4"><FilterPanel categories={tree} facets={facets} /></div>
        </aside>
        <div id="products" className="min-w-0 scroll-mt-36">
          <div className="flex items-center gap-3">
            <FilterButton categories={tree} facets={facets} total={total} />
            <span className="hidden h-6 w-px bg-line sm:block lg:hidden" aria-hidden />
            <p className="hidden text-base font-bold lg:block">{total} Product{total === 1 ? "" : "s"}</p>
            <div className="ml-auto min-w-0"><SortMenu /></div>
          </div>
          <div className="mt-2.5 empty:hidden"><ActiveFilters categoryNames={categoryNames} /></div>

          <div className="mt-3">
            {shown.length ? (
              <ProductGrid products={shown} stock={stock} wishlist={wishlist} long />
            ) : (
              <EmptyState title={sp.q ? `No products found for “${sp.q}”` : "No products match these filters"}>
                Try another search or <Link href="/shop" className="font-semibold text-brand-700">clear the filters</Link>.
              </EmptyState>
            )}
          </div>
          {total > size && <div className="mt-6"><Pagination page={page} size={size} total={total} noun="products" anchor="products" /></div>}
        </div>
      </div>
    </div>
  );
}
