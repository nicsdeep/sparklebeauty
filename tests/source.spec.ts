import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { productType } from "../lib/product-type";

// Rules from ALL_SYSTEMS.md checked on the source, so a regression fails before it ships.

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".tsx") ? [path] : [];
  });
}
const sources = [...files("app"), ...files("components")].map((path) => ({ path, text: readFileSync(path, "utf8") }));

test("colours come from design tokens, not hex values (§3)", () => {
  // app/layout.tsx: the browser theme colour must be a literal (it equals --color-brand-600).
  const offenders = sources.filter((f) => f.path !== join("app", "layout.tsx") && /#[0-9a-fA-F]{6}\b/.test(f.text)).map((f) => f.path);
  expect(offenders).toEqual([]);
});

test("navigation uses chevrons; long-stem arrows only for real movement (§4)", () => {
  // components/admin/photo-manager.tsx moves photos earlier/later: real movement, allowed.
  const offenders = sources.filter((f) => !f.path.endsWith("photo-manager.tsx") && /\bArrow(Left|Right)\b[^"]*from "lucide-react"|<Arrow(Left|Right)\b|[→←]\s*<\/|>\s*[←]/.test(f.text)).map((f) => f.path);
  expect(offenders).toEqual([]);
});

test("nothing rule-based is called AI (§11)", () => {
  const offenders = sources.filter((f) => /\bAI (Insights?|Suggestions?)\b|\bAiCard\b|\b(bg|text|border)-ai-/.test(f.text)).map((f) => f.path);
  expect(offenders).toEqual([]);
});

test("the Sparkles icon is kept for real AI features (§11)", () => {
  // There are none yet: the admin Suggestions page is rule-based. Add a file here only for a real AI feature.
  const allowed: string[] = [];
  const offenders = sources.filter((f) => !allowed.includes(f.path) && /\bSparkles\b[^"\n]*from "lucide-react"|<Sparkles\b/.test(f.text)).map((f) => f.path);
  expect(offenders).toEqual([]);
});

test("a product with no photo is drawn by its kind, never a stock photo (§6)", () => {
  const kinds = Object.fromEntries([
    ["Nivea Cocoa Butter Body Lotion", "skincare"], ["Dark & Lovely Shampoo", "hair-care"],
    ["Darling Faux Locs", "braids"], ["Rose Oud Eau de Parfum", "perfumes"], ["Vitamin C Serum", "skincare"],
    ["Pure Glycerin Petroleum Jelly", "skincare"], ["Brazilian Body Wave Weave", "extensions"], ["Mystery Item", "skincare"],
  ].map(([name, category]) => [name, productType(name, category).label]));
  expect(kinds).toEqual({
    "Nivea Cocoa Butter Body Lotion": "Lotion", "Dark & Lovely Shampoo": "Shampoo & conditioner",
    "Darling Faux Locs": "Faux locs", "Rose Oud Eau de Parfum": "Fragrance", "Vitamin C Serum": "Serum",
    "Pure Glycerin Petroleum Jelly": "Jelly", "Brazilian Body Wave Weave": "Hair extension", "Mystery Item": "Skincare",
  });
  const fallback = sources.filter((f) => /CATEGORY_IMAGES/.test(f.text) && !f.path.endsWith(join("(shop)", "page.tsx"))).map((f) => f.path);
  expect(fallback).toEqual([]);
});
