import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { productType } from "../lib/product-type";
import { callbackChecks, darajaTime, msisdn } from "../lib/mpesa";
import { stkFailureMessage } from "../lib/mpesa-status";
import { addDays, readPeriod, todayNairobi } from "../lib/period";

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

test("M-Pesa keys stay on the server (docs/mpesa.md)", () => {
  const code = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? code(path) : /\.tsx?$/.test(path) ? [path] : [];
  });
  const all = ["app", "components", "lib"].flatMap(code).map((path) => ({ path, text: readFileSync(path, "utf8") }));
  // No browser code imports the Daraja client or the service-role client, and no key is public.
  const leaks = all.filter((f) =>
    (/^["']use client["']/.test(f.text) && /from "@\/lib\/(mpesa|supabase\/service)"/.test(f.text))
    || /NEXT_PUBLIC_(MPESA|SUPABASE_SERVICE)/.test(f.text)).map((f) => f.path);
  expect(leaks).toEqual([]);
  expect([msisdn("0712 345 678"), msisdn("+254 112 345 678"), msisdn("254712345678"), msisdn("12345")])
    .toEqual(["254712345678", "254112345678", "254712345678", null]);
  expect(darajaTime("20261221093015")).toBe("2026-12-21T06:30:15.000Z");
  // Customers never see Safaricom's raw text (e.g. 4999 "Wrong credentials"); every message is a full sentence.
  for (const code of [1, 2001, 1001, 4999, null]) expect(stkFailureMessage(code)).toMatch(/^[A-Z].*No money was taken\.( .*\.)?$/);
  expect(stkFailureMessage(4999)).not.toMatch(/credentials/i);
  // A success callback settles at once only when every check passes; otherwise the status query decides.
  const prompt = { status: "pending", merchant_request_id: "f53c-1", amount: "1.00", phone: "254727939626" };
  const good = { ip: "196.201.214.200", prompt, merchantRequestId: "f53c-1", amount: 1, phone: 254727939626, receipt: "ULLBX7G6XA" };
  expect(callbackChecks(good)).toEqual([]);
  expect(callbackChecks({ ...good, ip: "203.0.113.9" })).toEqual(["source_ip"]);
  expect(callbackChecks({ ...good, ip: null })).toEqual(["source_ip"]);
  expect(callbackChecks({ ...good, merchantRequestId: "other" })).toEqual(["merchant_request_id"]);
  expect(callbackChecks({ ...good, amount: 10 })).toEqual(["amount"]);
  expect(callbackChecks({ ...good, phone: 254700000000 })).toEqual(["phone"]);
  expect(callbackChecks({ ...good, receipt: undefined })).toEqual(["receipt"]);
  expect(callbackChecks({ ...good, prompt: { ...prompt, status: "paid" } })).toEqual(["prompt_not_waiting"]);
  expect(callbackChecks({ ...good, prompt: null })).toEqual(["prompt_not_waiting"]);
  expect(callbackChecks({ ...good, receiptUsed: true })).toEqual(["receipt_already_used"]);
});

test("the dashboard date picker reads only sensible periods from the URL", () => {
  const today = todayNairobi();
  // Default and unknown presets: last 14 days, ending today.
  for (const p of [{}, { period: "nonsense" }]) {
    const r = readPeriod(p);
    expect([r.key, r.days.length, r.toDay]).toEqual(["14d", 14, today]);
  }
  expect(readPeriod({ period: "today" }).days).toEqual([today]);
  expect(readPeriod({ period: "yesterday" }).days).toEqual([addDays(today, -1)]);
  const month = readPeriod({ period: "month" });
  expect([month.fromDay, month.toDay]).toEqual([`${today.slice(0, 8)}01`, today]);
  const last = readPeriod({ period: "last-month" });
  expect(last.fromDay.endsWith("-01") && addDays(last.toDay, 1) === `${today.slice(0, 8)}01`).toBe(true);
  // A valid custom range is kept, both days included, in Nairobi time.
  const from = addDays(today, -9);
  const custom = readPeriod({ from, to: today });
  expect([custom.key, custom.days.length, custom.from]).toEqual(["custom", 10, new Date(`${from}T00:00:00+03:00`).toISOString()]);
  // From after To, a future To, a bad date or over a year: the default instead.
  for (const bad of [{ from: today, to: addDays(today, -1) }, { from: today, to: addDays(today, 1) }, { from: "2026-02-30", to: today }, { from: addDays(today, -400), to: today }]) {
    expect(readPeriod(bad).key).toBe("14d");
  }
});
