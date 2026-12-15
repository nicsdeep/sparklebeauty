import { expect, test } from "@playwright/test";
import { toFacets } from "../lib/shop-filters";

// The Filter panel's options as the page shows them (matching runs in the database: shop_search()).

test("filter options are in natural order, and lengths aren't offered as sizes", () => {
  const f = toFacets({
    brands: [{ value: "Lush", count: 2 }, { value: "Angels", count: 5 }],
    colors: ["27", "1B", "2", "10"], lengths: ['24"', '8"', '16"'], sizes: ["400 ml", '22"', "50 ml"],
    price_min: 150, price_max: 2500,
  });
  expect(f.brands.map((b) => b.value)).toEqual(["Angels", "Lush"]);
  expect(f.colors).toEqual(["1B", "2", "10", "27"]);
  expect(f.lengths).toEqual(['8"', '16"', '24"']);
  expect(f.sizes).toEqual(["50 ml", "400 ml"]);
  expect(f.priceRange).toEqual([150, 2500]);
  expect(toFacets({ brands: [], colors: [], lengths: [], sizes: [], price_min: null, price_max: null }).priceRange).toEqual([0, 0]);
});
