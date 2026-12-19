import Link from "next/link";
import { ShieldCheck, Truck } from "lucide-react";
import { CARDS_PER_PAGE, ProductGrid } from "@/components/shop/product-card";
import { Hero } from "@/components/shop/hero";
import { ViewAll } from "@/components/shop/view-all";
import { getStock, getWishlistIds, listProducts, type Product } from "@/lib/catalog";
import { CATEGORY_IMAGES, sized } from "@/lib/images";
import { getHeroBanner } from "@/lib/hero";
import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/store";
import { deliveryPromise } from "@/lib/store-types";

// Home page (Nicholas's mobile designs, 2026-12-02): Hero → Shop by Category → New Arrivals →
// Popular Now → a small trust strip; the footer follows from the layout.
// Product sections show only products with their own photo, 9 each (3 rows), and hide when there are
// none. Each "View all" opens the shop with the same order, own-photo products first. Contact, payment and delivery details live in the footer only.

const CATEGORIES = [
  { slug: "wigs", name: "Wigs" },
  { slug: "braids", name: "Braids" },
  { slug: "cosmetics", name: "Cosmetics" },
  { slug: "skincare", name: "Skincare" },
  { slug: "perfumes", name: "Perfumes" },
  { slug: "accessories", name: "Accessories" },
];

function SectionHeader({ id, title, href, label }: { id: string; title: string; href: string; label: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h2 id={id} className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>
        <span className="mt-2 block h-1 w-12 rounded-full bg-brand-600" aria-hidden />
      </div>
      <ViewAll href={href} label={label} />
    </div>
  );
}

/** A real product photo for each category (the first product in it with one), else the category picture. */
async function categoryPhotos(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("image_urls, category:categories(slug, parent:parent_id(slug))")
    .eq("is_active", true).not("image_urls", "eq", "{}").order("is_featured", { ascending: false }).limit(200);
  const photos: Record<string, string> = {};
  for (const row of (data ?? []) as unknown as { image_urls: string[]; category: { slug: string; parent: { slug: string } | null } | null }[]) {
    for (const slug of [row.category?.slug, row.category?.parent?.slug]) if (slug && !photos[slug]) photos[slug] = row.image_urls[0];
  }
  return photos;
}

export default async function HomePage() {
  const supabase = await createClient();
  const [hero, photos, newest, wishlist, { data: popularIds }, store] = await Promise.all([
    getHeroBanner(),
    categoryPhotos(),
    listProducts({ sort: "newest", withPhoto: true, limit: CARDS_PER_PAGE }),
    getWishlistIds(),
    supabase.rpc("popular_product_ids", { p_limit: 24 }),
    getStoreSettings(),
  ]);
  const trust = [
    { Icon: Truck, text: deliveryPromise(store) },
    { Icon: ShieldCheck, text: "Secure Checkout" },
  ];
  // Best sellers with their own photo, in sales order, not repeating New Arrivals.
  const ids = ((popularIds ?? []) as string[]).filter((id) => !newest.some((p) => p.id === id));
  const ranked = ids.length ? await listProducts({ ids, withPhoto: true }) : [];
  const popular = ids.map((id) => ranked.find((p) => p.id === id)).filter((p): p is Product => !!p).slice(0, CARDS_PER_PAGE);
  const stock = await getStock([...newest, ...popular].flatMap((p) => p.variants.map((v) => v.id)));

  return (
    <div className="space-y-10 sm:space-y-14">
      <Hero banner={hero} />

      <section aria-labelledby="cat-title">
        <SectionHeader id="cat-title" title="Shop by Category" href="/shop" label="All categories" />
        <div className="grid grid-cols-3 gap-3 xl:grid-cols-4">
          {CATEGORIES.map((c) => {
            const photo = photos[c.slug] ?? CATEGORY_IMAGES[c.slug];
            return (
              <Link key={c.slug} href={`/shop?category=${c.slug}`}
                className="group overflow-hidden rounded-2xl border border-line/80 bg-white shadow-[0_2px_10px_-4px_rgba(31,26,29,0.08)] transition hover:border-brand-200">
                <div className="aspect-square overflow-hidden bg-brand-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sized(photo, 320, 320)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </div>
                <p className="truncate bg-brand-50/60 px-1.5 py-2.5 text-center text-xs font-semibold tracking-tight min-[380px]:text-[13px] sm:text-base">{c.name}</p>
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

      <section aria-label="Why shop with Sparkle" className="grid grid-cols-2 divide-x divide-brand-200 rounded-2xl bg-brand-50/70 py-4">
        {trust.map(({ Icon, text }) => (
          <p key={text} className="flex flex-col items-center gap-1.5 px-2 text-center text-xs font-semibold leading-tight sm:flex-row sm:justify-center sm:text-sm">
            <Icon className="size-6 shrink-0 text-ink" strokeWidth={1.6} aria-hidden />{text}
          </p>
        ))}
      </section>
    </div>
  );
}
