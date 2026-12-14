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
  const text = labelled && size !== "sm";
  return (
    <div className={cx("flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-xl px-2 text-center", text && "gap-1 sm:gap-1.5", productTint(name), className)}
      role="img" aria-label={`${name}, photo coming soon`} data-photo="coming-soon">
      <span className={cx("grid shrink-0 place-items-center rounded-full bg-white/70", big ? "size-36" : size === "sm" ? "size-[60%]" : text ? "size-[38%]" : "size-[44%]")}>
        <Icon className={big ? "size-16" : "size-[50%]"} strokeWidth={1.4} aria-hidden />
      </span>
      {text && (
        <>
          <span className={cx("font-semibold leading-tight", big ? "mt-2 text-lg" : "text-xs sm:text-sm")}>{label}</span>
          <span className={cx("leading-tight text-ink-muted", big ? "text-sm" : "text-[11px] sm:text-xs")}>Photo coming soon</span>
        </>
      )}
    </div>
  );
}
