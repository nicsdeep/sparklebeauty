import { parseCompleteness } from "../lib/completeness";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { askFollowUp, askRoute, askSearches } from "../lib/ask";
import { productType } from "../lib/product-type";
import { callbackChecks, darajaTime, msisdn } from "../lib/mpesa";
import { stkFailureMessage } from "../lib/mpesa-status";
import { seal, unseal } from "../lib/payment-integration";
import { addDays, readPeriod, todayNairobi } from "../lib/period";
import { invoiceCsv, invoiceView, type InvoiceBundle } from "../lib/invoices";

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
  // The admin Suggestions page is rule-based. Add a file here only for a real AI feature.
  const allowed: string[] = [
    join("components", "admin", "photo-manager.tsx"), // studio pictures made by OpenAI (lib/openai.ts)
    join("app", "admin", "settings", "page.tsx"), // the AI card: spending, limit, models
    join("app", "admin", "products", "product-form.tsx"), // Write with AI (lib/ai.ts)
    join("app", "admin", "reports", "report-insight.tsx"), // the report in plain words
    join("components", "shop", "ask-sparkle.tsx"), // Sparkle AI, the customer assistant
    join("components", "shop", "sparkle-ai.tsx"), // the button beside every search box that opens it
    join("app", "admin", "products", "descriptions", "page.tsx"), // card descriptions drafted by AI
    join("app", "admin", "products", "descriptions", "drafts.tsx"),
    join("app", "admin", "products", "toolbar.tsx"), // the link to them
  ];
  const offenders = sources.filter((f) => !allowed.includes(f.path) && /\bSparkles\b[^"\n]*from "lucide-react"|<Sparkles\b/.test(f.text)).map((f) => f.path);
  expect(offenders).toEqual([]);
});

test("a product with no photo at all is drawn by its kind, and category tiles stay on the home page (§6)", () => {
  const kinds = Object.fromEntries([
    ["Nivea Cocoa Butter Body Lotion", "skincare"], ["Dark & Lovely Shampoo", "hair-care"],
    ["Darling Faux Locs", "braids"], ["Rose Oud Eau de Parfum", "perfumes"], ["Vitamin C Serum", "skincare"],
    ["Pure Glycerin Petroleum Jelly", "skincare"], ["Brazilian Body Wave Weave", "extensions"], ["Mystery Item", "skincare"],
  ].map(([name, category]) => [name, productType(name, category).label]));
  expect(kinds).toEqual({
    "Nivea Cocoa Butter Body Lotion": "Lotion", "Dark & Lovely Shampoo": "Shampoo and conditioner",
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
  // No browser code imports the Daraja client, the OpenAI client or the service-role client, and no key is public.
  const leaks = all.filter((f) =>
    (/^["']use client["']/.test(f.text) && /from "@\/lib\/(mpesa|payment-integration|openai|ai|supabase\/service)"/.test(f.text))
    || /NEXT_PUBLIC_(MPESA|OPENAI|SUPABASE_SERVICE)/.test(f.text)).map((f) => f.path);
  expect(leaks).toEqual([]);
  // Keys saved in Settings, Payment integration are stored encrypted, a different text each time,
  // and one that was altered (or sealed with another server key) is not used.
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= "a-test-key-for-the-source-tests";
  const sealed = seal("bfb279f9aa9bdbcf158e97dd71a467cd");
  expect(sealed).not.toContain("bfb279f9");
  expect(seal("bfb279f9aa9bdbcf158e97dd71a467cd")).not.toBe(sealed);
  expect(unseal(sealed)).toBe("bfb279f9aa9bdbcf158e97dd71a467cd");
  expect(unseal(sealed.slice(0, -2) + "zz")).toBeUndefined();
  expect(unseal(null)).toBeUndefined();
  // The settings page is given hints only: nothing there reads the keys back.
  const page = readFileSync(join("app", "admin", "settings", "payments", "page.tsx"), "utf8") + readFileSync(join("app", "admin", "settings", "payments", "integration-form.tsx"), "utf8");
  expect(page).not.toMatch(/payment_integration_read|unseal|_enc\b/);
  // One door to OpenAI: only lib/openai.ts talks to it, and only lib/ai.ts (permission, limits,
  // spending, cache, usage record) calls that. The Settings card only asks whether the key is set.
  expect(all.filter((f) => /api\.openai\.com/.test(f.text)).map((f) => f.path)).toEqual([join("lib", "openai.ts")]);
  expect(all.filter((f) => /from "@\/lib\/openai"/.test(f.text)).map((f) => f.path).sort())
    .toEqual([join("app", "admin", "settings", "ai-usage.tsx"), join("lib", "ai.ts")]);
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

test("the report PDF and DOCX only lay out the page's report (AGENTS §10 rule 11)", () => {
  // They take the ReportDoc the page was drawn from; neither reads sales or builds a report of its own.
  for (const path of ["lib/report-pdf.tsx", "lib/report-docx.ts"]) {
    const text = readFileSync(path, "utf8");
    expect(text.match(/from "@\/lib\/(sales-data|supabase[^"]*|report|auth)"/g) ?? [], path).toEqual([]);
  }
});

test("one approved logo, used as supplied (AGENTS §10 rule 13)", () => {
  // The approved file itself, unchanged since Nicholas supplied it.
  expect(createHash("sha256").update(readFileSync("public/brand/sparkle-logo.svg")).digest("hex")).toBe("832a9ac96c8d71233bf7e507524dbcffd128e19a70cf4f05a0e8db9349612f3d");
  expect(readdirSync("public/brand").filter((f) => f.includes("logo")).sort()).toEqual(["sparkle-logo-dark.svg", "sparkle-logo.png", "sparkle-logo.svg"]);
  // Screens show the SVG; only PDF and DOCX builders (lib/) use the PNG; only the footer uses the white one.
  const uses = sources.flatMap((f) => [...f.text.matchAll(/\/brand\/(sparkle-logo[\w-]*\.\w+)/g)].map((m) => `${f.path} ${m[1]}`));
  expect(uses.filter((u) => u.endsWith(".png") && !u.startsWith("lib/"))).toEqual([]);
  expect(uses.filter((u) => u.endsWith("-dark.svg")).map((u) => u.split(" ")[0])).toEqual(["components/logo.tsx"]);
  expect(uses.filter((u) => !/ sparkle-logo(-dark)?\.(svg|png)$/.test(u))).toEqual([]);
  // Wherever the logo is an <img>, it carries its own proportions.
  for (const f of sources) for (const m of f.text.matchAll(/<img src="\/brand\/sparkle-logo\.svg"[^>]*>/g)) expect(m[0], f.path).toContain("width={1466} height={1073}");
});

test("the invoice page, print, PDF and DOCX lay out one shared invoice (AGENTS §10 rule 12)", () => {
  // No format reads the invoice, formats money or adds anything up itself: they only lay out invoiceView().
  for (const path of ["components/invoice-document.tsx", "lib/invoice-pdf.tsx", "lib/invoice-docx.ts", "app/admin/invoices/invoice-preview.tsx"]) {
    const text = readFileSync(path, "utf8");
    expect(text, path).toContain("invoiceView(");
    expect(text.match(/\bkes\(|\.reduce\(|lib\/format|\binv\.|\.invoice\.(?!id\b|invoice_number\b|seller_name\b|order\b|order_id\b|etims_status\b)|toFixed|Math\./g) ?? [], path).toEqual([]);
  }
  // The view shows the stored figures as they are, and its totals are the invoice's own.
  const line = { name: "Hair Gel", sku: "HG1", quantity: 2, unit_price: 360, amount: 720, discount: 0, taxable: 620.69, tax_type: "B", tax_rate: 16, tax: 99.31, total: 720 };
  const bundle = {
    invoice: { id: "1", kind: "invoice", invoice_number: "INV-1", order_id: "o", issued_at: "2026-12-21T15:40:00Z", seller_name: "Sparkle", seller_kra_pin: null, buyer_name: null, buyer_phone: null, buyer_kra_pin: null,
      lines: [line], tax_summary: { B: { rate: 16, taxable: 620.69, tax: 99.31 } }, subtotal: 720, discount_amount: 20, delivery_amount: 127, tax_amount: 99.31, total_amount: 827, prices_include_vat: true,
      etims_status: "pending", etims_receipt_number: null, etims_signature: null, etims_error: null, is_test: false, order: { order_number: "SPK-1" }, original: null },
    payments: [{ method: "mpesa", amount: 800, provider_reference: "ABC" }, { method: "cash", amount: 27, provider_reference: null }],
    paymentStatus: "paid", store: { address: "Kware", landmark: null, hours: "Daily", whatsapp_number: "0702388724", kra_pin: "P1" },
  } as unknown as InvoiceBundle;
  const v = invoiceView(bundle);
  expect([v.number, v.docLabel, v.buyer.name, v.seller.pin, v.total, v.amountPaid]).toEqual(["INV-1", "Tax invoice", "Walk-in customer", "P1", "KES 827", "KES 827"]);
  expect(v.facts[1]).toEqual(["Order no.", "SPK-1"]);
  expect(v.lines).toEqual([{ no: "1", name: "Hair Gel", sku: "HG1", quantity: "2", unitPrice: "KES 360", discount: "—", vat: "KES 99.31", vatNote: null, rate: "16%", amount: "KES 720" }]);
  expect(v.totals).toEqual([["Subtotal (incl. VAT)", "KES 720"], ["Discount", "-KES 20"], ["Delivery", "KES 127"]]);
  expect(v.includesVat).toEqual(["Includes VAT (16%)", "KES 99.31"]);
  // The CSV carries the same invoice as plain data: stored numbers as numbers, no totals row.
  expect(invoiceCsv([bundle]).text.split("\r\n").slice(1)).toEqual(["Tax invoice,INV-1,2026-12-21 18:40,SPK-1,Walk-in customer,,,Paid,Waiting for eTIMS,1,Hair Gel,HG1,2,360,0,16,99.31,720,720,20,127,99.31,827,Yes"]);
  expect([v.etims.sent, v.etims.label, v.etims.title, v.status]).toEqual([false, "Waiting for eTIMS", "KRA eTIMS – Waiting for eTIMS", { label: "Paid", paid: true }]);
});

test("two approved fonts, named in one place (AGENTS §10 rule 15)", () => {
  // Screens take their fonts from lib/fonts.ts through --font-sans and --font-display; no screen names a font.
  // The printed invoice and receipt are documents with their own approved lettering.
  const documents = [join("components", "invoice-document.tsx"), join("components", "receipt-document.tsx")];
  expect(sources.filter((f) => !documents.includes(f.path) && /next\/font|fontFamily|font-\[(?!\d)/.test(f.text)).map((f) => f.path)).toEqual([]);
  const fonts = readFileSync(join("lib", "fonts.ts"), "utf8");
  expect([/Cantarell\(/.test(fonts), /UniversalisADFStd-Bold\.woff2/.test(fonts)]).toEqual([true, true]);
  expect(statSync(join("app", "fonts", "UniversalisADFStd-LICENSE.txt")).size).toBeGreaterThan(0);
});

test("the completeness tracker reads cleanly (docs/COMPLETENESS.md, shown at /devCH)", () => {
  const sections = parseCompleteness(readFileSync("docs/COMPLETENESS.md", "utf8"));
  const gaps = sections.flatMap((s) => s.gaps);
  expect(sections.length).toBeGreaterThanOrEqual(9);
  // Every table row was read, each ID is used once, and a size is 1 to 5.
  expect(gaps.length).toBe(readFileSync("docs/COMPLETENESS.md", "utf8").split("\n").filter((l) => /^\| [A-Z]\d+ \|/.test(l)).length);
  expect(new Set(gaps.map((g) => g.id)).size).toBe(gaps.length);
  for (const g of gaps) expect(g.size >= 1 && g.size <= 5, g.id).toBe(true);
});

test("live updates and one reference per sale (AGENTS §10 rule 18, CONCURRENCY_DOCTRINE.md)", () => {
  const all = [...sources, ...["lib/live.ts", "lib/client-ref.ts"].map((path) => ({ path, text: readFileSync(path, "utf8") }))];
  // Screens join live topics only through lib/live.ts.
  expect(all.filter((f) => f.path !== join("lib", "live.ts") && /\.channel\(/.test(f.text)).map((f) => f.path)).toEqual([]);
  // No polling. A timer is allowed only where the doctrine (section 6) says why:
  const timers = [
    join("app", "admin", "pos", "terminal.tsx"), // a half-minute beat for held sales; sending the offline queue while sales are waiting; asking whether the server answers, only while offline
    join("app", "admin", "pos", "clock.tsx"), // the clock on the POS, ticking each second; no server call
    join("app", "admin", "pos", "suspension-actions.tsx"), // a countdown on the screen
    join("app", "admin", "pos", "mpesa-request.tsx"), // a countdown; asks Safaricom itself only when its answer has not come after 20 seconds
    join("app", "devCH", "auto-refresh.tsx"), // health page: no event to listen to
    join("components", "admin", "nav-nudge.tsx"), // a short safeguard after navigation, not a server call
    join("components", "shop", "mpesa-modal.tsx"), // a countdown; checks the payment only while the live connection is down
    join("components", "shop", "live-order.tsx"), // checks only while the live connection is down
    join("components", "shop", "announcement-bar.tsx"), // rotates the announcements
  ];
  expect(sources.filter((f) => /setInterval\(/.test(f.text) && !timers.includes(f.path)).map((f) => f.path)).toEqual([]);
  // The POS makes one reference per sale and reuses it for every retry and for the offline queue.
  const pos = readFileSync(join("app", "admin", "pos", "terminal.tsx"), "utf8");
  expect(pos.match(/newClientRef\(\)/g)?.length).toBe(1);
  expect(pos.match(/currentSaleRef\(\)/g)?.length).toBeGreaterThanOrEqual(2);
  // The concurrency test and the doctrine exist, and the latest migration set still passes it in CI.
  for (const path of ["CONCURRENCY_DOCTRINE.md", "scripts/concurrency/run.py", "scripts/concurrency/build-db.sh", "scripts/concurrency/supabase-stubs.sql"]) expect(statSync(path).size, path).toBeGreaterThan(0);
  expect(readFileSync(join(".github", "workflows", "checks.yml"), "utf8")).toContain("python3 scripts/concurrency/run.py");
});

test("a form with a password never puts it in the address bar", () => {
  // A form submitted before the page's script loads is sent by the browser; without method="post" its fields go in the URL.
  const risky = sources.filter((f) => /<form\b/.test(f.text) && /type="password"|name="password"/.test(f.text));
  for (const f of [...risky, ...sources.filter((f) => f.path.endsWith("action-form.tsx"))])
    for (const tag of f.text.match(/<form\b[^>]*/g) ?? []) expect(tag, f.path).toContain('method="post"');
});

test("Sparkle AI's plain rules: health first, Settings topics, follow-ups, and the words to search", () => {
  expect(askRoute("is the gummies safe when pregnant")).toBe("health");
  expect(askRoute("do you deliver slimming tea that cures ulcers")).toBe("health");
  expect(askRoute("how much is delivery to Thika")).toBe("delivery");
  expect(askRoute("can i pay with mpesa")).toBe("pay");
  expect(askRoute("where are you located")).toBe("hours");
  expect(askRoute("where is my order SPK-1200")).toBe("order");
  expect(askRoute("hello")).toBe("greeting");
  expect(askRoute("Do you have wigs")).toBeNull();
  expect(askFollowUp("which is the best among them all?")).toBe("best");
  expect(askFollowUp("which one is the cheapest")).toBe("cheapest");
  expect(askFollowUp("show me others")).toBe("more");
  expect(askFollowUp("Do you have wigs")).toBeNull();
  expect(askSearches("Do you have wigs")).toEqual(["wigs", "wig"]);
  expect(askSearches("I need a body lotion for dry skin")).toContain("body lotion");
  expect(askSearches("which is the best among them all?")).toEqual([]);
});

test("the POS's offline helper only reads, under /admin (AGENTS §10 rule 21)", () => {
  const worker = readFileSync(join("public", "pos-sw.js"), "utf8");
  // Anything but a GET is left to the browser, before anything else is looked at.
  expect(worker).toMatch(/addEventListener\("fetch", \(event\) => \{\s*const request = event\.request;\s*if \(request\.method !== "GET"\) return;/);
  // Pages are answered only under /admin, and the kept page expires.
  expect(worker).toContain('if (!here || !url.pathname.startsWith("/admin")) return;');
  expect(worker).toContain("const KEPT_FOR = 7 * 24 * 60 * 60 * 1000;");
  // One worker, started in one place, for /admin only.
  const all = [...sources, { path: join("lib", "pos-offline.ts"), text: readFileSync(join("lib", "pos-offline.ts"), "utf8") }];
  expect(all.filter((f) => /serviceWorker\.register\(/.test(f.text)).map((f) => f.path)).toEqual([join("lib", "pos-offline.ts")]);
  expect(readFileSync(join("lib", "pos-offline.ts"), "utf8")).toContain('register(WORKER, { scope: "/admin" })');
  // Signing in and out both remove the kept POS.
  expect(readFileSync(join("app", "login", "page.tsx"), "utf8")).toContain("<ActionForm action={signIn} forgetsPos");
  expect(readFileSync(join("components", "admin", "shell.tsx"), "utf8")).not.toMatch(/<SignOutForm(?! forgetsPos)/);
  // Signing out is a plain form post, never a server action: it must work from a page opened before a site update.
  expect(readFileSync(join("app", "login", "actions.ts"), "utf8")).not.toMatch(/function signOut/);
  expect(readFileSync(join("components", "action-form.tsx"), "utf8")).toContain('action={SIGN_OUT}');
});

test("the POS installs as an app with the approved icon (AGENTS §10 rules 13 and 21)", () => {
  // The icons are the approved logo on a white square, kept as approved (Look A, 2026-12-31).
  const icons: Record<string, string> = {
    "icon-180.png": "5b04cd2993bae45f7a13d57ee84ab96b82202f348bad46166d6bb76ce2437053",
    "icon-192.png": "4eef73bdb8b736a4a07708c32ace49b4810e253d1c4ce3a7da354b4fbe5b3005",
    "icon-512.png": "ad6bade53f1e4665d04e6c6a4c19d6043e5ac352586f208fd9c5950a63e24ca4",
    "icon-maskable-512.png": "311535a390372f6ede644ea9a56ba5d52a53dc8e8417d62cd652f427c6a8b7fb",
  };
  expect(readdirSync(join("public", "pos")).sort()).toEqual(Object.keys(icons));
  for (const [file, hash] of Object.entries(icons)) expect(createHash("sha256").update(readFileSync(join("public", "pos", file))).digest("hex"), file).toBe(hash);
  // The app is the POS only: it starts there and stays inside the admin, where the offline helper answers.
  const manifest = JSON.parse(readFileSync(join("public", "pos.webmanifest"), "utf8"));
  expect([manifest.name, manifest.start_url, manifest.scope, manifest.display]).toEqual(["Sparkle POS", "/admin/pos", "/admin", "standalone"]);
  expect(manifest.icons.map((i: { src: string; sizes: string; purpose: string }) => `${i.src} ${i.sizes} ${i.purpose}`)).toEqual([
    "/pos/icon-192.png 192x192 any", "/pos/icon-512.png 512x512 any", "/pos/icon-maskable-512.png 512x512 maskable",
  ]);
  // Only the POS page offers the install.
  expect(sources.filter((f) => f.text.includes("pos.webmanifest")).map((f) => f.path)).toEqual([join("app", "admin", "pos", "page.tsx")]);
});

test("a suspended sale's slip is never a receipt (AGENTS §10 rule 24)", () => {
  const read = (...p: string[]) => readFileSync(join(...p), "utf8");
  // The slip is the receipt's paper with `held` set: it says so, shows the not-paid box, and leaves out the payment part.
  const paper = read("components", "receipt-document.tsx");
  expect(paper).toContain('{r.held ? "SUSPENDED SALE" : "RECEIPT"}');
  expect(paper).toContain("Not paid · This is not a receipt");
  expect(paper.indexOf("Not paid · This is not a receipt")).toBeLessThan(paper.indexOf("{/* Payment */}"));
  expect(paper).toMatch(/\{r\.held \? <>[\s\S]*Not paid[\s\S]*<\/> : <>\s*\{\/\* Payment \*\/\}/);
  // In the one receipt window a slip gets Print only; Download and WhatsApp belong to receipts.
  const dialog = read("components", "receipt-dialog.tsx");
  expect(dialog).toMatch(/receipt\.held\s*\?\s*<Button[\s\S]*?window\.print\(\)[\s\S]*?:\s*<ReceiptActions/);
  expect(dialog.match(/<ReceiptActions/g)).toHaveLength(1);
  // The slip is built in one place, always marked held, with no payments and no link a customer could be sent.
  const made = read("lib", "receipt-preview.ts");
  expect(made).toContain("payments: [], invoiceNumber: null, token: null");
  expect(made).toContain("held: { until: s.expires_at, note: s.notes, active }");
  // And its button opens that window, never a page of its own.
  expect(read("app", "admin", "pos", "suspension-slip.tsx")).toContain("<ReceiptDialog");
});
