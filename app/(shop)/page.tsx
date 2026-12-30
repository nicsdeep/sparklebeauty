import Link from "next/link";
import { BadgeCheck, ChevronRight, LayoutGrid, PackageOpen, ShieldCheck } from "lucide-react";
import { SearchSuggest } from "@/components/search-suggest";
import { CATEGORY_ICONS } from "@/components/shop/category-icons";
import { ProductGrid, ProductRow } from "@/components/shop/product-card";
import { cardsPerPage, cardsPerRow, cardsPerScrollRow } from "@/lib/cards";
import { Hero } from "@/components/shop/hero";
import { ViewAll } from "@/components/shop/view-all";
import { getStock, getWishlistIds, inStockOnly, listProducts, searchShop, type Product } from "@/lib/catalog";
import { CATEGORY_IMAGES, isStockPhoto, sized } from "@/lib/images";
import { getHeroBanner } from "@/lib/hero";
import { createClient } from "@/lib/supabase/server";

// Home page. Phones (Nicholas's mobile designs, 2026-12-02): Hero → trust strip → Shop by Category →
// New Arrivals → Popular Now. Desktops follow the approved storefront reference (2026-12-21): a category
// list beside the search bar and hero, then the same sections across the full width.
// Product sections show only products with their own photo (10 on phones and desktops, 9 on tablets)
// and hide when there are none. Each "View all" opens the shop with the same order, own-photo products first.

/** The storefront's categories, in the order of the desktop category list and the Shop by Category tiles. */
const CATEGORIES = [
  { slug: "wigs", name: "Wigs" },
  { slug: "braids", name: "Braids" },
  { slug: "hair-care", name: "Hair Care" },
  { slug: "cosmetics", name: "Cosmetics" },
  { slug: "skincare", name: "Skincare" },
  { slug: "personal-care", name: "Personal Care" },
  { slug: "perfumes", name: "Perfumes" },
  { slug: "health-wellness", name: "Health and Wellness" },
  { slug: "accessories", name: "Accessories" },
];

/** A section title on a Sparkle pink bar, with its "View all" pill. */
function SectionHeader({ id, title, href, label }: { id: string; title: string; href: string; label: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-brand-600 px-4 py-3 text-white shadow-[0_8px_20px_-12px_rgba(208,35,122,0.7)] sm:px-6">
      <h2 id={id} className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
      <ViewAll href={href} label={label} onBrand />
    </div>
  );
}

/** A real product photo for each category (the first product in it with one), else the category picture. */
async function categoryPhotos(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("image_urls, category:categories(slug, parent:parent_id(slug))")
    .eq("is_active", true).not("image_urls", "eq", "{}").order("is_featured", { ascending: false }).limit(2000);
  const photos: Record<string, string> = {};
  for (const row of (data ?? []) as unknown as { image_urls: string[]; category: { slug: string; parent: { slug: string } | null } | null }[]) {
    if (isStockPhoto(row.image_urls[0])) continue;
    for (const slug of [row.category?.slug, row.category?.parent?.slug]) if (slug && !photos[slug]) photos[slug] = row.image_urls[0];
  }
  return photos;
}

/** Extra New Arrivals read, so the section stays full when a few of the newest are sold out. */
const SPARE = 10;

export default async function HomePage() {
  const supabase = await createClient();
  const [perSection, perRow, perScroll] = await Promise.all([cardsPerPage(), cardsPerRow(), cardsPerScrollRow()]);
  const [hero, photos, latest, wishlist, { data: popularIds }] = await Promise.all([
    getHeroBanner(),
    categoryPhotos(),
    listProducts({ sort: "newest", withPhoto: true, limit: perSection + SPARE }),
    getWishlistIds(),
    supabase.rpc("popular_product_ids", { p_limit: 24 }),
  ]);
  // One row per category, in stock only, that scrolls sideways (remembered searches: lib/catalog.ts).
  const shelves = (await Promise.all(CATEGORIES.map(async (c) => ({ ...c, products: (await searchShop({ category: c.slug }, 0, perScroll)).products }))))
    .filter((c) => c.products.length >= perRow);
  const trust = [
    { Icon: ShieldCheck, title: "Secure Payments", text: "M-Pesa, card or cash", href: "/policies" },
    { Icon: BadgeCheck, title: "Trusted Store", text: "Original products, trusted brands", href: "/shop#brands" },
    { Icon: PackageOpen, title: "Easy Returns", text: "See our return policy", href: "/returns" },
  ];
  // Best sellers with their own photo, in sales order, not repeating New Arrivals.
  // Only what is in stock is shown (lib/catalog.ts inStockOnly).
  const ranked = popularIds?.length ? await listProducts({ ids: popularIds as string[], withPhoto: true }) : [];
  const stock = await getStock([...latest, ...ranked, ...shelves.flatMap((c) => c.products)].flatMap((p) => p.variants.map((v) => v.id)));
  const newest = inStockOnly(latest, stock).slice(0, perSection);
  const inStock = inStockOnly(ranked, stock);
  const best = ((popularIds ?? []) as string[]).filter((id) => !newest.some((p) => p.id === id))
    .map((id) => inStock.find((p) => p.id === id)).filter((p): p is Product => !!p).slice(0, perSection);
  // Whole rows only: a part-filled last row is left out.
  const popular = best.slice(0, best.length - (best.length % perRow));

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Desktop: the category list beside the search bar and hero. Phones and tablets: the hero alone. */}
      <div className="lg:grid lg:grid-cols-[clamp(15rem,17vw,20rem)_minmax(0,1fr)] lg:gap-5">
        <nav aria-label="All categories" className="hidden overflow-hidden rounded-2xl border border-line/70 bg-white shadow-[0_6px_24px_-14px_rgba(31,26,29,0.25)] lg:flex lg:flex-col">
          <Link href="/shop" className="flex items-center gap-3 bg-brand-600 px-5 py-3.5 text-lg font-bold text-white hover:bg-brand-700">
            <LayoutGrid className="size-5" aria-hidden /> All Categories
          </Link>
          <ul className="flex flex-1 flex-col justify-between px-2 py-1.5">
            {CATEGORIES.map((c) => {
              const Icon = CATEGORY_ICONS[c.slug];
              return (
                <li key={c.slug} className="border-b border-line/70 last:border-0">
                  <Link href={`/shop?category=${c.slug}`} className="group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-bold text-ink transition-colors hover:bg-brand-50 hover:text-brand-700">
                    <Icon className="size-5 shrink-0 text-brand-600" aria-hidden />
                    <span className="flex-1 truncate">{c.name}</span>
                    <ChevronRight className="size-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-4">
          <SearchSuggest scope="shop" button className="hidden lg:block" placeholder="Search for wigs, braids, cosmetics, skincare, supplements…"
            inputClassName="h-[3.25rem] rounded-xl border border-line bg-white text-base shadow-sm focus:border-brand-500" />
          <Hero banner={hero} />
        </div>
      </div>

      <section aria-label="Why shop with Sparkle"
        className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line/70 bg-white px-1 py-3 shadow-[0_6px_24px_-16px_rgba(31,26,29,0.25)] lg:py-4">
        {trust.map(({ Icon, title, text, href }) => (
          <Link key={title} href={href} className="group flex flex-col items-center gap-2 px-2 text-center sm:flex-row sm:justify-center sm:gap-4 sm:text-left">
            <Icon className="size-8 shrink-0 text-brand-600 sm:size-9" strokeWidth={1.6} aria-hidden />
            <span>
              <span className="block text-sm font-bold text-ink group-hover:text-brand-700 sm:text-base">{title}</span>
              <span className="block text-xs text-ink-muted sm:text-sm">{text}</span>
            </span>
          </Link>
        ))}
      </section>

      <section aria-labelledby="cat-title">
        <SectionHeader id="cat-title" title="Shop by Category" href="/shop" label="All categories" />
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
          {CATEGORIES.map((c) => {
            const photo = photos[c.slug] ?? CATEGORY_IMAGES[c.slug];
            return (
              <Link key={c.slug} href={`/shop?category=${c.slug}`}
                className="group overflow-hidden rounded-2xl border border-line/70 bg-white shadow-[0_4px_16px_-10px_rgba(31,26,29,0.2)] transition hover:-translate-y-0.5 hover:border-brand-200">
                <div className="aspect-square overflow-hidden bg-brand-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sized(photo, 320, 320)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </div>
                <p className="truncate px-1.5 py-2.5 text-center text-xs font-bold tracking-tight min-[380px]:text-[13px] sm:text-[15px]">{c.name}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {newest.length > 0 && (
        <section aria-labelledby="new-title">
          <SectionHeader id="new-title" title="New Arrivals" href="/shop?sort=newest" label="All new arrivals" />
          <ProductGrid products={newest} stock={stock} wishlist={wishlist} />
        </section>
      )}

      {popular.length > 0 && (
        <section aria-labelledby="popular-title">
          <SectionHeader id="popular-title" title="Popular Now" href="/shop?sort=bestselling" label="All best sellers" />
          <ProductGrid products={popular} stock={stock} wishlist={wishlist} />
        </section>
      )}

      {/* Each category as one row to swipe or arrow through; "View all" opens its Shop page. */}
      {shelves.map((c) => {
        const products = inStockOnly(c.products, stock);
        return products.length >= perRow && (
          <section key={c.slug} aria-labelledby={`shelf-${c.slug}`}>
            <SectionHeader id={`shelf-${c.slug}`} title={c.name} href={`/shop?category=${c.slug}`} label={`All ${c.name.toLowerCase()}`} />
            <ProductRow label={c.name} products={products} stock={stock} wishlist={wishlist} />
          </section>
        );
      })}
    </div>
  );
}
