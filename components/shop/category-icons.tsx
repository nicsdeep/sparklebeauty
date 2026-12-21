import { Bath, Brush, Droplets, Gem, HeartPulse, Scissors, SprayCan, Waves, type LucideIcon } from "lucide-react";

/** A simple hair silhouette (lucide has no hair icon). */
export function HairIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 21c-2-3-3-7-2.5-10.5C5 6 8 3 12 3s7 3 7.5 7.5C20 14 19 18 17 21" />
      <path d="M9 20c-1-2.5-1.3-5-.8-7.5C8.7 10 10 8.5 12 8.5s3.3 1.5 3.8 4c.5 2.5.2 5-.8 7.5" />
    </svg>
  );
}

/** One icon per storefront category, shared by the Shop page tiles and the home page category list. */
export const CATEGORY_ICONS: Record<string, LucideIcon | typeof HairIcon> = {
  hair: HairIcon,
  wigs: HairIcon,
  braids: Waves,
  "hair-care": Scissors,
  cosmetics: Brush,
  skincare: Droplets,
  "personal-care": Bath,
  perfumes: SprayCan,
  "health-wellness": HeartPulse,
  accessories: Gem,
};
