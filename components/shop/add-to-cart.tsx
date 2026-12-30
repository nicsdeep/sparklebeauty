"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Check, Heart, Minus, Plus, ShoppingCart } from "lucide-react";
import { Button, StockBadge, cx } from "@/components/ui";
import { MAX_LINE_QTY, useCart } from "@/lib/cart";
import { breakFor, nextBreak, ruleLabel, type PriceBreak } from "@/lib/pricing";
import { discountPercent, kes } from "@/lib/format";
import type { Product, Stock } from "@/lib/catalog";
import { variantLabel } from "@/lib/variant";
import { toggleWishlist } from "@/app/(shop)/actions";
import { safeAction } from "@/lib/safe-action";
import { useSelectedVariant } from "@/components/shop/selected-variant";

export function AddToCart({ product, stock, breaks = {}, wishlisted }: { product: Product; stock: Record<string, Stock>; breaks?: Record<string, PriceBreak[]>; wishlisted: boolean }) {
  const router = useRouter();
  const { add, items } = useCart();
  const { variantId, setVariantId } = useSelectedVariant();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [saved, setSaved] = useState(wishlisted);
  const [pending, startTransition] = useTransition();

  const variant = product.variants.find((v) => v.id === variantId)!;
  const s = stock[variant.id];
  const inCart = items.find((i) => i.variantId === variant.id)?.quantity ?? 0;
  const maxQty = Math.min(MAX_LINE_QTY - inCart, Math.max(0, (s?.available ?? 0) - inCart));
  // Price for this quantity from the server's breaks (the cart and checkout confirm it).
  const current = breakFor(breaks[variant.id], inCart + qty);
  const unit = current?.unit_price ?? variant.price;
  const upcoming = nextBreak(breaks[variant.id], inCart + qty);
  const label = current ? ruleLabel(current.rule, current.min_qty) : null;
  const optionKind = useMemo(() => {
    const v = product.variants[0];
    if (product.variants.length < 2) return null;
    return v.hair_length && v.name === v.hair_length ? "Length" : v.shade ? "Shade" : v.size && v.name === v.size ? "Size" : v.color ? "Colour" : "Option";
  }, [product.variants]);

  function addToCart(buyNow: boolean) {
    add({ variantId: variant.id, slug: product.slug, name: product.name, variantName: product.variants.length > 1 ? variantLabel(variant) : null,
      category: product.category.slug, brand: product.brand, image: variant.image ?? product.image, price: variant.price }, qty);
    if (buyNow) {
      router.push("/checkout");
      return;
    }
    setAdded(true);
    setQty(1);
    setTimeout(() => setAdded(false), 2500);
  }

  function wishlist() {
    startTransition(async () => {
      const res = await safeAction(() => toggleWishlist(product.id));
      if (!res.ok && res.error === "signin") router.push(`/login?next=/product/${product.slug}`);
      else if (res.ok) setSaved(res.data.saved);
    });
  }

  const details = [
    ["Length", variant.hair_length],
    ["Colour", variant.color],
    ["Texture", variant.hair_texture],
    ["Hair type", variant.hair_type],
    ["Style", variant.hair_style],
    ["Shade", variant.shade],
    ["Size", variant.size],
  ].filter(([, v]) => v) as [string, string][];
  // Brand, category and size are already in the line above the name: show this box only when it adds something.
  const extra = details.some(([k]) => k !== "Size");

  const off = discountPercent(variant.price, variant.compare_at);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-4xl font-extrabold tracking-tight text-brand-600">{kes(unit)}</span>
        {unit < variant.price ? <span className="text-lg text-ink-muted line-through">{kes(variant.price)}</span>
          : off && (
            <>
              <s className="text-lg text-ink-muted"><span className="sr-only">Was </span>{kes(variant.compare_at)}</s>
              <span data-discount className="rounded-full bg-brand-600 px-2 py-0.5 text-sm font-bold text-white"><span className="sr-only">Save </span><span aria-hidden>-</span>{off}%</span>
            </>
          )}
        <StockBadge stock={s} showCount={!!s?.low} />
      </div>
      {label ? (
        <p className="-mt-2 inline-flex rounded-full bg-teal-bg px-3 py-1 text-sm font-semibold text-teal-fg" role="status">{label}</p>
      ) : upcoming && (
        <p className="-mt-2 text-sm text-ink-muted">Buy <strong className="text-ink">{upcoming.min_qty}+</strong> and pay <strong className="text-teal-fg">{kes(upcoming.unit_price)}</strong> each (wholesale price).</p>
      )}

      {optionKind && (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">{optionKind}: <span className="font-normal text-ink-muted">{variantLabel(variant)}</span></legend>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v) => {
              const out = !stock[v.id]?.inStock;
              return (
                <button key={v.id} type="button" onClick={() => { setVariantId(v.id); setQty(1); }}
                  aria-pressed={v.id === variantId}
                  className={cx("min-w-16 rounded-xl border px-4 py-1.5 text-[15px] font-semibold leading-tight transition",
                    v.id === variantId ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line hover:border-brand-200",
                    out && "text-ink-muted line-through decoration-1")}>
                  {variantLabel(v)}
                  {new Set(product.variants.map((x) => x.price)).size > 1 && <span className="block text-xs font-medium text-ink-muted no-underline">{kes(v.price)}</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Quantity and the three buttons in one row: nothing between the price and buying. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-12 shrink-0 items-center rounded-full border border-line" role="group" aria-label="Quantity">
          <button type="button" className="grid size-11 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity"><Minus className="size-4" /></button>
          <span className="w-6 text-center font-semibold" aria-live="polite">{qty}</span>
          <button type="button" className="grid size-11 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} aria-label="Increase quantity"><Plus className="size-4" /></button>
        </div>
        <Button size="lg" className="min-w-0 flex-1 basis-40 whitespace-nowrap px-4" disabled={maxQty < 1} onClick={() => addToCart(false)}>
          {added ? <><Check className="size-5 shrink-0" /> Added to Cart</> : maxQty < 1 && s?.inStock ? "All stock in your cart" : s?.inStock ? <><ShoppingCart className="size-5 shrink-0" /> Add to Cart</> : "Out of Stock"}
        </Button>
        <Button size="lg" variant="secondary" className="min-w-0 flex-1 basis-24 whitespace-nowrap px-4" disabled={maxQty < 1} onClick={() => addToCart(true)}>Buy Now</Button>
        {/* A heart, like the one on every card; its name is read out. */}
        <Button size="lg" variant="secondary" className="size-12 shrink-0 px-0" onClick={wishlist} disabled={pending} aria-pressed={saved} title={saved ? "Saved to your wishlist" : "Add to wishlist"}>
          <Heart className={cx("size-5 shrink-0", saved && "fill-brand-600 text-brand-600")} /><span className="sr-only">{saved ? "Saved" : "Wishlist"}</span>
        </Button>
      </div>
      {inCart > 0 && <p className="-mt-1 text-sm text-ink-muted">{inCart} already in your cart</p>}
      {added && (
        <p className="rounded-xl bg-mint-bg px-4 py-3 text-mint-fg" role="status">
          Added to your cart. <a href="/cart" className="font-semibold underline">View cart</a>
        </p>
      )}

      {extra && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface/70 p-4 text-[15px] sm:grid-cols-3">
          {details.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-sm text-ink-muted">{k}</dt>
              <dd className="truncate font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
