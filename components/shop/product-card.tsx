import Link from "next/link";
import { PackageCheck } from "lucide-react";
import { ProductImage } from "@/components/shop/product-image";
import { QuickAdd, WishlistHeart } from "@/components/shop/card-actions";
import { discountPercent, kes } from "@/lib/format";
import { productStock, type Product, type Stock } from "@/lib/catalog";

/** The size when every option is the same size (e.g. "500 ml"), else null. */
export function commonSize(product: Product) {
  const sizes = new Set(product.variants.map((v) => v.size));
  return sizes.size === 1 ? [...sizes][0] : null;
}

/** "Aifasi · 500 ml": the brand (or category), plus the size when every option is the same size. */
export const brandAndSize = (product: Product) => [product.brand ?? product.category.name, commonSize(product)].filter(Boolean).join(" · ");

/** The card's one line about the product: its short description, else its first benefit, else how its description starts. */
export const cardLine = (product: Product) =>
  product.details.short_description ?? product.benefits[0] ?? product.description?.split(/(?<=[.!?])\s/)[0] ?? "";

/**
 * Product card (Nicholas, 2026-12-02/09; no box around it since 2026-12-30: the photo is the card, on a white page): only the product's own photo, the heart, name, brand and
 * size, one line about the product (`cardLine`), price, "In stock" and a small cart button. A sold-out
 * product is never on a card (lib/catalog.ts inStockOnly). A price below its previous price shows that price struck through beside it
 * and the discount as a badge on the photo (Nicholas, 2026-12-25). One card per product; with options at different prices it shows the
 * lowest, and the cart button asks for the option first. The card opens the product.
 */
export function ProductCard({ product, stock, wishlisted = false, priority = false }: {
  product: Product;
  stock: Record<string, Stock>;
  wishlisted?: boolean;
  priority?: boolean;
}) {
  const cheapest = product.variants[0];
  const s = productStock(product, stock);
  const priceVaries = new Set(product.variants.map((v) => v.price)).size > 1;
  const off = discountPercent(cheapest.price, cheapest.compare_at);
  const href = `/product/${product.slug}`;
  // Only this product's stock goes to the cart button (a client component).
  const own = Object.fromEntries(product.variants.map((v) => [v.id, stock[v.id]]).filter(([, x]) => x));

  return (
    <article className="group relative flex flex-col">
      <div className="relative overflow-hidden rounded-2xl">
        <Link href={href} aria-label={product.name} tabIndex={-1}>
          <ProductImage category={product.category.slug} name={product.name} image={product.image} className="rounded-none transition duration-300 group-hover:scale-[1.03]" priority={priority} labelled />
        </Link>
        {off && (
          <span data-discount className="pointer-events-none absolute left-1.5 top-1.5 z-10 rounded-full bg-brand-600 px-1.5 py-0.5 text-[11px] font-bold leading-tight text-white shadow-sm sm:left-2 sm:top-2 sm:px-2 sm:py-1 sm:text-xs">
            <span className="sr-only">Save </span><span aria-hidden>-</span>{off}%
          </span>
        )}
        <WishlistHeart productId={product.id} slug={product.slug} initial={wishlisted} />
      </div>
      <div className="flex flex-1 flex-col px-0.5 pt-2">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug sm:text-[15px]">
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] hover:text-brand-700">{product.name}</Link>
        </h3>
        <p className="mt-0.5 truncate text-xs text-ink-muted sm:text-sm">{brandAndSize(product)}</p>
        <p data-card-line className="mt-1 line-clamp-2 text-xs leading-snug text-ink sm:text-[13px]">{cardLine(product)}</p>
        <div className="mt-auto flex items-end justify-between gap-1 pt-2 sm:gap-2 sm:pt-2.5">
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-1.5 leading-tight">
              <span className="whitespace-nowrap text-[13px] font-bold text-brand-600 sm:text-lg">{priceVaries && <span className="sr-only">From </span>}{kes(cheapest.price)}</span>
              {off && <s className="whitespace-nowrap text-xs text-ink-muted sm:text-sm"><span className="sr-only">Was </span>{kes(cheapest.compare_at)}</s>}
            </p>
            {s.inStock && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-mint-fg"><PackageCheck className="size-3.5 shrink-0" aria-hidden />In stock</p>}
          </div>
          <div className="relative z-10"><QuickAdd product={product} stock={own} /></div>
        </div>
      </div>
    </article>
  );
}

/**
 * Product cards: two to a row and five rows (10) on phones, upright or on their side; three to a
 * row and three rows (9) on tablets, upright or on their side (Nicholas, 2026-12-25); five to a row
 * and two rows (10) on desktops (2026-12-21). The `product-grid` utility (app/globals.css) decides. Pages
 * pick the count with `cardsPerPage()` (`lib/cards.ts`); 9 is also the side panel's "You May Also
 * Like" count. A Shop page is ten rows of the same row size (`cardsPerShopPage()`, `long`).
 */
export const CARDS_PER_PAGE = 9;

export function ProductGrid({ products, stock, wishlist = [], long = false }: {
  products: Product[];
  stock: Record<string, Stock>;
  wishlist?: string[];
  /** A Shop page of ten rows (`cardsPerShopPage()`), not a home section of two or three. */
  long?: boolean;
}) {
  return (
    <div className={long ? "product-grid product-grid-long" : "product-grid"}>
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} stock={stock} wishlisted={wishlist.includes(p.id)} priority={i < 3} />
      ))}
    </div>
  );
}
