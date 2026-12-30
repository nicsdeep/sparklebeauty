import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BadgeCheck, ChevronLeft, CircleAlert, MessageCircle, Star } from "lucide-react";
import { AddToCart } from "@/components/shop/add-to-cart";
import { ProductGallery } from "@/components/shop/product-gallery";
import { SelectedVariantProvider } from "@/components/shop/selected-variant";
import { ProductCard, commonSize } from "@/components/shop/product-card";
import { ReviewForm } from "@/components/shop/review-form";
import { ShareButton } from "@/components/shop/share-button";
import { ViewAll } from "@/components/shop/view-all";
import { getProduct, getReviews, getStock, getWishlistIds, reviewEligibility, searchShop, soldLabel, type Review, inStockOnly } from "@/lib/catalog";
import { getUser } from "@/lib/auth";
import { cardsPerRow } from "@/lib/cards";
import { headers } from "next/headers";
import { getStoreSettings } from "@/lib/store";
import { whatsappHref } from "@/lib/store-types";
import { formatDate, kes } from "@/lib/format";
import { variantLabel } from "@/lib/variant";
import { quoteCart } from "../../actions";
import { productInfo } from "@/lib/product-details";

/** "You May Also Like" is ten whole rows of this screen's row size (Nicholas, 2026-12-31): 20, 30 or 70 products. */
const RELATED_ROWS = 10;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  const description = product?.details.short_description ?? product?.description ?? undefined;
  // The photo, name and line that WhatsApp and other apps show when the page's link is shared.
  return { title: product?.name ?? "Product", description,
    openGraph: product ? { title: product.name, description, images: product.image ? [product.image] : undefined } : undefined };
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

  const RELATED = (await cardsPerRow()) * RELATED_ROWS;
  const [wishlist, reviews, eligibility, sameCategory, sold] = await Promise.all([
    getWishlistIds(),
    getReviews(product.id),
    reviewEligibility(product.id, user?.id ?? null),
    searchShop({ category: product.category.slug }, 0, RELATED + 1).then((r) => r.products),
    soldLabel(product.id),
  ]);
  // The closest first, from the shop's own records (no AI): the same kind of product by the same
  // brand, then the rest of its category, then the rest of its department (e.g. other hair), again
  // with the same brand first.
  const sameBrandFirst = (list: typeof sameCategory) => (product.brand
    ? [...list.filter((p) => p.brand === product.brand), ...list.filter((p) => p.brand !== product.brand)] : list);
  let related = sameBrandFirst(sameCategory.filter((p) => p.id !== product.id));
  if (related.length < RELATED && product.category.parentSlug) {
    const { products: more } = await searchShop({ category: product.category.parentSlug }, 0, 2 * RELATED + 1);
    related = [...related, ...sameBrandFirst(more.filter((p) => p.id !== product.id && !related.some((r) => r.id === p.id)))];
  }
  const [stock, quotes] = await Promise.all([
    getStock([...product.variants, ...related.flatMap((p) => p.variants)].map((v) => v.id)),
    // The viewer's price breaks per option (their wholesale/negotiated price, or 10+ units).
    quoteCart(product.variants.map((v) => ({ variant_id: v.id, quantity: 1 }))).catch(() => []),
  ]);
  const breaks = Object.fromEntries(quotes.map((q) => [q.variant_id, q.breaks]));
  related = inStockOnly(related, stock).slice(0, RELATED);
  const perRow = RELATED / RELATED_ROWS;
  if (related.length > perRow) related = related.slice(0, related.length - (related.length % perRow));
  // The page's own address, so a WhatsApp question carries a link the shop can open.
  const prices = product.variants.map((v) => v.price);
  const fromPrice = `${Math.min(...prices) < Math.max(...prices) ? "From " : ""}${kes(Math.min(...prices))}`;
  const h = await headers();
  const pageUrl = `https://${h.get("x-forwarded-host") ?? h.get("host")}/product/${product.slug}`;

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
    <div className="space-y-3 lg:space-y-4">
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
      {/* One screen, no boxes (Nicholas, 2026-12-30): the photo, what it is and how to buy it with
          delivery and paying under the buttons, and the product's information beside them. */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,27rem)_minmax(0,1.1fr)_minmax(0,1fr)] xl:gap-6">
        <ProductGallery images={product.images} category={product.category.slug} name={product.name}
          variantImages={Object.fromEntries(product.variants.filter((v) => v.image).map((v) => [v.id, v.image!]))}
          options={product.variants.filter((v) => stock[v.id]?.inStock).map((v) => ({ id: v.id, label: variantLabel(v) }))} />

        <div>
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-brand-700">
            {product.brand}{product.brand && " · "}<span className="text-ink-muted">{[product.category.name, commonSize(product)].filter(Boolean).join(" · ")}</span>
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight sm:text-3xl">{product.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] empty:hidden">
            {product.review_count > 0 ? (
              <a href="#reviews" className="flex items-center gap-2 hover:text-brand-700">
                <Stars rating={product.rating} />
                <span className="font-semibold">{product.rating.toFixed(1)}</span>
                <span className="text-ink-muted">· {product.review_count} reviews</span>
              </a>
            ) : null}
            {sold && <span className="font-semibold text-ink">{sold}</span>}
          </div>
          {info.lead && <p className="mt-0.5 text-[16px] leading-snug text-ink-muted">{info.lead}</p>}

          <div className="mt-1.5">
            <AddToCart product={product} stock={stock} breaks={breaks} wishlisted={wishlist.includes(product.id)} />
          </div>

          {keyFacts.length > 0 && (
            <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px]" aria-label="Key facts">
              {keyFacts.map(([k, v]) => (
                <div key={k} className="flex gap-1.5"><dt className="text-ink-muted">{k}:</dt><dd className="font-semibold">{v}</dd></div>
              ))}
            </dl>
          )}
          {store.whatsapp_number && <AskOnWhatsApp number={store.whatsapp_number} name={product.name} price={fromPrice} url={pageUrl} />}
        </div>

        {cards.length > 0 && (
          <section id="product-info" aria-label="Product information"
            className="scroll-mt-28 gap-x-6 sm:columns-2 lg:col-span-2 xl:col-span-1 xl:border-l xl:border-line xl:pl-6">
            {/* Two columns that each pack their sections one under the other, so a short section
                beside a long one leaves no empty space (Nicholas, 2026-12-31). */}
            {cards.map((c) => (
              <article key={c.id} id={`panel-${c.id}`} className="mb-3 break-inside-avoid border-b border-line pb-3">
                <h2 className={c.warn ? "flex items-center gap-1.5 text-[17px] font-bold text-amber-fg" : "text-[17px] font-bold text-brand-700"}>
                  {c.warn && <CircleAlert className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />}{c.label}
                </h2>
                {c.blocks.map((b, i) => <Points key={i} heading={i > 0 ? b.heading : undefined} text={b.text} />)}
              </article>
            ))}
          </section>
        )}
      </div>
      </SelectedVariantProvider>

      <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-28 border-t border-line pt-4">
        <h2 id="reviews-title" className="mb-2 text-[17px] font-bold text-brand-700">{product.review_count > 0 ? `Reviews (${product.review_count})` : "Reviews"}</h2>
        <ReviewsPanel product={product} reviews={reviews} eligibility={eligibility} />
      </section>
      {related.length > 0 && (
        <section aria-labelledby="related-title">
          <div className="mb-3 flex items-end justify-between">
            <h2 id="related-title" className="text-xl font-bold tracking-tight sm:text-2xl">You May Also Like</h2>
            <ViewAll href={`/shop?category=${product.category.slug}`} label={`All ${product.category.name.toLowerCase()}`} />
          </div>
          {/* The shop's own cards and rows (2, 3 or 7 across), in whole rows. */}
          <div className="product-grid">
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
    <div className="mt-1">
      {heading && <h3 className="mb-0.5 font-semibold">{heading}</h3>}
      {points.length > 1
        ? <ul className="list-disc space-y-0.5 pl-5 text-[15px] leading-snug text-ink marker:text-brand-600">{points.map((pt, i) => <li key={i}>{pt}</li>)}</ul>
        : <p className="text-[15px] leading-snug text-ink">{points[0]}</p>}
    </div>
  );
}

/**
 * One tap to ask the shop about this product. The message names the product, its price and its
 * page, so whoever answers opens exactly what the customer is looking at. Delivery, paying and
 * collecting are not repeated here: the top bar, the footer and the policies say them (Nicholas, 2026-12-31).
 */
function AskOnWhatsApp({ number, name, price, url }: { number: string; name: string; price: string; url: string }) {
  return (
    <a href={whatsappHref(number, `Hello Sparkle, I have a question about this product:\n\n*${name}*\n${price}\n${url}`)} target="_blank" rel="noopener"
      className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-mint-fg underline-offset-2 hover:underline">
      <MessageCircle className="size-5" strokeWidth={1.75} aria-hidden /> Ask about this product on WhatsApp
    </a>
  );
}

const firstReview = "inline-flex min-h-11 items-center rounded-full border border-brand-600 px-5 font-semibold text-brand-700 hover:bg-brand-50";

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
      ) : product.review_count > 0 ? (
        <p className="text-ink-muted">No written reviews yet.</p>
      ) : (
        // No reviews: five faded stars say so, and one clear way to be the first.
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex" role="img" aria-label="No reviews yet">
            {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="size-7 text-line" strokeWidth={1.5} aria-hidden />)}
          </span>
          {eligibility === "eligible" && <a href="#review-form" className={firstReview}>Be the first to review</a>}
          {eligibility === "signin" && <Link href={`/login?next=/product/${product.slug}%23reviews`} className={firstReview}>Be the first to review</Link>}
        </div>
      )}

      {eligibility === "eligible" && <div id="review-form" className="scroll-mt-28"><ReviewForm productId={product.id} slug={product.slug} /></div>}
      {eligibility === "signin" && (
        <p className="text-sm text-ink-muted">Reviews are written by customers who have received this product. Sign in and we will check your orders.</p>
      )}
      {eligibility === "not-bought" && <p className="text-sm text-ink-muted">You can review this product once an order with it has been delivered.</p>}
      {eligibility === "reviewed" && <p className="text-sm text-ink-muted">Thank you for reviewing this product.</p>}
    </div>
  );
}
