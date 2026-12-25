import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BadgeCheck, Check, ChevronLeft, Star, Store, Truck } from "lucide-react";
import { AddToCart } from "@/components/shop/add-to-cart";
import { ProductGallery } from "@/components/shop/product-gallery";
import { SelectedVariantProvider } from "@/components/shop/selected-variant";
import { CARDS_PER_PAGE, ProductMiniCard, commonSize } from "@/components/shop/product-card";
import { ProductTabs, type ProductTab } from "@/components/shop/product-tabs";
import { ReviewForm } from "@/components/shop/review-form";
import { ShareButton } from "@/components/shop/share-button";
import { ViewAll } from "@/components/shop/view-all";
import { getProduct, getReviews, getStock, getWishlistIds, reviewEligibility, searchShop, soldLabel, type Review, inStockOnly } from "@/lib/catalog";
import { getUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { quoteCart } from "../../actions";
import { getStoreSettings } from "@/lib/store";
import { deliveryPromise, deliverySummary } from "@/lib/store-types";
import { productInfo } from "@/lib/product-details";
import { cx } from "@/components/ui";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  return { title: product?.name ?? "Product", description: product?.details.short_description ?? product?.description ?? undefined };
}

function Stars({ rating, size = "size-4" }: { rating: number; size?: string }) {
  return (
    <span className="flex" aria-label={`Rated ${rating.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={i <= Math.round(rating) ? `${size} fill-amber-400 text-amber-400` : `${size} text-line`} aria-hidden />
      ))}
    </span>
  );
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params;
  const [listed, user] = await Promise.all([getProduct(slug), getUser()]);
  if (!listed) notFound();
  // Customers see only the options in stock; a product with none is not shown (inStockOnly).
  const [product] = inStockOnly([listed], await getStock(listed.variants.map((v) => v.id)));
  if (!product) notFound();

  const [store, wishlist, reviews, eligibility, sameCategory, sold] = await Promise.all([
    getStoreSettings(),
    getWishlistIds(),
    getReviews(product.id),
    reviewEligibility(product.id, user?.id ?? null),
    searchShop({ category: product.category.slug }, 0, CARDS_PER_PAGE + 1).then((r) => r.products),
    soldLabel(product.id),
  ]);
  // Same category first, topped up from the parent department (e.g. other hair) if needed.
  let related = sameCategory.filter((p) => p.id !== product.id);
  if (related.length < CARDS_PER_PAGE && product.category.parentSlug) {
    const { products: more } = await searchShop({ category: product.category.parentSlug }, 0, 2 * CARDS_PER_PAGE + 1);
    related = [...related, ...more.filter((p) => p.id !== product.id && !related.some((r) => r.id === p.id))];
  }
  const [stock, quotes] = await Promise.all([
    getStock([...product.variants, ...related.flatMap((p) => p.variants)].map((v) => v.id)),
    // The viewer's price breaks per option (their wholesale/negotiated price, or 10+ units).
    quoteCart(product.variants.map((v) => ({ variant_id: v.id, quantity: 1 }))).catch(() => []),
  ]);
  const breaks = Object.fromEntries(quotes.map((q) => [q.variant_id, q.breaks]));
  related = inStockOnly(related, stock).slice(0, CARDS_PER_PAGE);

  // Only sections we have real information for (Nicholas, 2026-12-09), chosen and labelled by the
  // product's category (lib/product-details.ts, the same rules Admin's Review preview uses).
  const first = product.variants[0];
  const info = productInfo({ ...product, hair_texture: first?.hair_texture, hair_type: first?.hair_type,
    sizes: [...new Set(product.variants.map((v) => v.size).filter((x): x is string => !!x))] });
  const prose = "whitespace-pre-line text-[16px] leading-relaxed text-ink-muted";
  const tabs: ProductTab[] = [
    {
      id: "about", label: "About this product",
      content: (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:gap-8">
          {info.about.text && <p className={prose}>{info.about.text}</p>}
          <dl className={cx("grid content-start gap-3 text-[15px]", !info.about.text && "md:col-span-2")}>
            {info.about.facts.map(([k, v]) => (
              <div key={k} className="flex gap-2"><dt className="shrink-0 font-semibold">{k}:</dt><dd className="min-w-0 text-ink-muted">{v}</dd></div>
            ))}
          </dl>
        </div>
      ),
    },
    ...info.sections.map((sec) => ({
      id: sec.id === "use" ? "how-to-use" : sec.id, label: sec.label,
      content: (
        <div className="space-y-4">
          {sec.blocks.map((b, i) => (
            <div key={i}>{b.heading && <h3 className="mb-1 font-semibold">{b.heading}</h3>}<p className={prose}>{b.text}</p></div>
          ))}
        </div>
      ),
    })),
    {
      id: "reviews",
      label: product.review_count > 0 ? `Reviews (${product.review_count})` : "Reviews",
      content: <ReviewsPanel product={product} reviews={reviews} eligibility={eligibility} />,
    },
  ];

  return (
    <div className="space-y-10 lg:space-y-14">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-muted" aria-label="Breadcrumb">
          <Link href="/" className="max-sm:hidden hover:text-brand-700">Home</Link><span className="max-sm:hidden" aria-hidden>/</span>
          <Link href="/shop" className="max-sm:hidden hover:text-brand-700">Shop</Link><span className="max-sm:hidden" aria-hidden>/</span>
          {product.category.parentSlug && (
            <><Link href={`/shop?category=${product.category.parentSlug}`} className="capitalize max-sm:hidden hover:text-brand-700">{product.category.parentSlug}</Link><span className="max-sm:hidden" aria-hidden>/</span></>
          )}
          <Link href={`/shop?category=${product.category.slug}`} className="inline-flex items-center gap-1 font-semibold text-brand-700 sm:font-normal sm:text-ink-muted sm:hover:text-brand-700"><ChevronLeft className="size-4 sm:hidden" aria-hidden />{product.category.name}</Link><span className="max-sm:hidden" aria-hidden>/</span>
          <span className="font-medium text-ink max-sm:hidden" aria-current="page">{product.name}</span>
        </nav>
        <ShareButton title={product.name} />
      </div>

      <SelectedVariantProvider initial={(product.variants.find((v) => stock[v.id]?.inStock) ?? product.variants[0]).id}>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
        <ProductGallery images={product.images} category={product.category.slug} name={product.name}
          variantImages={Object.fromEntries(product.variants.filter((v) => v.image).map((v) => [v.id, v.image!]))} />

        <div>
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-brand-700">
            {product.brand}{product.brand && " · "}<span className="text-ink-muted">{[product.category.name, commonSize(product)].filter(Boolean).join(" · ")}</span>
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{product.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px]">
            {product.review_count > 0 ? (
              <a href="#product-info" className="flex items-center gap-2 hover:text-brand-700">
                <Stars rating={product.rating} />
                <span className="font-semibold">{product.rating.toFixed(1)}</span>
                <span className="text-ink-muted">· {product.review_count} reviews</span>
              </a>
            ) : (
              <span className="text-ink-muted">No reviews yet</span>
            )}
            {sold && <span className="font-semibold text-ink">{sold}</span>}
          </div>
          {info.lead && <p className="mt-4 text-[16px] leading-relaxed text-ink-muted">{info.lead}</p>}

          <div className="mt-6">
            <AddToCart product={product} stock={stock} breaks={breaks} wishlisted={wishlist.includes(product.id)} />
          </div>

          {info.benefits.length > 0 && (
            <ul className="mt-6 grid gap-3 sm:grid-cols-3" aria-label={info.family === "wellness" ? "Benefits / intended use" : "Key benefits"}>
              {info.benefits.slice(0, 6).map((b) => (
                <li key={b} className="flex items-center gap-3 rounded-2xl border border-line p-3.5 text-[15px] font-semibold leading-snug">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"><Check className="size-5" aria-hidden /></span>
                  {b}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 grid gap-4 rounded-2xl bg-brand-50/70 p-4 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-brand-100 sm:p-5">
            <div className="flex gap-3 sm:pr-5">
              <Truck className="size-6 shrink-0 text-brand-600" aria-hidden />
              <p className="text-sm leading-relaxed"><strong className="text-[15px]">Delivery</strong><br /><span className="text-ink-muted">{deliveryPromise(store)}. {deliverySummary(store)}.</span></p>
            </div>
            <div className="flex gap-3 sm:pl-5">
              <Store className="size-6 shrink-0 text-brand-600" aria-hidden />
              <p className="text-sm leading-relaxed"><strong className="text-[15px]">Free Pickup</strong><br /><span className="text-ink-muted">Collect from our shop in {store.address}. {store.hours}.</span></p>
            </div>
          </div>
        </div>
      </div>
      </SelectedVariantProvider>

      <div className="grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:gap-12">
        <section id="product-info" aria-label="Product information" className="scroll-mt-28">
          <ProductTabs tabs={tabs} />
        </section>
        {related.length > 0 && (
          <section aria-labelledby="related-title">
            <div className="mb-4 flex items-end justify-between">
              <h2 id="related-title" className="text-2xl font-bold tracking-tight">You May Also Like</h2>
              <ViewAll href={`/shop?category=${product.category.slug}`} label={`All ${product.category.name.toLowerCase()}`} />
            </div>
            {/* Compact cards, one row of four: beside the tabs on wide screens (same height), below them otherwise. */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {related.map((p) => <ProductMiniCard key={p.id} product={p} stock={stock} wishlisted={wishlist.includes(p.id)} />)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function ReviewsPanel({ product, reviews, eligibility }: {
  product: { id: string; slug: string; rating: number; review_count: number };
  reviews: Review[];
  eligibility: Awaited<ReturnType<typeof reviewEligibility>>;
}) {
  return (
    <div className="space-y-6">
      {product.review_count > 0 && (
        <div className="flex items-center gap-4">
          <span className="text-5xl font-extrabold tracking-tight">{product.rating.toFixed(1)}</span>
          <div>
            <Stars rating={product.rating} size="size-5" />
            <p className="mt-1 text-sm text-ink-muted">Based on {product.review_count} ratings</p>
          </div>
        </div>
      )}

      {reviews.length > 0 ? (
        <ul className="divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="py-4 first:pt-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars rating={r.rating} />
                <span className="font-semibold">{r.reviewer_name}</span>
                <span className="flex items-center gap-1 text-sm text-mint-fg"><BadgeCheck className="size-4" aria-hidden /> Verified buyer</span>
                <span className="text-sm text-ink-muted">{formatDate(r.created_at)}</span>
              </div>
              <p className="mt-2 leading-relaxed text-ink-muted">{r.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{product.review_count > 0 ? "No written reviews yet." : "No reviews yet. Be the first to review this product."}</p>
      )}

      {eligibility === "eligible" && <ReviewForm productId={product.id} slug={product.slug} />}
      {eligibility === "signin" && (
        <p className="text-sm text-ink-muted">
          Bought this? <Link href={`/login?next=/product/${product.slug}`} className="font-semibold text-brand-700">Sign in</Link> to write a review.
        </p>
      )}
      {eligibility === "not-bought" && <p className="text-sm text-ink-muted">You can review this product once an order with it has been delivered.</p>}
      {eligibility === "reviewed" && <p className="text-sm text-ink-muted">Thank you for reviewing this product.</p>}
    </div>
  );
}
