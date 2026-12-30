"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { cx } from "@/components/ui";
import { sized } from "@/lib/images";
import { ProductImage } from "@/components/shop/product-image";
import { useSelectedVariant } from "@/components/shop/selected-variant";

/** A small card beside the photo: it lifts and tilts a little under the mouse. */
const thumb = "w-18 shrink-0 overflow-hidden rounded-2xl border-2 bg-brand-50 transition duration-200 hover:z-10 hover:scale-110 hover:-rotate-3 hover:shadow-lg motion-reduce:transform-none lg:w-20";

/**
 * Product photos (products.image_urls): a main image with previous/next controls, swipe on touch
 * screens, small square photos beside it, and a full-screen view. With a mouse, moving over the
 * photo zooms in on that spot. With no photo yet it shows the drawn
 * "photo coming soon" tile (ProductImage).
 * When the chosen option has its own photo (product_variants.image_url, e.g. the 400 ml bottle),
 * the gallery shows it as soon as that option is picked.
 * A product with several options in stock (`options`: sizes, colours, lengths) lists them as small
 * cards beside the photo, each with its name: choosing one there is the same as choosing it beside
 * the price, and its photo and price show at once. With a mouse a small card lifts and tilts a
 * little under the pointer.
 */
export function ProductGallery({ images, category, name, variantImages = {}, options = [] }:
  { images: string[]; category: string; name: string; variantImages?: Record<string, string>; options?: { id: string; label: string }[] }) {
  const photos = useMemo(() => [...new Set([...images, ...Object.values(variantImages)])], [images, variantImages]);
  const { variantId, setVariantId } = useSelectedVariant();
  const chosen = variantImages[variantId];
  const [index, setIndex] = useState(() => Math.max(0, chosen ? photos.indexOf(chosen) : 0));
  const shown = useRef(chosen);
  useEffect(() => {
    if (chosen === shown.current) return;
    shown.current = chosen;
    if (chosen) setIndex(Math.max(0, photos.indexOf(chosen)));
  }, [chosen, photos]);
  const [zoom, setZoom] = useState(false);
  // Mouse only: the spot under the pointer, as a percentage of the photo; null when not over it.
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const touchX = useRef<number | null>(null);
  const many = photos.length > 1;
  const go = (step: number) => setIndex((i) => (i + step + photos.length) % photos.length);

  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoom(false);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!photos.length) return <ProductImage category={category} name={name} size="lg" labelled className="rounded-3xl" />;
  const current = photos[index];

  return (
    <div className="flex flex-col gap-3 lg:flex-row-reverse lg:gap-3">
      <div
        className="relative aspect-square w-full min-w-0 overflow-hidden rounded-3xl bg-brand-50"
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const box = e.currentTarget.getBoundingClientRect();
          setSpot({ x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 });
        }}
        onPointerLeave={() => setSpot(null)}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current === null || !many) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touchX.current = null;
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={sized(current, 900, 900)} srcSet={`${sized(current, 900, 900)} 1x, ${sized(current, 1600, 1600)} 2x`}
          alt={many ? `${name}, photo ${index + 1} of ${photos.length}` : name}
          className="h-full w-full object-cover transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={spot ? { transform: "scale(1.8)", transformOrigin: `${spot.x}% ${spot.y}%` } : undefined} />
        {many && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous photo"
              className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-ink shadow-md transition hover:text-brand-700">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next photo"
              className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-ink shadow-md transition hover:text-brand-700">
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5" aria-hidden>
              {photos.map((p, i) => <span key={p} className={cx("size-2 rounded-full", i === index ? "bg-brand-600" : "bg-white/90")} />)}
            </span>
          </>
        )}
        <button type="button" onClick={() => setZoom(true)} aria-label="View full screen"
          className="absolute bottom-3 right-3 grid size-11 place-items-center rounded-full bg-white/95 text-ink shadow-md transition hover:text-brand-700">
          <Expand className="size-5" />
        </button>
      </div>

      {(many || options.length > 1) && (
        <div className="flex gap-2.5 overflow-x-auto p-1 lg:w-[5.5rem] lg:shrink-0 lg:flex-col lg:overflow-visible" role="group" aria-label={options.length > 1 ? "Options and photos" : "Product photos"}>
          {options.length > 1 && options.map((o) => {
            const photo = variantImages[o.id] ?? photos[0];
            const on = o.id === variantId;
            return (
              <button key={o.id} type="button" aria-pressed={on} aria-label={`Show ${o.label}`}
                onClick={() => { setVariantId(o.id); setIndex(Math.max(0, photos.indexOf(photo))); }}
                className={cx(thumb, "h-auto", on ? "border-brand-600" : "border-transparent")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sized(photo, 160, 160)} alt="" className="aspect-square w-full object-cover" />
                <span className={cx("block truncate px-1 py-0.5 text-center text-xs font-semibold", on ? "text-brand-700" : "text-ink")}>{o.label}</span>
              </button>
            );
          })}
          {many && photos.filter((p) => options.length < 2 || !Object.values(variantImages).includes(p)).map((p) => {
            const i = photos.indexOf(p);
            return (
              <button key={p} type="button" onClick={() => setIndex(i)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setIndex(i); }} aria-label={`Show photo ${i + 1}`} aria-current={i === index}
                className={cx(thumb, "aspect-square", i === index ? "border-brand-600" : "border-transparent opacity-80 hover:opacity-100")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sized(p, 160, 160)} alt="" className="h-full w-full object-cover" />
              </button>
            );
          })}
        </div>
      )}

      {zoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4" role="dialog" aria-modal="true" aria-label={name} onClick={() => setZoom(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sized(current, 1600, 1600)} alt={name} className="max-h-full max-w-full rounded-2xl object-contain" onClick={(e) => e.stopPropagation()} />
          <button type="button" onClick={() => setZoom(false)} aria-label="Close" autoFocus
            className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white text-ink"><X className="size-5" /></button>
          {many && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Previous photo"
                className="absolute left-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white text-ink"><ChevronLeft className="size-5" /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Next photo"
                className="absolute right-4 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white text-ink"><ChevronRight className="size-5" /></button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
