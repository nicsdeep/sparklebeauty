import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BadgeCheck, ChevronLeft, CircleAlert, CreditCard, MessageCircle, Star, Store, Truck } from "lucide-react";
import { AddToCart } from "@/components/shop/add-to-cart";
import { ProductGallery } from "@/components/shop/product-gallery";
import { SelectedVariantProvider } from "@/components/shop/selected-variant";
import { ProductCard, commonSize } from "@/components/shop/product-card";
import { ReviewForm } from "@/components/shop/review-form";
import { ShareButton } from "@/components/shop/share-button";
import { ViewAll } from "@/components/shop/view-all";
import { getProduct, getReviews, getStock, getWishlistIds, reviewEligibility, searchShop, soldLabel, type Review, inStockOnly } from "@/lib/catalog";
import { getUser } from "@/lib/auth";
import { getStoreSettings } from "@/lib/store";
import { deliverySummary, whatsappHref } from "@/lib/store-types";
import { formatDate } from "@/lib/format";
import { quoteCart } from "../../actions";
import { productInfo } from "@/lib/product-details";
import { cx } from "@/components/ui";

/** "You May Also Like" loads one desktop row; phones show 4 of them and tablets 3 (product-grid-short). */
const RELATED = 5;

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
  const [listed, user, store] = await Promise.all([getProduct(slug), getUser(), getStoreSettings()]);
  if (!listed) notFound();
  // Customers see only the options in stock; a product with none is not shown (inStockOnly).
  const [product] = inStockOnly([listed], await getStock(listed.variants.map((v) => v.id)));
  if (!product) notFound();

  const [wishlist, reviews, eligibility, sameCategory, sold] = await Promise.all([
    getWishlistIds(),
    getReviews(product.id),
    reviewEligibility(product.id, user?.id ?? null),
    searchShop({ category: product.category.slug }, 0, RELATED + 1).then((r) => r.products),
    soldLabel(product.id),
  ]);
  // Same category first, topped up from the parent department (e.g. other hair) if needed.
  let related = sameCategory.filter((p) => p.id !== product.id);
  if (related.length < RELATED && product.category.parentSlug) {
    const { products: more } = await searchShop({ category: product.category.parentSlug }, 0, 2 * RELATED + 1);
    related = [...related, ...more.filter((p) => p.id !== product.id && !related.some((r) => r.id === p.id))];
  }
  const [stock, quotes] = await Promise.all([
    getStock([...product.variants, ...related.flatMap((p) => p.variants)].map((v) => v.id)),
    // The viewer's price breaks per option (their wholesale/negotiated price, or 10+ units).
    quoteCart(product.variants.map((v) => ({ variant_id: v.id, quantity: 1 }))).catch(() => []),
  ]);
  const breaks = Object.fromEntries(quotes.map((q) => [q.variant_id, q.breaks]));
  related = inStockOnly(related, stock).slice(0, RELATED);

  // Only sections we have real information for (Nicholas, 2026-12-09), chosen and labelled by the
  // product's category (lib/product-details.ts, the same rules Admin's Review preview uses).
  const first = product.variants[0];
  const info = productInfo({ ...product, hair_texture: first?.hair_texture, hair_type: first?.hair_type,
    sizes: [...new Set(product.variants.map((v) => v.size).filter((x): x is string => !!x))] });
  // Up to four facts beside the price (the category is already above the name).
  const keyFacts = info.about.facts.filter(([k]) => k !== "Category").slice(0, 4);
  // One card per kind of information, in reading order; the warnings card stands out.
  const cards: { id: string; label: string; warn?: boolean; blocks: { heading?: string; text: string }[] }[] = [
    ...(info.about.text ? [{ id: "about", label: "About this product", blocks: [{ text: info.about.text }] }] : []),
    ...(info.benefits.length ? [{ id: "benefits", label: info.family === "wellness" ? "Benefits / intended use" : "Key benefits", blocks: [{ text: info.benefits.join("\n") }] }] : []),
    ...info.sections.map((sec) => ({ id: sec.id === "use" ? "how-to-use" : sec.id, label: sec.label, warn: sec.id === "important", blocks: sec.blocks })),
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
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
      {/* Photo, what it is and how to buy it, and what a buyer asks next, on one screen. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)_18rem] xl:gap-5">
        <ProductGallery images={product.images} category={product.category.slug} name={product.name}
          variantImages={Object.fromEntries(product.variants.filter((v) => v.image).map((v) => [v.id, v.image!]))} />

        <div className="rounded-3xl border border-line bg-white p-4 sm:p-5">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-brand-700">
            {product.brand}{product.brand && " · "}<span className="text-ink-muted">{[product.category.name, commonSize(product)].filter(Boolean).join(" · ")}</span>
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{product.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] empty:hidden">
            {product.review_count > 0 ? (
              <a href="#reviews" className="flex items-center gap-2 hover:text-brand-700">
                <Stars rating={product.rating} />
                <span className="font-semibold">{product.rating.toFixed(1)}</span>
                <span className="text-ink-muted">· {product.review_count} reviews</span>
              </a>
            ) : null}
            {sold && <span className="font-semibold text-ink">{sold}</span>}
          </div>
          {info.lead && <p className="mt-2 text-[16px] leading-relaxed text-ink-muted">{info.lead}</p>}

          <div className="mt-4">
            <AddToCart product={product} stock={stock} breaks={breaks} wishlisted={wishlist.includes(product.id)} />
          </div>

          {keyFacts.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-2" aria-label="Key facts">
              {keyFacts.map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-surface px-3 py-2">
                  <dt className="text-sm text-ink-muted">{k}</dt><dd className="font-semibold leading-snug">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <GoodToKnow store={store} productName={product.name} />
      </div>
      </SelectedVariantProvider>

      {cards.length > 0 && (
        <section id="product-info" aria-label="Product information" className={cx("grid scroll-mt-28 gap-4", cards.length > 1 && "md:grid-cols-2", (cards.length === 3 || cards.length > 4) && "xl:grid-cols-3")}>
          {cards.map((c) => (
            <article key={c.id} id={`panel-${c.id}`} className={c.warn ? "rounded-3xl border border-amber-fg/25 bg-amber-bg p-4 sm:p-5" : "rounded-3xl border border-line bg-white p-4 sm:p-5"}>
              <h2 className={c.warn ? "flex items-center gap-2 text-[17px] font-bold text-amber-fg" : "text-[17px] font-bold text-brand-700"}>
                {c.warn && <CircleAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />}{c.label}
              </h2>
              {c.blocks.map((b, i) => <Points key={i} heading={i > 0 ? b.heading : undefined} text={b.text} />)}
            </article>
          ))}
        </section>
      )}
      <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-28 rounded-3xl border border-line bg-white p-4 sm:p-5">
        <h2 id="reviews-title" className="mb-3 text-[17px] font-bold text-brand-700">{product.review_count > 0 ? `Reviews (${product.review_count})` : "Reviews"}</h2>
        <ReviewsPanel product={product} reviews={reviews} eligibility={eligibility} />
      </section>
      {related.length > 0 && (
        <section aria-labelledby="related-title">
          <div className="mb-3 flex items-end justify-between">
            <h2 id="related-title" className="text-xl font-bold tracking-tight sm:text-2xl">You May Also Like</h2>
            <ViewAll href={`/shop?category=${product.category.slug}`} label={`All ${product.category.name.toLowerCase()}`} />
          </div>
          {/* The shop's own cards and rows (2, 3 or 5 across), kept short: see product-grid-short. */}
          <div className="product-grid product-grid-short">
            {related.map((p) => <ProductCard key={p.id} product={p} stock={stock} wishlisted={wishlist.includes(p.id)} />)}
          </div>
        </section>
      )}
    </div>
  );
}

/** A section's text as short points, one per line or sentence, so it can be read at a glance. */
function Points({ heading, text }: { heading?: string; text: string }) {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const points = lines.length > 1 ? lines : (lines[0] ?? "").split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
  return (
    <div className="mt-2">
      {heading && <h3 className="mb-1 font-semibold">{heading}</h3>}
      {points.length > 1
        ? <ul className="list-disc space-y-1 pl-5 text-[16px] leading-relaxed text-ink marker:text-brand-600">{points.map((pt, i) => <li key={i}>{pt}</li>)}</ul>
        : <p className="text-[16px] leading-relaxed text-ink">{points[0]}</p>}
    </div>
  );
}

/** What a buyer asks next: delivery, how to pay, where to collect, and one tap to ask the shop. */
function GoodToKnow({ store, productName }: { store: Awaited<ReturnType<typeof getStoreSettings>>; productName: string }) {
  const rows = [
    { Icon: Truck, label: "Delivery", text: deliverySummary(store) },
    { Icon: CreditCard, label: "Pay with", text: "M-Pesa, card, or cash when you receive it" },
    { Icon: Store, label: "Collect", text: `${store.address}. ${store.hours}` },
  ];
  return (
    <aside aria-labelledby="good-to-know" className="rounded-3xl border border-line bg-white p-4 sm:p-5 lg:col-span-2 xl:col-span-1">
      <h2 id="good-to-know" className="text-[17px] font-bold text-brand-700">Good to know</h2>
      <ul className="mt-1 divide-y divide-line lg:grid lg:grid-cols-3 lg:gap-5 lg:divide-y-0 xl:block xl:divide-y">
        {rows.map(({ Icon, label, text }) => (
          <li key={label} className="flex gap-3 py-2.5 text-[15px] leading-snug">
            <Icon className="mt-0.5 size-5 shrink-0 text-brand-600" strokeWidth={1.75} aria-hidden />
            <span><span className="font-semibold">{label}:</span> <span className="text-ink-muted">{text}</span></span>
          </li>
        ))}
      </ul>
      {store.whatsapp_number && (
        <a href={whatsappHref(store.whatsapp_number, `Hello Sparkle, I have a question about ${productName}.`)} target="_blank" rel="noopener"
          className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-mint-solid px-4 py-2 text-center font-semibold text-white hover:opacity-90">
          <MessageCircle className="size-5" strokeWidth={1.75} aria-hidden /> Ask about this product on WhatsApp
        </a>
      )}
    </aside>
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
