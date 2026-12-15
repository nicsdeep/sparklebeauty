// Shop filters: the URL parameters and the filter options. Matching, sorting and paging run in the
// database (shop_search(), via searchShop() in lib/catalog.ts). Filter values come from the products
// themselves (UX doctrine §24) and depend on each other (§25): each filter offers only values that
// exist among products matching the *other* active filters.

/** URL parameters of the shop page. */
export type ShopQuery = {
  q?: string; category?: string; brand?: string; offers?: string; sort?: string;
  color?: string; length?: string; size?: string; min?: string; max?: string; stock?: string; page?: string;
};

/** Filter parameters (everything except search, sort and page): these show as chips. */
export const FILTER_KEYS = ["category", "brand", "color", "length", "size", "min", "max", "stock", "offers"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export type Facets = {
  brands: { value: string; count: number }[];
  colors: string[];
  lengths: string[];
  sizes: string[];
  priceRange: [number, number];
};

/** Filter options as shop_search() returns them (sql: supabase/migrations/20261215090000_shop_search.sql). */
export type RawFacets = {
  brands: { value: string; count: number }[]; colors: string[]; lengths: string[]; sizes: string[];
  price_min: number | null; price_max: number | null;
};

const sortNatural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** The Filter panel's options, in natural order ("2" before "10"). */
export function toFacets(raw: RawFacets): Facets {
  return {
    brands: [...raw.brands].sort((a, b) => a.value.localeCompare(b.value)),
    colors: [...raw.colors].sort(sortNatural),
    lengths: [...raw.lengths].sort(sortNatural),
    // Sizes that are really lengths (22") belong to the Length filter.
    sizes: raw.sizes.filter((s) => !/^\d+"$/.test(s)).sort(sortNatural),
    priceRange: [Number(raw.price_min ?? 0), Number(raw.price_max ?? 0)],
  };
}

/** Chip text for an active filter. */
export function filterLabel(key: FilterKey, value: string, categoryName?: string) {
  if (key === "category") return categoryName ?? value;
  if (key === "min") return `From KES ${Number(value).toLocaleString("en-KE")}`;
  if (key === "max") return `Up to KES ${Number(value).toLocaleString("en-KE")}`;
  if (key === "stock") return "In stock";
  if (key === "offers") return "On offer";
  return value;
}
