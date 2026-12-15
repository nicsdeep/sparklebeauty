import { expect, test } from "@playwright/test";
import type { Product, Stock, Variant } from "../lib/catalog";
import { applyFilters, matchesSearch } from "../lib/shop-filters";

// Shop filtering and search, checked on the code (no browser, no database).

const variant = (v: Partial<Variant>): Variant => ({
  id: "v", sku: "SKU", barcode: null, name: null, color: null, shade: null, size: null, hair_length: null,
  hair_texture: null, hair_type: null, hair_style: null, image: null, price: 0, compare_at: null, wholesale_price: null, ...v,
});
const product = (variants: Variant[], p: Partial<Product> = {}): Product => ({
  id: "p", name: "Darling Braid", slug: "darling-braid", description: null, rating: 0, review_count: 0, is_featured: false,
  is_active: true, created_at: "2026-12-01", image: null, images: [], benefits: [], how_to_use: null, ingredients: null,
  category: { slug: "braids", name: "Braids", parentSlug: "hair" }, brand: "Darling", variants, ...p,
});
const stock = (ids: string[]): Record<string, Stock> =>
  Object.fromEntries(ids.map((id) => [id, { available: 5, inStock: true, low: false }]));

// A cheap option that is sold out, and a dear one in stock.
const twoSizes = product([variant({ id: "small", size: "200 ml", price: 300 }), variant({ id: "large", size: "400 ml", price: 900 })]);

test("filters must all be met by the same option", () => {
  expect(applyFilters([twoSizes], { stock: "in", max: "500" }, stock(["large"]))).toEqual([]);
  expect(applyFilters([twoSizes], { stock: "in", max: "1000" }, stock(["large"]))).toHaveLength(1);
  expect(applyFilters([twoSizes], { max: "500" }, stock(["large"]))).toHaveLength(1);
  const offerOnSmall = product([variant({ id: "small", price: 300, compare_at: 400 }), variant({ id: "large", price: 900 })]);
  expect(applyFilters([offerOnSmall], { offers: "1", stock: "in" }, stock(["large"]))).toEqual([]);
  expect(applyFilters([offerOnSmall], { offers: "1", stock: "in" }, stock(["small"]))).toHaveLength(1);
});

test("search finds words in any option's details", () => {
  const braid = product([variant({ sku: "DAR-1", color: "1B", hair_length: "24 inch", hair_texture: "Kinky" })]);
  expect(matchesSearch(braid, "darling 1b")).toBe(true);
  expect(matchesSearch(braid, "24 inch")).toBe(true);
  expect(matchesSearch(braid, "kinky braids")).toBe(true);
  expect(matchesSearch(braid, "dar-1")).toBe(true);
  expect(matchesSearch(braid, "darling 30")).toBe(false);
});
