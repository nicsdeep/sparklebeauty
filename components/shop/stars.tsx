import { Star } from "lucide-react";
import { cx } from "@/components/ui";

/**
 * Customer rating as five stars (Nicholas, 2027-01-02): as many filled as the product's average
 * from its customers' reviews, the rest shaded; a product nobody has reviewed yet shows five
 * shaded stars. The figures are the product's own (`products.rating`, `products.review_count`,
 * kept by `submit_review()`): never a made-up number.
 */
export function Stars({ rating, count, className }: { rating: number; count: number; className?: string }) {
  const filled = count > 0 ? Math.round(rating) : 0;
  return (
    <p className={cx("flex items-center gap-1", className)} data-stars
      aria-label={count > 0 ? `Rated ${rating.toFixed(1)} out of 5 by ${count} customer${count === 1 ? "" : "s"}` : "No reviews yet"}>
      <span className="flex" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cx("size-3.5", n <= filled ? "fill-amber-400 text-amber-400" : "fill-line text-line")} />)}
      </span>
      <span className="text-xs text-ink-muted" aria-hidden>({count})</span>
    </p>
  );
}
