import { cx } from "@/components/ui";
import { sized } from "@/lib/images";
import { productTint, productType } from "@/lib/product-type";

const WIDTH = { sm: 240, md: 480, lg: 900 };

/**
 * Product photo (products.image_urls). A product with no photo yet gets a tile drawn for it: the
 * kind of product (from its name) as an icon on a soft tint picked from its name, so a page of
 * photo-less products isn't one stock picture repeated, and nothing stands in for the real
 * product. `labelled` (product cards) adds the kind and a "Photo coming soon" tag.
 */
export function ProductImage({ category, name, image, size = "md", priority = false, labelled = false, className }: {
  category: string;
  name: string;
  image?: string | null;
  size?: "sm" | "md" | "lg";
  priority?: boolean;
  labelled?: boolean;
  className?: string;
}) {
  if (image) {
    const w = WIDTH[size];
    return (
      <div className={cx("relative aspect-square w-full overflow-hidden rounded-xl bg-brand-50", className)}>
        {/* Plain img: sized() asks the Unsplash CDN for the right size; other photos are served as stored. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sized(image, w, w)}
          srcSet={`${sized(image, w, w)} 1x, ${sized(image, w * 2, w * 2)} 2x`}
          alt={name}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
    );
  }
  const { label, Icon } = productType(name, category);
  const big = size === "lg";
  return (
    <div className={cx("relative flex aspect-square w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl", productTint(name), className)}
      role="img" aria-label={`${name}, photo coming soon`} data-photo="coming-soon">
      <span className={cx("grid place-items-center rounded-full bg-white/70", big ? "size-36" : size === "sm" ? "size-[60%]" : "size-[44%]")}>
        <Icon className={big ? "size-16" : size === "sm" ? "size-[55%]" : "size-[46%]"} strokeWidth={1.4} aria-hidden />
      </span>
      {labelled && size !== "sm" && (
        <span className={cx("px-2 text-center font-semibold leading-tight", big ? "text-lg" : "text-xs sm:text-sm")}>{label}</span>
      )}
      {labelled && (
        <span className={cx("absolute rounded-full bg-white/90 font-semibold leading-tight text-ink-muted",
          big ? "left-3 top-3 px-3 py-1 text-xs" : "bottom-1.5 left-1.5 px-1.5 py-0.5 text-[11px] sm:text-xs")}>Photo coming soon</span>
      )}
    </div>
  );
}
