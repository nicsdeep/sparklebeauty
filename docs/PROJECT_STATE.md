# Sparkle project state

**Storefront navigation (Nicholas, 2026-12-04):** Desktop navigation is centered on Home, Shop, Brands and Track Order, with a large search field in its own row underneath. The Shop menu has no promotional image; category hover or keyboard focus previews up to six real products, with View all linking to the complete category. Contact is in the footer, and Wishlist is not in the header. Storefront Offers/Deals entry points, the homepage offer card and the offer filter are hidden until Sparkle needs them; promotion data and existing routes remain available.


This is the current truth about the project. Every agent reads it before working (see `AGENTS.md` §1), and updates it in the same PR when its change makes something here out of date.

_Last updated: 2026-12-01 by Claude_

## The shop

The shop's details live in the database table `store_settings` (one row). Admins edit them in **Admin → Settings**; the app reads them with `getStoreSettings()` (`lib/store.ts`). Don't hard-code them.

As of 2026-10-30:
- **Location:** Kware, Pipeline, Nairobi, near Redeemed Gospel Church and King Worship Centre
- **Hours:** open daily, 7:00 am to 8:00 pm (confirmed by Nicholas on 2026-10-30; use this, not Facebook's listing)
- **Phones:** 0799 912 191 (Shop 1), 0797 468 963 (Shop 2), 0719 707 857 (Shop 2), 0702 388 724 (Maureen)
- **WhatsApp:** one number for everything customers see, **0702 388 724** (`wa.me/254702388724`), chosen by Nicholas 2026-12-19: the floating chat button, footer, contact page, product and order enquiries, invoices and admin "Contact support". Stored once in `store_settings.whatsapp_number` (Admin → Settings → Shop details); the shop's other phone lines (`store_settings.phones`) are for staff reference and aren't shown to customers.
- **Social:** facebook.com/Sparklebeautyandcosmetics (about 85K followers, 100% recommended from 11 reviews) and instagram.com/sparkle_beautyand
- **Map:** the contact page embeds the shop's own Google Maps listing
- **Sells:** hair extensions, braids, weaves, crochets and general cosmetics, wholesale and retail. Supplies hair from Angels, Darling, Lush, Sista and Olivia (per Facebook).
- **Kids Collection (Angels "Little Angels" kids braids):** in the catalogue under Hair → Kids Braids (`kids-braids`). Prices in KES, retail = wholesale (Nicholas confirmed): Songa Braid 145, Ballerina 150, Shanilia 170, Sasha 185, Temple Curl 195, Marvel Junior 235, Barbie 250, Tamasha 305. Photos are from Sparkle's own Facebook posts, saved in `public/products/kids/`.
- **Not the same business:** "Sparkle Kids Baby Shop" (baby clothes, 0723 554 989) shows up in Facebook searches. It is unrelated.
- **Delivery pricing:** set in Admin → Settings. Within Nairobi the shop delivers by bike for KES 300 (`delivery_fee_nairobi`), free over KES 10,000 and **free to Nairobi CBD** (free-delivery area "CBD"). The rest of Kenya goes by the customer's preferred courier, at the courier's charges: the shop adds nothing to the order, checkout asks for the courier (stored in `orders.shipping_address->>'courier'`, required by `place_order()`), and order totals show "Courier's charges" (`deliveryLabel()`).

## Product

A digital commerce and business management platform for Sparkle Beauty & Cosmetics, in Nairobi, Kenya. It covers:
- ecommerce
- POS
- retail and wholesale pricing
- inventory
- CRM
- payments, including M-Pesa
- reporting
- AI-assisted insights

Currency is KES. The design standard is `design/Sparkle_Beauty_Cosmetics_Design_System.md`.

The current build is a **CEO demo of the full Order-to-Cash flow**:
- M-Pesa can take real payments through Safaricom Daraja (STK Push and C2B, `docs/mpesa.md`). Checkout stays simulated until an admin switches it live in Admin → Payments (`store_settings.mpesa_live`), after a real KES 1/10 test. There's no card provider yet.

## Repository layout

| Path | Contents |
| --- | --- |
| `AGENTS.md` | Agent doctrine (read first) |
| `CLAUDE.md` | Points Claude Code to `AGENTS.md` |
| `ALL_SYSTEMS.md` | Universal Design & Interaction Constitution (adopted 2026-12-14): the baseline for every feature; the PR template has its review checklist |
| `tests/`, `playwright.config.ts` | Source-rule and live smoke tests (see Checks) |
| `.github/workflows/checks.yml` | CI: code checks on every PR and push; smoke tests on the live site after each deploy of `main` |
| `docs/ALL_SYSTEMS_AUDIT.md` | Compliance audit against `ALL_SYSTEMS.md`: open gaps and conflicts, with evidence and proposed fixes |
| `UX_NAVIGATION_DOCTRINE.md` | Binding UX and navigation standard; every PR that changes user interaction answers its review |
| `.github/pull_request_template.md` | PR description template, including the UX Doctrine review and ALL_SYSTEMS review checklists |
| `docs/PROJECT_STATE.md` | This file |
| `docs/WORKLOG.md` | What each agent did and why, newest first |
| `design/` | Written design system |
| `td/`, `td2/` | Reference mockups (visual only) |
| `app/(shop)/` | Customer website:<br>• home, shop, product and cart pages<br>• `checkout/` (5-step wizard)<br>• `order/[number]` (tracking)<br>• `account/`<br>• `contact/`<br>• `actions.ts` (server actions) |
| `app/admin/` | Admin, framed by `components/admin/shell.tsx`: page content wrapped in a `Suspense` inside `<main>` (needed for hydration, see the shell's comment and WORKLOG 2026-12-21), a compact collapsible sidebar (240 px, or an 80 px icon rail; a 272 px slide-in drawer on phones that dims the page, closes with X, an outside tap or Escape, and reopens where it was scrolled) with badges and a support link, plus a top bar with search, View Store, an alerts bell and the user menu. On phones a bottom bar (Dashboard, Orders, POS, Products, More = the drawer) shows on every admin page except Add/Edit Product, which keeps its own Save bar; on the POS till the cart bar sits just above it:<br>• dashboard: 4 figures (2 × 2 on phones), always "now"; a date picker (`components/admin/period-picker.tsx`, `lib/period.ts`: Today, Yesterday, Last 7/14/30/90 days, This month, Last month or a custom From–To up to a year, Nairobi days, in the URL as `?period=` or `?from=&to=`, default Last 14 days) sets the period for Sales trend (by hour for one day, by day up to 62 days, by week beyond) and Best sellers; then Sales trend, Best sellers (top 3, top 5 from 1440 px) and Quick actions (one row from 1440 px); then Recent orders (5; a table from 1280 px, compact rows below) and Low-stock items (4 most urgent). Sales by channel and Retail vs wholesale live on Reports only<br>• orders: 4 status cards that filter (All, New, In Progress, Completed; groups in `orders/tabs.ts`), channel chips, a date picker (the dashboard's, with "All dates"; `readOptionalPeriod()`), search by order number, customer, phone (any spacing, 0 or 254 prefix) or M-Pesa code, and a Filters panel (`orders-filters.tsx`: status incl. Cancelled, channel, date range; a bottom sheet on phones). Phones get compact rows that open the order page; desktops a table whose rows open a right-hand preview drawer (`order-preview.tsx`, `?order=` in the URL via the History API, so the list isn't reloaded and Back closes it), with View full order. Everything is kept in the URL<br>• POS (`pos/terminal.tsx`, `pos/product-finder.tsx`): a cashier workspace. The page itself is small; the till loads its catalogue (every variant with stock and tax rate, the walk-in price sheet, customers, Quick Picks/Fast-Moving/Recent) as JSON from `/admin/pos/catalog` (`pos/catalog/route.ts`, staff only, `pos/catalog-data.ts`) once it opens, and again on every live re-render (the page passes a new `version`). Inlined, it made the page about 2 MB. Desktop: the normal sidebar, products on the left (title, Online/Live status and clock; New Sale, Recent Sales, Suspended Sales; search with a barcode button; filters, all five in one row where the product area is wide enough, else Category, Brand and More Filters; Quick Picks, Recent, Fast-Moving and Low Stock tabs; compact cards 2–6 across by the product area's width (container queries), 12 a page with paging) and the Current Sale panel always on the right (customer, items with quantity and remove, subtotal, discount, total; Discount, Customer and Suspend; Clear and Proceed to Payment, then the payment methods and Pay in the same panel, with Cart to go back). The whole till fits the screen below the header. Phones: Category, Brand and More Filters (colour, size/length and stock in a bottom sheet), 2-column cards, and a cart bar above the bottom menu that opens the sale as a full-height sheet. A card adds its product in one tap; out of stock (or all in the cart) is greyed out and can't be added<br>• products (+ `products/new`, `products/[id]/edit`, shared `product-form.tsx`), categories, inventory<br>• customers (CRM, + `customers/new`; each customer page has an "Online access" card)<br>• retail, wholesale, promotions (+ `promotions/new`)<br>• reports, insights, settings<br>• `search/` (orders, products, customers)<br>• `actions.ts` |
| `app/login/` | Sign-in page: one form for a username (team) or email (customers) and a password; no sign-in without a password (the one-click demo accounts were removed 2026-12-28). `actions.ts` (sign in/out; a username is turned into its email by `login_email()`, server only) Since 2026-12-28 in the approved look (`frame.tsx`), with show/hide password, Remember me (`lib/supabase/session.ts`: unticked makes the session end when the browser closes), `/login/forgot` and Back to Shop. |
| `components/` | Shared UI:<br>• `ui.tsx`: buttons, badges, cards, `SuggestionCard` (rule-based suggestions)<br>• `shop/`, `admin/`<br>• `order-timeline.tsx`<br>• `action-form.tsx`: `ActionForm`, a form that posts straight to a server action through `safeAction()`/`keepValues()` (sign-in, sign-out, preferences)<br>• `error-screen.tsx`: what a crashed page shows ("Something went wrong", Try again, a way home), used by `app/error.tsx`, `app/global-error.tsx`, `app/(shop)/error.tsx` and `app/admin/error.tsx` |
| `lib/` | `supabase/server.ts` (server client), plus:<br>• `store.ts`: `getStoreSettings()` reads `store_settings`<br>• `store-types.ts`: settings type, `telHref`, `whatsappHref`, `deliveryPromise` (the one delivery sentence used everywhere), `deliverySummary` (fees) (client-safe)<br>• `images.ts`: hero, category and fallback photos, plus `sized()` for Unsplash URLs<br>• `catalog.ts`: products, prices, stock<br>• `sales-data.ts`: orders and stock for reports<br>• `insights.ts`: rule-based suggestions (no AI) for the admin Suggestions page<br>• `format.ts`: KES, dates, status labels, delivery fee<br>• `cart.tsx`, `checkout-state.ts`: client state<br>• `client-ref.ts`: `newClientRef()`, the reference that makes a resent sale or checkout return the same order (`orders.client_ref`)<br>• `safe-action.ts`: `safeAction()` and `keepValues()` for calling server actions from the browser<br>• `auth.ts`, `customers.ts` |
| `middleware.ts` | Refreshes the Supabase session cookie |
| `supabase/migrations/` | Database schema history: the only way to change the schema |
| `.env.example` | Names of the environment variables (no values) |
| `.mcp.json` | Supabase MCP server for Claude Code, scoped to this project |

## Brand assets

Nicholas chose the SVG files (2026-10-30). Use them unchanged.
- **Logo:** `public/brand/sparkle-logo.svg` is the approved primary logo: since 2026-12-27 a true vector with a transparent background (33 shapes, three flat colours, 70 KB), traced from the picture Nicholas supplied on 2026-12-22 (which was a picture inside an SVG with a white background, 1.2 MB) and approved by him, stored byte for byte. Every screen shows this file through `<Logo />` or a plain `<img>`. It replaced the 2026-10-30 vector redraw. `tests/source.spec.ts` checks the file is unchanged and that no other logo file is used.
- **Invoice assets:** `public/brand/sparkle-logo.png` (the approved vector logo drawn at 1466×1073 on a transparent background, for PDF and DOCX files, which can't use SVG), `public/fonts/cantarell-latin-{400,700}.woff, universalis-adf-std-bold.woff` (the site font) `public/fonts/dm-serif-display-400-normal.woff` (the serif for the shop name) and `public/fonts/great-vibes-400.woff` (the handwriting "Glow · Slay · Sparkle" in the footer), all SIL OFL, from Fontsource. The invoice follows Nicholas's second template (2026-10-31), with his official logo and one slogan; the categories along its footer are `INVOICE_FOOTER_CATEGORIES` in `lib/invoices.ts'; its eTIMS QR area stays a placeholder until KRA issues a real QR code.
- **Footer logo:** the shop footer is navy (#0F1738) since 2026-12-02 and uses `public/brand/sparkle-logo-dark.svg`, `<Logo tone="dark" />`: the original paths and proportions, all in white (Nicholas asked for a black-and-white logo there and chose all white). The header and every other page use the original pink-and-blue `public/brand/sparkle-logo.svg`. The unused rose-and-plum version was deleted on 2026-12-02 (Nicholas). On 2026-12-22 Nicholas said an approved black-and-white footer logo will follow; until it arrives the footer keeps this white file, and the primary logo is never recoloured.
- **Favicon:** `app/icon.svg` (from `td2/Sparkle_Beauty_Favicon.svg`) and `app/favicon.ico` (from `td2/Sparkle_Beauty_Favicon.ico`, 6 sizes).
- **Phone home-screen icon:** `app/apple-icon.png` (180×180, from `td2/Sparkle_Beauty_Favicon.png`). iPhones need a PNG here.
- **Logo colours:** pink `#FB0982`, blue `#16AEF7`. The design token `--color-logo-blue` is `#0aa8f2`.
- **Homepage hero (two layers):**
  - The background artwork is image only: no logo or text baked in. It's `public/brand/hero-banner.jpg` (1880×773) plus `hero-banner-1024.jpg` for phones. Both are cut from the right side of Nicholas's "Glow · Slay · Sparkle" design (`td2/Sparkle Glam Banner (full design).webp`). The baked-in text, buttons, slider arrows and dots were removed, and the left side was replaced with the design's plain pink. The image is anchored to its right edge (`image_focus` `100% center`).
  - The logo, copy, buttons and trust line are rendered on top by `components/shop/hero.tsx`.
  - Both layers come from the `hero_banners` table, edited in Admin → Settings → Homepage banner. To swap the artwork, change the image only.
  - `td2/Sparkle Beauty Pink Glamour Banner.png` is Nicholas's flattened mockup of the intended look. It's a reference only; don't use it as the background.
- **Other originals in `td2/`:** `Sparkle_Beauty_Logo_Original_Clear.png`, `Sparkle_Beauty_Favicon.png`, and the admin design reference `admin design.png`.

## Stack

| Layer | Choice | Status |
| --- | --- | --- |
| Frontend | Next.js 15 (App Router, TypeScript), Tailwind CSS 4, lucide-react icons; fonts Universalis ADF Std Bold (headings, large figures) and Cantarell (text), see AGENTS §10 rule 15 | Built |
| Auth & data access | `@supabase/ssr` with the signed-in user's session. Business changes go through database functions | Built |
| Database, auth | Supabase project `sparkle-beauty` (ref `msrgdmzczxgbilxeayck`, eu-west-1) | Live, seeded |
| Hosting | Vercel project `lazima-iwork/sparklebeauty`, deployed from this repo's root. `vercel.json` sets the framework to Next.js (the project was created as "Other"); `package.json` `engines` pins Node 24.x | Env vars must be set in Vercel |
| Payments | M-Pesa through Safaricom Daraja: STK Push at checkout, C2B notifications, callbacks under `/api/pay/…` (`lib/mpesa.ts`, `docs/mpesa.md`). Simulated until switched live; card is simulated (demo) and offered only while M-Pesa is in demo; cash | Real M-Pesa ready (switch in Admin → Payments); card pending |
| Node | 24 LTS locally | |

No chart library: charts are simple components in `components/admin/charts.tsx`.

### Receipts

- One receipt design everywhere (Nicholas's mockup `td2/Sparkle Beauty Receipt Mockup.png` and his type/colour spec, 2026-11-02: Inter 400–700 with Arial/Helvetica fallback and Dancing Script only for the thank-you line, both bundled in `lib/fonts`, navy #0F1738 text, Sparkle pink #E6007E only for the total and small accents, #FDEBF3 for the table heading and total box, tabular right-aligned money): `components/receipt-document.tsx`, data shape and WhatsApp/email text in `lib/receipt.ts`, loaded from an order by `lib/receipt-data.ts`.
- Used by the till (after a sale, Reprint/Resend Last Receipt, WhatsApp and email copy), `/admin/orders/[id]/receipt` ("Print receipt" on the order page) and `/order/[number]/receipt` ("View receipt" for the customer).
- The receipt number is the order number (SPK-…). Line amounts include VAT. Cash handed over and change are known only at the till, so reprints show the amount paid. The eTIMS QR stays a placeholder until KRA issues one.
- Receipt PDF: `lib/receipt-pdf.tsx` makes the receipt as a PDF in the browser, 80 mm wide and exactly as long as the receipt (the page has a width only). It embeds the woff fonts in `public/fonts` (the PDF library can't embed woff2). `components/receipt-actions.tsx` (till, receipt pages, link page): **Print** prints that PDF, so the printer gets the exact receipt size; **PDF** downloads it; **Share PDF** sends the file through the device share menu (e.g. into a WhatsApp chat) where supported; **Send on WhatsApp** opens the customer's number with a private link `/r/<token>` to view and download it. A WhatsApp link can carry text only; sending the file to the customer's number automatically needs the WhatsApp Business (Cloud) API.
- Printing from the page itself (browser print) still prints only the receipt, 80 mm wide (`@page receipt` in `app/globals.css`).

### Tax invoice documents

- On screen: `components/invoice-document.tsx` (admin `/admin/invoices/[id]`, customer `/order/[number]/invoice`).
- **One source (2026-12-22, AGENTS §10 rule 12):** the page, print, PDF and DOCX all lay out `invoiceView()` (`lib/invoices.ts`); no format works out a figure itself.
- Print: the Print button prints the page's own invoice alone on A4 (`.invoice-print` rules in `app/globals.css`); an order's credit note starts a new sheet.
- CSV: `invoiceCsv()` in `lib/invoices.ts` (`INV-…_Sparkle.csv`), plain data, one row per invoice line.
- DOCX: `lib/invoice-docx.ts` (`INV-…_Sparkle.docx`), an editable Word copy made in the browser with the `docx` library already used by Reports.
- PDF: `lib/invoice-pdf.tsx`, made in the browser when someone clicks PDF (`INV-…_Sparkle.pdf`), by `components/invoice-actions.tsx`. Same layout as the screen. The page loads the data through `lib/invoice-data.ts`; RLS decides who can open which invoice. Server-side generation was tried first and failed on Vercel (500) while working locally; making it in the browser avoids that.
- **Dependency:** `docx` 9.19.0, added 2026-12-22 to write the Reports page's editable Word export (real headings and tables; nothing already installed writes .docx). Loaded in the browser only when Download DOCX is chosen (`lib/report-docx.ts`).
- **Reports (2026-12-22):** `/admin/reports` reads its dates (`?period=` or `?from=&to=`, default last 30 days), report type (`?tab=` overview, sales, products, customers, payments, channels) and filters (`?channel=`, `?method=`, `?pay=`) from the URL. `loadReport()` and `reportDoc()` in `lib/report.ts` build the one report the page, print, PDF (`lib/report-pdf.tsx`: a designed A4 report with a branded header and footer, charts on page 1 and the tables after; icons from `lib/report-pdf-icons.ts`) and DOCX use; `/admin/reports/export` serves the CSV from the same `loadReport()` (staff only). `loadSalesBetween()` now leaves out test orders as well as cancelled ones, for the dashboard, suggestions and customer pages too. There is no location filter: Sparkle has one shop. `/admin/retail` now lands on the Sales tab.
- **Dependency:** `@react-pdf/renderer` 4.9.0, added 2026-10-31 to make real A4 PDFs (the browser's print-to-PDF depends on the user's browser and printer settings). It is loaded only when a PDF is requested.

### Product migration from UltimatePOS

- `scripts/migration/` holds scripts that read the old POS export and build a **review workbook**. They never touch the database. See `scripts/migration/README.md`.
- Real exports and workbooks go in `products/`, which is git-ignored because they hold cost prices.
- Dev dependency `fflate` (already installed through `@react-pdf/renderer`) is now declared, because the scripts use it to read and write .xlsx files.

### Checks

- `npm run typecheck`: TypeScript.
- `npm run lint`: ESLint 9 with the Next.js rules (`eslint-config-next`, core web vitals and TypeScript), in `eslint.config.mjs`. `next build` also runs it, so a lint error fails the Vercel build. Dev dependencies `eslint`, `eslint-config-next` and `@eslint/eslintrc` were added for this (2026-11-03).
- Tests (Playwright, `playwright.config.ts`, `tests/`; added 2026-12-14). The dev dependency `@playwright/test` is pinned to 1.63.0 to match the browser installed in agent sessions.
- `package.json` `overrides` pins `postcss` to ^8.5.32 (2026-12-16): Next.js 15 bundles postcss 8.4.31, which has a high-rated advisory fixed only in Next 16. postcss runs only at build time and 8.5 is the same major. Remove the override when moving to Next 16. `npm audit --omit=dev` reports 0.
  - `npm run test:source` (`tests/source.spec.ts`): rules from `ALL_SYSTEMS.md` checked on the code: no hex colours in components, chevrons rather than arrows for navigation, Sparkles only for AI, and the product-kind guesses for photo-less products. `tests/shop-filters.source.spec.ts` checks the shop filters (one option must pass every filter) and search by option details. No browser needed.
  - `npm run test:site` (`tests/site.spec.ts`): read-only smoke tests against `BASE_URL` (default production):
    - no sideways scrolling at 320, 390, 768 and 1280 px;
    - New Arrivals and its View all;
    - 9 per page, with Back to the same page;
    - the size switch changes the photo;
    - cart to checkout;
    - search by an option's colour, and the quick-add photo following the chosen size;
    - photo-less cards show the drawn "Photo coming soon" tile, not a stock photo;
    - the phone breadcrumb;
    - demo admin sign-in.

    They never place orders.
  - `tests/checkout.spec.ts`, run with `test:site`: the one test that places an order (decision 2026-12-14; payment is simulated). Grace Achieng adds an item, goes through the checkout steps with store pickup, and pays with the simulated M-Pesa prompt (once real M-Pesa is live it chooses "Pay at the shop" instead, so it never takes real money). The test checks the confirmation and the order page ("Paid" in demo mode), then the demo admin cancels the order as a test, and the test checks it's gone from Grace's account. If a step fails after the order is placed, the test still cancels it.
  - CI (`.github/workflows/checks.yml`): every PR and push to `main` runs typecheck, lint and `test:source`. After each push to `main`, a job waits for the "Vercel" commit status to show success, then runs `test:site` against https://sparklebeauty.vercel.app. Vercel reports deploys as commit statuses, not GitHub deployment events.
- Concurrency test (`scripts/concurrency/`, added 2026-12-28; `CONCURRENCY_DOCTRINE.md` section 9): `build-db.sh` builds a private Postgres 16 database from every migration, with stand-ins for the Supabase parts (`supabase-stubs.sql`: roles, `auth`, `realtime.send`, `cron`, `net`, `storage`), and `run.py` (Python, `psycopg2-binary`, installed with pip where it runs; not a `package.json` dependency) has N people call the real functions at the same instant, each on their own connection. CI job `concurrency` runs it with 20 on every PR. It never connects to the live database.
- Database performance: the Supabase advisor tool isn't available to agents, so the equivalent checks are run with SQL. They cover unindexed foreign keys, RLS policies that re-evaluate `auth.uid()` per row, multiple permissive policies, and duplicate indexes. All were clean on 2026-11-03 after the index above.

## Environment variables

Set these in `.env.local` locally and in Vercel → Settings → Environment Variables:

| Variable | Where | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server (the project's publishable key) | No: RLS and the database functions protect data |
| `DEMO_PASSWORD` | GitHub Actions secret (and your shell for local runs) | Tests only: the password of the test accounts (`tests/sign-in.ts`). The app no longer reads it; the Vercel copy can be deleted |
| `CRON_SECRET` | server only (Vercel Production) | **Yes**: protects `/api/health`, the daily keep-alive check. Vercel Cron sends it as `Authorization: Bearer …`. Never prefix with `NEXT_PUBLIC_` |
| `SUPABASE_SERVICE_ROLE_KEY` | server only (Vercel Production) | **Yes**: used only by `lib/supabase/service.ts` for M-Pesa (Safaricom's callbacks have no user session). It calls only the `payment_*` functions granted to `service_role` |
| `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_PASSKEY` | server only (Vercel Production) | **Yes**: the production Daraja app's keys |
| `MPESA_SHORTCODE`, `MPESA_TRANSACTION_TYPE`, `MPESA_PARTY_B` | server only | No: shortcode `1242786`; `CustomerPayBillOnline` (default) or `CustomerBuyGoodsOnline`; `MPESA_PARTY_B` only for a till |
| `MPESA_CALLBACK_TOKEN` | server only | **Yes**: 24+ random characters, part of the Safaricom callback URLs |
| `MPESA_ENV`, `MPESA_CALLBACK_BASE_URL` | server only | No, optional: `sandbox`; and the site's address for callbacks (default `https://sparklebeauty.vercel.app`) |

The service-role key is used only for M-Pesa (above); everything else acts as the signed-in user.

## Demo accounts

| Account | Email | Use |
| --- | --- | --- |
| Grace Achieng (customer) | `grace.achieng@example.com` | Storefront, checkout, account |
| Sparkle Admin (admin) | `admin@sparkle.example` | Everything |
| Esther Wanjiku (staff) | `staff@sparkle.example` | Admin and POS; can't reset the demo |

Passwords are set outside the repo to the `DEMO_PASSWORD` value. Other seeded customers have no password and can't sign in.

## One system: pricing, stock and live updates

**Website + POS + wholesale + admin use one database, one pricing engine and one inventory.** These are mandatory rules for every agent.

- **Pricing engine (database only).** `price_breaks(customer, variants)` resolves each product's unit price by quantity, in this order:
  1. a negotiated customer price (`customer_prices`);
  2. the customer's wholesale-account tier;
  3. the wholesale price at **10+ units of that product** (`pricing_tiers.min_order_quantity` of the wholesale tier);
  4. retail.

  `price_line` / `price_cart` build on it. Entry points:
  - `quote_cart` for website carts (the signed-in customer only);
  - `pos_quote` and `pos_price_sheet` for the till (staff);
  - `place_order` and `pos_complete_sale`, which price every order line.

  Screens never decide prices. They read the server's price breaks (`lib/pricing.ts` `breakFor`) for instant feedback, then the server quote, or the order itself, confirms the price. Each order line records `price_rule`. Don't add pricing logic anywhere else.
- **Stock.** Every sale or reservation locks the stock row (`for update`), checks availability and changes it in the same transaction. Constraints stop stock or reservations going negative, and stop reservations exceeding stock. The losing buyer of the last unit gets "Only N left".
- **Channels.** `orders.channel` is one of:
  - `online`: website;
  - `pos`: the shop till;
  - `wholesale`: any sale to a wholesale account.

  A till sale starts as `completed`, which is how screens tell in-store sales from online orders.
- **Live updates (no page reloads).** Database triggers broadcast through Supabase Realtime:
  - public topic `catalog`: `stock` {variant_id, available} and `catalog` (a product or price changed);
  - private topic `admin`: `change` {table}, for orders, payments and profiles. Only staff can receive it (RLS on `realtime.messages`).

  `lib/live.ts` joins each topic once per tab. `components/live-refresh.tsx` re-renders the current page in place (shop layout and admin shell). The cart and the POS re-confirm their prices and stock on stock events.
- **Split payments at the till.** A customer can pay with several methods in one sale, e.g. KES 350 cash and the KES 150 balance by M-Pesa, card or bank, without leaving the till. After a part payment the till shows the balance with one-tap buttons to pay it by another method. M-Pesa takes either the customer's number (simulated STK prompt) or the code of a payment they already made to the till; card and bank take an optional reference. Order pages list each payment.
- **M-Pesa checkout prompt.** `components/shop/mpesa-modal.tsx` opens after the order is placed: "Check your phone" with the customer's number (+254 …), the amount and the shop name, a 5-minute countdown ring, Resend Request (30 s cooldown) and Cancel Payment. It checks the order every 3 s and switches by itself to paid (then the confirmation), declined/failed, expired or cancelled, without reloading. With real M-Pesa live (`store_settings.mpesa_live`), the server sends the STK Push on place and on resend (`startMpesaPayment`), and the modal reads the order and its latest prompt from the database every second (`lib/mpesa-status.ts`). If no answer has come after 25 s, it asks the server (`checkMpesaPayment`, at most every 15 s), which queries Safaricom. In demo mode a separate "Demo mode" strip under the modal plays the customer's phone (Approve calls `pay_order`, Decline shows the failed state). The modal looks the same either way. Admin → Payments uses the same modal for the KES 1/10 real-money test.
- **Order confirmation.** After checkout, `components/shop/order-confirmed-modal.tsx` opens: "Thank you, <name>!", the order number, total, payment status, reference (copy button) and delivery, with Track Order, Continue Shopping and View Order Details. Closing it leaves a small card on the confirmation step that can open it again.
- **Customer order page** (`/order/<number>`): account side menu, a summary strip, items with photos and variant tags, totals, a 4-stage customer timeline (the admin keeps the full status flow), payment and delivery details, and Download Invoice, Print Receipt and Track Order buttons. A paid order still at `pending` shows as Confirmed.
- **Track Order** (`/order/<number>/track`): summary strip, 4-step progress with times (Confirmed, Processing, Out for Delivery, Delivered; packed counts as Processing. Pickup: Confirmed, Processing, Ready for Pickup, Collected), a delivery-update card, items, delivery details and "What's next?". It updates live on the order's private realtime topic (`components/shop/live-order.tsx`; polls every 30 s only if the connection is down). The banner uses the fixed image `public/brand/delivery-rider-banner.webp`; its text follows the status, with the staff-set `estimated_delivery_at` when out for delivery. Stages and loading are shared in `app/(shop)/order/[number]/order-data.tsx`.
- **Shopping incentives** (`lib/incentives.ts`, one rule for the website cart, checkout and POS): wholesale is per product at 10+ units of that product (the cart total never triggers it). The nudge shows the product closest to its break (at least halfway, within stock), from the engine's price breaks. Free delivery uses the cart-value `free_delivery_threshold` from Settings through `deliveryFee()`, for Nairobi addresses only (no free-delivery nudge outside Nairobi). `components/shop/savings-nudge.tsx` shows both in one card (pink while approaching, green when unlocked). The POS shows the wholesale part only.
- **Search as you type.** `components/search-suggest.tsx` (shop header and admin top bar) suggests matches on every key: products, categories and customers are loaded once per tab and matched in the browser; orders are looked up in the database. Every list page's search box (`components/live-search.tsx`: admin orders, products, customers, inventory, search; shop page) updates the results as you type, keeping the URL's `?q=`. Shop search matches name, brand and category, all words typed.
- **Speed and one-click.** Vercel runs the server in Dublin (`vercel.json` `regions: ["dub1"]`), next to the Supabase database in Ireland; `middleware.ts` runs there too (`runtime: "nodejs"`, 2026-12-29), not at the visitor's nearest edge, because its session and permission checks are database calls; before, every database call crossed the Atlantic from Washington. `loading.tsx` in the shop and admin shows a page skeleton the moment a link is clicked. Forms that post to a server action use `components/submit-button.tsx`, which disables itself and shows a spinner while working. `getUser`, `getProfile` and `getCategories` are cached per request.
- **POS suspended sales and search-first till.** Suspend (F6) holds a sale and its stock in the database for 24 h (extendable up to 7 days); Suspended Sales lists them with a countdown, Resume / Extend / Release; paying a resumed sale releases the hold and deducts stock once. The product area (`app/admin/pos/product-finder.tsx`) shows Frequently Sold (since 2026-12-28: the cashier's own best sellers of 90 days, then the shop's from `pos_best_sellers()`, in stock only) instead of the whole catalogue, with one tile per main category, "View all products" (paged), search-as-you-type, combined filters under one Filter button (category, colour, size/length, brand, stock) and a variant picker that maps to the exact SKU. Brand is used as the supplier (no suppliers table). The POS opens from the list it last had on the device (`catalog-cache.ts`, IndexedDB) and replaces it with the fresh one from `/admin/pos/catalog`; a device with no kept list (no `sparkle-pos-kept` cookie) is sent the first screen, `loadPosFirst()`, with the page meanwhile; the server still confirms every price and stock figure. The sale's actions (Add Customer, Apply Discount, Suspend Sale, Last Receipt) come from one list in `terminal.tsx`: beside the products on a computer, inside the sale sheet on a phone or tablet, each only with its permission. The sidebar of someone who starts at the POS shows their name and role, Point of Sale, Suspended Sales, My Sales, Close Shift, any other page their role is ticked for, and Sign Out (`usePosOnly()` tells a page the menu already has those links).
- **Search, selection and POS cards (doctrine §22–§38).** `components/combobox.tsx`: the shared searchable dropdown (type at once, arrow keys, Enter, Escape, clear, empty state, opens towards the side with room) and `FilterChips`. `components/product-result-row.tsx`: one exact variant as a result row (name, variant, category and brand, SKU, price, compact stock), plus `variantText()` and `stockText()`. The POS uses them: filters are comboboxes with chips and Clear all, remembered for the tab (`sparkle-pos-finder-v1`); search lists one row per variant (arrow keys plus Enter adds; exact SKU or barcode adds at once; clear empty state); cards are variant-first (photo, name, variant, price, stock and Add; SKU and the wholesale break are in the card's tooltip). The product form's category uses the same combobox.
- **Admin pages share one set of pieces (2026-12-22, `AGENTS.md` §10 rule 10).** `PageHeader`, `Stat`/`StatGrid`, `ViewTabs`, `PhoneRows`/`PhoneRow` with `DESKTOP_TABLE` (`components/admin/rows.tsx`) and `CollapsibleCard`. Lists are compact rows on phones and tablets and a table on desktops; history, technical set-up and rarely used tools are collapsed by default (Payments: M-Pesa set-up, real-money test, callback URLs; Inventory: recent stock movements; Settings: announcement bar, homepage banner, price lists).
- **Admin navigation: pages, not popups.** Lists and details open as pages in the admin shell (Recent Sales `/admin/pos/sales`, Sale `/admin/pos/sales/<number>`, Suspended Sales `/admin/pos/suspended`, `/admin/pos/suspended/<reference>`), with database paging (`components/admin/list-controls.tsx`). Small dialogs only for confirmations. `BackLink` (`components/admin/back-link.tsx`) goes back along the pages actually visited in the tab, restoring filters, page and scroll; the POS cart is kept in sessionStorage across pages.
- **Offline POS.** If the till loses its connection while open:
  - it shows Offline and allows cash sales only;
  - it labels stock "last known";
  - it queues sales in the browser (`app/admin/pos/offline-queue.ts`), each with a unique `client_ref`.

  When the connection returns, it syncs them. `pos_complete_sale` returns an already-recorded `client_ref` instead of recording it twice, and refuses a sale that no longer fits the stock. Refused sales stay on the till as "needs attention" for a manager. They are never forced through.

## Database (as of migration `20261225090000`)

**How agents reach the live database from Claude cloud sessions:** a Supabase personal access token is saved on Nicholas's cloud environment as a network secret for `api.supabase.com` (never in the repo or the chat), and SQL runs through `POST https://api.supabase.com/v1/projects/msrgdmzczxgbilxeayck/database/query`. `supabase db push --linked` can't work there: it needs a direct database connection, which the environment doesn't allow. So a merged migration is applied through that endpoint, in one transaction that also inserts its row into `supabase_migrations.schema_migrations` (version and name from the file name), keeping the history the same as `db push` would. Before applying, compare the live history with `supabase/migrations/`, and run the doctrine's rolled-back test.

Migrations, in order:
1. `20261029000000_baseline_schema.sql`: the schema that existed before migrations were tracked.
2. `20261029120000_protect_profile_role.sql`: stops users granting themselves a role or loyalty points.
3. `20261029200000_rls_hardening_and_stock.sql`: storefront stock lookup, function privileges and rebuilt RLS policies.
4. `20261029210000_order_lifecycle_statuses.sql`: adds `paid`, `packed`, `dispatched` and `delivered` to `order_status`.
5. `20261029210100_o2c_schema_and_functions.sql`: O2C tables, columns and business functions (below).
6. `20261029210200_demo_seed.sql`: `demo_seed()`, `reset_demo()` and the initial seed.
7. `20261030090000_store_address.sql`: redefines `demo_seed()` with the real shop address and updates the store location row.
8. `20261030120000_product_images.sql`: adds `demo_images()`, which sets one photo per product in `products.image_urls`. `reset_demo()` now runs `demo_seed()` then `demo_images()`.
9. `20261030150000_store_settings_and_staff.sql`: adds the `store_settings` table (readable by everyone, editable by admins), `delivery_fee()` (now used by `place_order()`), and the admin user functions.
10. `20261030170000_social_links.sql`: adds `facebook_url` and `instagram_url` to `store_settings`.
11. `20261030190000_hero_banners.sql`: adds the `hero_banners` table (anyone can read active banners; admins can write), seeded with the current banner.
12. `20261030210000_kids_collection.sql`: adds `demo_kids_collection()` (idempotent, not callable from the API), which creates the Kids Braids category, the Angels brand and the 8 kids products with prices, stock and photos. `reset_demo()` now runs `demo_seed()`, `demo_images()`, then `demo_kids_collection()`.
13. `20261030230000_glam_hero_focus.sql`: data only. Anchors the homepage banner image to its right edge for the new artwork.
14. `20261031090000_product_details_and_reviews.sql`:
    - adds `products.benefits` (text[]), `products.how_to_use` and `products.ingredients`;
    - adds the `product_reviews` table: anyone can read, staff can delete, and customers write only through `submit_review()`;
    - adds `submit_review()`, which requires a delivered or completed order containing the product, allows one review per customer, and updates `products.rating` and `review_count`;
    - adds `demo_product_details()`, which fills the details for all 74 demo products. `reset_demo()` now also calls it.
15. `20261031120000_admin_create_customer_product.sql`: adds `admin_create_customer()` and `admin_create_product()` (see the function table) for the admin "New Customer" and "Add Product" forms.
16. `20261031150000_product_edit_photos_customer_login.sql`:
    - adds the public `product-images` storage bucket (5 MB; JPEG, PNG or WebP). Anyone can view it; only staff can upload, replace or delete (RLS on `storage.objects`);
    - adds `admin_update_product()` and `admin_set_customer_login()`;
    - redefines `admin_create_product()` to take a list of photos.
17. `20261031180000_pricing_engine_live_pos.sql`:
    - the pricing engine and the `customer_prices` table (see "One system" above);
    - adds the `wholesale` channel, `order_items.price_rule`, `orders.client_ref` (unique) and a reserved-within-stock check;
    - redefines `place_order()` and `pos_complete_sale()`;
    - adds the realtime broadcast triggers and the staff policy on `realtime.messages`;
    - sets the wholesale threshold to 10, and `reset_demo()` keeps it at 10.
18. `20261031200000_kids_demo_ratings.sql`: adds `demo_ratings()`, which gives the 8 Kids Collection products demo ratings (4.5–4.9) so no demo product is unrated. It never overwrites real reviews. `reset_demo()` now calls it after `demo_kids_collection()`.
19. `20261101090000_pos_split_payments.sql`: `pos_complete_sale()` takes a list of payments instead of one method, so a till sale can be split (e.g. part cash, the balance by M-Pesa, card or bank transfer). One `payments` row per method.
20. `20261101120000_vat_and_etims_invoices.sql`: VAT and KRA tax invoices. Adds `products.tax_type` (eTIMS A/B/C/D/E, default B = 16%), `store_settings.kra_pin` and `vat_registered`, `profiles.kra_pin`, `orders.tax_amount`, and `order_items.tax_type`/`tax_rate`/`tax_amount`. New `invoices` table (tax invoices and credit notes, with eTIMS status), issued by the trigger `orders_issue_tax_documents`. `apply_order_tax()` adds VAT in `place_order()` and `pos_complete_sale()`; `price_cart`/`quote_cart`/`pos_quote` return each line's `tax_rate`; `variant_tax_rates()` gives the till every rate.
21. `20261101150000_invoice_seller_kra_pin.sql`: invoices without the shop KRA PIN (issued before it was saved) take it from Settings, if not yet sent to eTIMS; the trigger `store_settings_fill_invoice_pin` does the same whenever the PIN is saved. Invoices that already have a PIN never change.
22. `20261101180000_whatsapp_contacts.sql`: replaces `store_settings.whatsapp` with `whatsapp_contacts` (labelled list, up to 8). The first is the main contact. Set to Maureen (Support, 0702 388 724); Nicholas's own number was removed at his request.
23. `20261102090000_foreign_key_indexes.sql`: an index on each of the 25 foreign-key columns that had none (order items, payments, loyalty history, stock movements and others), so lookups stay fast as data grows.
24. `20261102120000_receipt_links.sql`: `orders.receipt_token` (random, unique) and `public_receipt(token)` (anyone with the link; paid or refunded orders only), for the private receipt link sent on WhatsApp.
25. `20261103120000_order_tracking_eta_live.sql`: `orders.estimated_delivery_at` (staff set it at dispatch through `set_delivery_estimate()`, staff only), and live tracking for customers: the trigger `orders_broadcast_customer` broadcasts on the private topic `order:<id>`, which only that order's customer and staff may receive (policy on `realtime.messages`).
26. `20261104120000_pos_suspended_sales.sql`: suspended POS sales. `pos_suspensions` / `pos_suspension_items` / `pos_suspension_events` (staff read only; changes via functions). `pos_suspend_sale()` holds stock in `inventory_levels.reserved` for 24 h; `pos_extend_suspension()`, `pos_release_suspension()`; `pos_complete_suspended_sale()` releases the hold and records the sale in one transaction; `expire_pos_suspensions()` runs every minute via pg_cron (and when a till lists suspensions).
27. `20261105090000_product_combo_options_barcode.sql`: `admin_create_product()` / `admin_update_product()` accept two-part options (`colour_length`, `colour_size`; rows carry `option` + `option2`; the variant is named "Colour · Length") and an optional unique `barcode` per variant. Editing no longer clears the attributes the option type doesn't use (it used to wipe a wig's colour when saved by length).
28. `20261105120000_social_tiktok_youtube.sql`: `store_settings.tiktok_url` and `youtube_url` (nullable), set in Admin → Settings. The footer shows a social icon only for links that are set.
29. `20261106090000_brands_featured_rank.sql`: `brands.featured_rank` (null = not featured) ordered the Shop page's "Shop by Brands" row. It is set for L'Oréal Paris, Garnier, Nivea and Maybelline (Nicholas's choice). The row was removed on 2026-12-02 (brands are in the Filter panel), so nothing reads the column now.
30. `20261107090000_announcements.sql`: `announcements` holds the storefront's rotating top bar. Columns: `text`, `mobile_text`, `icon` (a checked list), `href`, `is_active`, `sort_order`. In the text, `*phrase*` is highlighted and `{free_threshold}` becomes the free-delivery amount. Anyone can read active rows, and only admins can change them (Admin → Settings → Announcement bar). It is seeded with 4 messages.
31. `20261107120000_announcements_updated_by_index.sql`: indexes `announcements.updated_by`. It was the only unindexed foreign key.
32. `20261108090000_health_ping.sql`: `public.ping()` returns `now()`, reads no tables and is executable by anon and authenticated. The daily keep-alive check calls it (`docs/supabase-keep-alive.md`).
33. `20261111120000_vat_inclusive_prices.sql`: **prices include VAT**.
  - `apply_order_tax()` works out the VAT inside each line as amount × rate ÷ (100 + rate), and the delivery VAT the same way. The total is the lines less the discount, plus delivery.
  - New column `orders.prices_include_vat` and `invoices.prices_include_vat`: true for new orders; existing orders and invoices are set false and keep their amounts.
  - `issue_tax_documents()` and `public_receipt()` read the flag.
  - `lib/tax.ts` matches this rule to the cent.
34. `20261201190000_place_order_client_ref.sql`: `place_order()` takes `p_client_ref`, a reference the checkout makes once and sends with every attempt. If this customer already has an order with that reference (`orders.client_ref`, unique since migration 20), it returns that order instead of placing a second one; another customer's reference is refused. The old five-argument call still works (the reference defaults to null).
35. `20261202120000_popular_products.sql`: `popular_product_ids(p_limit, p_days)`, the shop's best sellers for the home page "Popular Now" section (below).
36. `20261209120000_product_label_audit.sql`: the `product_label_audit` table, staff only (staff read and write, admins delete). For catalogue work from Sparkle's own product photos: one row per product, or per option, with the exact label text read from the photo (`label_text`, kept as printed), the photo file names (`source_photos`), and what still needs a person (`review_flags`: `price` for a temporary "Needs Price Review" price, `size`, `details`, `claims` for medical, whitening, weight-loss or condition claims held back from the shop, `match`, `duplicate`, `photo`; `review_note` says what to check). A row is open while it has flags and `reviewed_at` is null. Nothing in it is shown to shoppers.
37. `20261210090000_sold_counts_and_review_requests.sql`: `store_settings.sales_count_since` (date sales counts start from, 2026-12-10, so demo and test orders don't count), `product_sold_counts(uuid[])` (below), and the trigger `orders_request_review`: when an order with a customer account becomes delivered or completed, including a till sale to a known customer, the customer gets one notification, "How was your order?", linking to `/order/<number>#rate`.
38. `20261210120000_email_outbox.sql`: the email skeleton. Table `email_outbox` (staff read and cancel; admins delete; only database functions write). `request_order_review()` now also queues a `review_request` email, one per order, when the customer's profile has an email. **Nothing sends yet.** When a provider is chosen, a sender (Supabase Edge Function or server job) takes `queued` rows, replaces `{link}` in `body_text` with the site address plus `link_path`, sends, and sets `status` to `sent` or `failed`, with `attempts`, `last_error` and `sent_at`. The provider's API key goes in the environment settings, never in the repo.
39. `20261214120000_test_orders.sql`: `orders.is_test`. `cancel_order(p_order_id, p_reason, p_is_test default false)` replaces the two-argument version. With `p_is_test` it cancels as usual (stock released, payment refunded), marks the order as a test and doesn't notify the customer. Admin Orders, the dashboard, the customer page and the shopper's account leave test orders out. Search still finds them by number, and the order page shows a "Test order" badge. Sales figures already leave out cancelled orders.
40. `20261215090000_shop_search.sql`: `shop_search(...)` filters, sorts and pages the Shop in the database and returns one page of product ids, the total and the filter options. It uses the same rules as before: one option must pass every option filter; search words can be in option details; products with their own photo come first except in price sorts. The Shop page, related products and admin search use it through `searchShop()` (`lib/catalog.ts`).
41. `20261215091000_admin_stock_alert_counts.sql`: `admin_stock_alert_counts()` (staff only) counts out-of-stock and low-stock rows for the admin bell, instead of every admin page reading all stock rows.
42. `20261215092000_admin_product_search.sql`: `admin_product_search(...)` (staff only) does Admin → Products' search, filters, tabs, sort, paging and summary cards in the database (`loadProductList()`, `app/admin/products/list-data.ts`).
43. `20261215100000_product_save_tax_type.sql`: `admin_create_product()` and `admin_update_product()` also save `products.tax_type` (from `p_product.tax_type`; default 'B' on create, unchanged on edit when missing), so saving a product is one step.
44. `20261215110000_test_order_invoices.sql`: `invoices.is_test`. A test order's invoice and credit note are test documents: `cancel_order(..., p_is_test => true)` marks them, the 26 existing ones were marked, and Admin → Invoices leaves them out. **The eTIMS sender must skip `is_test` documents.**
45. `20261215120000_order_flow_automation.sql`: fewer order steps. An order already paid at checkout skips "Confirm Order" and "Mark as Paid" (its first step is "Start Processing"); unpaid cash orders keep both. `advance_order()` keeps the staff check and calls `advance_order_as()` (not callable by users), which `complete_delivered_orders()` also uses to complete orders delivered 3+ days ago, awarding their loyalty points. pg_cron runs it hourly (`complete-delivered-orders`, minute 17).
46. `20261216090000_delivery_fee_by_county.sql`: `delivery_fee()` charges the Nairobi fee when the county is Nairobi (or the town is "Nairobi"), so "Westlands, Nairobi" no longer pays the rest-of-Kenya fee. Checkout picks the county from Kenya's 47 (`lib/kenya.ts`).
47. `20261219090000_one_whatsapp_number_nairobi_free_delivery.sql`: `store_settings.whatsapp_number` (set to 0702 388 724) replaces the WhatsApp contacts list; `delivery_fee()` gives free delivery (over the threshold, or to a free area) to Nairobi addresses only, and everywhere else paid `delivery_fee_other` (until migration 49); the free-delivery announcement now says "within Nairobi".
48. `20261219091000_drop_whatsapp_contacts.sql`: drops `store_settings.whatsapp_contacts` (applied once the app reading `whatsapp_number` was live).
49. `20261219120000_courier_delivery_outside_nairobi.sql`: `in_nairobi(jsonb)`; `delivery_fee()` charges 0 outside Nairobi (the customer's preferred courier charges apply); `place_order()` refuses a delivery outside Nairobi with no `courier` in `p_delivery`.
50. `20261219121000_drop_delivery_fee_other.sql`: drops `store_settings.delivery_fee_other` (applied once the app no longer read it).
51. `20261219130000_county_decides_nairobi.sql`: `in_nairobi()` goes by the county; the town counts only when there is no county (checkout's town starts as "Nairobi", so it can't decide).
52. `20261219140000_announcement_messages.sql`: the bar's four messages (free Nairobi delivery over the threshold; countrywide delivery; fast, reliable delivery across Kenya; track your order); "Original products, trusted brands" kept inactive.
53. `20261220090000_product_details.sql`: `products.details` (jsonb, default `{}`) holds the optional category facts: `short_description`, `product_type`, `skin_type`, `fragrance_type`, `size`, `scent_notes`, `suitable_for`, `label_claims`, `warnings`, `important_info`. The `products_details_shape` check allows only those keys, each text of at most 2,000 characters. `admin_create_product()` / `admin_update_product()` save `p_product->'details'` (trimmed, without empty values; an update without the key leaves them).
54. `20261221090000_track_order_link.sql`: the announcement "Track your order" links to `/account#orders` (it linked to `/order/track`, which is not a page).
55. `20261221100000_remove_loyalty_points.sql`: loyalty points are removed (Nicholas, 2026-12-21). Drops `loyalty_transactions` and `profiles.loyalty_points`; `advance_order_as()`, `pos_complete_sale()`, `guard_profile_privileges()` (role protection unchanged) and `demo_seed()` no longer award, guard or seed points, and the completed-order message no longer mentions them.
56. `20261221120000_remove_reset_demo.sql`: Reset demo is removed (Nicholas, 2026-12-21). Drops `reset_demo()`, `demo_seed()`, `demo_images()`, `demo_kids_collection()`, `demo_ratings()` and `demo_product_details()`. `demo_seed()` deleted every product, order and customer, so on the real catalogue it would have wiped it (it also no longer ran, because held till sales block deleting variants).
57. `20261221140000_mpesa_daraja.sql`: real M-Pesa through Safaricom Daraja (Nicholas, 2026-12-21; `docs/mpesa.md`).
  - `store_settings.mpesa_live` (default false): checkout's live switch.
  - `payment_transactions`: the M-Pesa ledger, one row per STK attempt or C2B payment, linked to order, payment and customer; `checkout_request_id` and `mpesa_receipt` unique.
  - `payment_callbacks`: every message to or from Safaricom (append-only audit trail).
  - Server-only functions (`service_role`): `payment_stk_check`, `payment_stk_record`, `payment_stk_result` (idempotent; pays when the route verified the callback, or after Safaricom's status query confirms; see migration 58), `payment_c2b_record` (pays an order only on an exact order-number and amount match; confirms till codes; otherwise `unmatched`), `payment_log`.
  - Staff: `payment_link`, `payment_resolve`. Admins: `payment_create_test_order` (KES 1/10, `is_test`), `payment_set_live` (needs one successful test).
  - Internal: `payment_settle` (marks payment and order paid, event, notification; also used by `pay_order`), `mpesa_amount` (whole shillings).
  - `pay_order` is refused in live mode and for test orders; `mpesa_reference()` refuses to invent a code in live mode (so the till needs the real code).
58. `20261221160000_mpesa_settle_on_callback.sql`: a verified Safaricom success callback settles the payment at once instead of waiting 15–40 s for the status query (Nicholas, 2026-12-21). `payment_transactions.verified_by` gains `stk_callback`, and `payment_stk_result()` records which one confirmed the payment. The checks themselves are in the callback route (`callbackChecks()` in `lib/mpesa.ts`); the status query stays as the fallback.
59. `20261222090000_product_stock_counts_match_inventory.sql`: Admin → Products' stock counts match Inventory and its sidebar badge (Nicholas, 2026-12-22). `admin_product_search()` reads stock as Inventory does (every stock row, hidden products included). The Low Stock card is the badge's number (options low or out, from `admin_stock_alert_counts()`) and Out of Stock its out-of-stock options. Filters: low = any option at or under its reorder level, out = any option with nothing available. Each listed product's stock and state come back in `stock`.
60. `20261225090000_placeholder_previous_prices_and_stock.sql`: placeholder previous prices and stock (Nicholas, 2026-12-25). Every retail `product_prices.compare_at_amount` that was empty is set 10–30% above `amount` (picked from the option's id, rounded up to a shelf figure), so every card shows a struck-through price and a discount badge; `amount` and wholesale prices are unchanged. The 9 visible options with no stock get 10 units of demo stock, each with a `stock_movements` row. Data only, no schema change.
61. `20261226120000_order_refunds.sql`: refunds after dispatch. New table `order_refunds` (amount, `delivery_amount`, `method`, `reference`, `reason`, `items`, `credit_note_id`; RLS: staff and the order's customer read, nobody writes directly) and `refund_order(p_order_id, p_items, p_delivery, p_method, p_reference, p_reason)`, admins only (`is_role_admin()`): works out the money from the order lines, optionally puts units back in stock (`stock_movements.movement_type = 'return'`), issues a credit note for exactly what was refunded, sets `orders.payment_status` to `partially_refunded` or `refunded` (and `orders.status` to `refunded` when everything is back). An order can now have several credit notes: `invoices_order_id_kind_key` is replaced by the partial unique index `invoices_one_invoice_per_order`.
62. `20261226150000_error_log.sql`: error alerts. Table `error_log` (one row per distinct failure: `source`, `path`, `message`, `occurrences`, `alerted_at`; staff read, nobody writes directly) and `error_record(p_source, p_path, p_message)`, callable only by the server (`service_role`): records the failure and returns whether to email (once an hour per failure, six an hour in all).
63. `20261226170000_delivery_proof.sql`: proof of delivery. `orders.delivered_by`, `delivery_reference`, `received_by`, `received_at`; `set_delivery_details(p_order_id, p_delivered_by, p_reference, p_received_by)` (staff; only what is given changes); `advance_order_as()` now refuses to dispatch a delivery without `delivered_by`, and to mark any order delivered without `received_by`.
64. `20261227090000_return_requests.sql`: customer returns. Enum `return_status` (`requested`, `approved`, `declined`, `refunded`), table `return_requests` (`order_id`, `status`, `reason`, `items`, `staff_note`; one open return per order; staff and the order's customer read, nobody writes directly), `request_return(p_order_id, p_items, p_reason)` (the order's own customer; delivered or completed and paid; notifies every staff member), `decide_return(p_return_id, p_approve, p_note)` (staff; declining needs a note; the customer is told), and a trigger on `order_refunds` that marks the approved return `refunded`. No return window is enforced: Sparkle has not confirmed one.
65. `20261227120000_till_closes.sql`: end-of-day till close. Table `till_closes` (`cashier_id`, `from_at`, `to_at`, `sales_count`, `totals` per method, `cash_refunds`, `opening_float`, `expected_cash`, `counted_cash`, generated `difference`, `note`; admins read all, a cashier their own, nobody writes directly), `till_summary(p_cashier)` (staff: own till; admins: any; sales by `orders.created_by` since that cashier's last close, or since midnight in Nairobi, leaving out cancelled and test sales) and `close_till(p_counted, p_float, p_note)` (a note is required when the count differs).
66. `20261227150000_mpesa_sweep.sql`: lost M-Pesa confirmations. Extension `pg_net`; table `payment_sweep_tickets` (RLS on, no policies); `site_url()`; `payment_sweep_pending()` and `payment_sweep_ticket_use(p_ticket)` (server only, `service_role`); `payment_sweep_tick()` (run every minute by the `pg_cron` job `mpesa-sweep`: when a prompt has waited more than a minute it calls `/api/pay/sweep?ticket=…` with a one-time ticket good for two minutes).
67. `20261227180000_settings_audit.sql`: trigger `store_settings_audit` writes `settings.updated` (with the names of the changed columns) to `activity_log`; index `activity_log_created_idx`. The audit trail is shown at `/admin/activity` (admins only), worded by `describeActivity()` in `lib/activity.ts`: a new `activity_log` action gets its wording there.
68. `20261227200000_profile_usernames.sql`: `profiles.username` (unique, lower-case; only an admin changes it: trigger `guard_profile_username`), set to `admin` and `cashier` for the two internal accounts; `login_email(p_username)` (service role only) for the sign-in form.
69. `20261228080000_app_role_values.sql`: adds `manager`, `associate_manager` and `cashier` to the `app_role` enum (unused until the permission tables; `staff` stays until its accounts are moved).
70. `20261228090000_role_permissions.sql`: the one permission framework. `permissions` (31 keys in 11 areas; `admin_only`, `cashier_allowed`, `has_limit`), `role_permissions` (Manager, Associate Manager, Cashier; proposed defaults; discounts off with no limit assumed), `has_permission(key)`, `permission_limit(key)`, `my_permissions()`, and `set_role_permission()` (admin only; logs `role.permission_changed` with before and after). Not used by any policy or function yet.
71. `20261228110000_team_users.sql`: `admin_list_users()` returns `username` and every non-customer; `admin_save_staff_user()` takes `p_username`, logs before and after, and no longer reactivates a deactivated person; `active_admin_exists()` guards the last active Admin in save and in `admin_set_user_active()`; three permission labels reworded (no "till").
72. `20261228150000_roles_switch_over.sql`: the switch-over. `is_admin()` = any team member; `has_any_permission()`; `staff` accounts become `cashier`; every "any staff" policy and function guard rewritten to its permission; write policies on `orders`, `order_items`, `payments` dropped; read policies for `inventory_levels`, `inventory_locations`, `stock_movements`, `customer_notes`; a cashier reads only orders they rang up (`orders.created_by`); triggers `guard_order_discount` (`pos.discount` and its limit) and `guard_price_change` (`products.price`).
73. `20261228170000_fast_order_rules.sql`: the read policies of `orders` and what hangs off it (`order_items`, `payments`, `order_events`, `order_refunds`, `return_requests`, `invoices`) rewritten so the permission is evaluated once per query, not per row (same access; about 50 times faster).
74. `20261228190000_concurrency_guards.sql`: closes the gaps the 20-cashier test found (`CONCURRENCY_DOCTRINE.md`). `pos_complete_suspended_sale` rewritten so a suspended sale yields at most one order (unique index `pos_suspensions_one_order`; a second attempt is refused with the sale number, the same request again is answered with its sale). `pos_complete_sale` requires `p_client_ref`, locks on it and on a typed M-Pesa code, holds its cashier's shift lock (shared) and stamps `orders.created_at` when recorded; `place_order` locks on its reference; `close_till` sets `to_at` under the exclusive shift lock; `adjust_stock` locks the stock row; stock rows are locked in id order everywhere. Broadcast triggers added on `till_closes`, `order_refunds`, `return_requests`, `payment_transactions`.
75. `20261228210000_refund_shift_lock.sql`: `refund_order` holds the shift lock of the person refunding (shared) and stamps `order_refunds.created_at` when recorded, so a cash refund and that person's Close Shift never overlap.
76. `20261228230000_pos_best_sellers.sql`: `pos_best_sellers()` returns the shop's best-selling options as a ranking only (90 days and 7 days; no quantities or orders) to anyone with `pos.sell`, so a cashier's Quick Picks and Fast-Moving show the shop's best sellers although a cashier reads only their own sales.
77. `20261229010000_keep_awake.sql`: `store_settings.keep_awake` (default on) and `keep_awake_tick()`, run by pg_cron job `keep-awake` every 5 minutes: with the switch on it opens `site_url()` `/` and `/login` through `pg_net`, so the site's server doesn't go to sleep (first page after 30 quiet minutes measured at 3.4 s, against 0.4 s awake). Reads two public pages only. The Admin turns it off in Settings, "Keep the site awake". **`site_url()` must be updated at the domain change** (same note as the M-Pesa sweep).
78. `20261229020000_keep_awake_staff.sql`: `keep_awake_tick()` also opens `/admin`, `/admin/pos`, `/admin/orders` and `/admin/products`, signed out (each answers with a redirect to sign-in), so the staff side of the server stays awake as well. With only `/` and `/login`, the first shop page after 30 quiet minutes fell from 3.4 s to 1.6 s but signing in (2.1 s) and Orders (1.6 s) did not improve.
81. `20261230020000_ai_studio_photos.sql`: studio pictures made by OpenAI. Permission `products.ai_photo` (off for every role by default); table `ai_usage` (one row per request: who, what, result, tokens; RLS, no write policy); `ai_usage_begin()` enforces the permission and the limits (one at a time, 30 a person an hour, 300 for the shop a day); `ai_usage_finish()` records the result. The client is `lib/openai.ts` (server only, `OPENAI_API_KEY`, Responses API).
80. `20261230010000_pos_mpesa_request.sql`: a real M-Pesa request from the POS (`docs/mpesa.md`, "At the POS"). `payment_transactions.pos_client_ref`; `payment_pos_stk_check()` and `payment_pos_stk_record()` (server only); `pos_mpesa_status()` (the cashier's own request); `payment_stk_result()` holds a confirmed POS request as `unmatched` until its sale; `pos_complete_sale()` accepts `{method: "mpesa", prompt: <request id>}` only when Safaricom confirmed it for that sale and amount, and links it.
79. `20261229030000_close_shift_wording.sql`: wording only. `permissions.label` for `pos.close_till` is "Close own shift and count the cash" and for `pos.view_all` "See other cashiers' sales and shift closes".

Tables in `public`, all with RLS on:
- **People:**
  - `profiles`: 1:1 with `auth.users`; `role` is `app_role` (customer, staff or admin); also stores email, date of birth and notification preferences.
  - `customer_addresses`, `customer_notes`
  - `wholesale_accounts`: business name and price tier per wholesale customer.
  - `notifications`: per customer, written by the order functions.
- **Catalogue:**
  - `categories`: nested via `parent_id`. The "Hair" parent holds Wigs, Hair Pieces, Braids, Extensions and Hair Care.
  - `brands`, `products`
  - `product_variants`: SKU, barcode, length, colour, shade, size, texture.
  - `pricing_tiers`: retail, and wholesale with a minimum of 6 items.
  - `product_prices`: one price per variant per tier, in KES.
- **Inventory:**
  - `inventory_locations`: one store, "Main Store".
  - `inventory_levels`: `quantity` on hand, `reserved` for open online orders; available = quantity − reserved; `reorder_level` drives "Low Stock".
  - `stock_movements`
- **Sales:**
  - `orders`: channel `online`, `pos` or `wholesale`; `client_ref` (till sales, unique); holds a customer contact snapshot, `delivery_method`, `promotion_id` and `created_by`.
  - `order_items`, `payments`, `promotions`
  - `payment_transactions` (M-Pesa ledger) and `payment_callbacks` (Safaricom audit trail)
  - `order_events`: the status timeline.
- **Other:** `wishlists`, `wishlist_items`, and `activity_log` (staff actions).

**Order lifecycle:** `pending` (shown as "New") → `confirmed` → `paid` → `processing` → `packed` → `dispatched` → `delivered` → `completed`, or `cancelled`.
- Placing an online order **reserves** stock.
- **Dispatch** deducts it.
- **Cancel** releases it.
- **POS sales** are created as `completed` and deduct stock immediately.

Business functions. All are `SECURITY DEFINER` and validate the caller and their input; the app calls them with the user's session:

| Function | Who | What it does |
| --- | --- | --- |
| `place_order(items, contact, delivery, payment_method, promo_code, client_ref)` | signed-in customer | Returns the existing order when `client_ref` was already used by this customer (a resent checkout). Otherwise prices every line through the pricing engine (wholesale accounts get their tier; 10+ units get wholesale), records channel `online` or `wholesale`, checks and reserves stock, applies the promo, works out delivery, and creates the order, items, pending payment, event and notification |
| `pay_order(order_id, phone)` | order's customer | Simulated M-Pesa/card success (demo only: refused when `store_settings.mpesa_live` is on, and for test orders) |
| `payment_stk_result(…)`, `payment_c2b_record(…)` | server (`service_role`) only | Record Safaricom's STK result or C2B payment; the only way an online M-Pesa payment is marked paid (`docs/mpesa.md`) |
| `payment_link(transaction, order_number, note)` / `payment_resolve(transaction, note)` | staff | Match an unmatched M-Pesa payment to an order (amount must match), or record how it was settled |
| `payment_create_test_order(amount, phone)` / `payment_set_live(on)` | admin | KES 1/10 real-money test order; checkout's live switch (needs one successful test) |
| `advance_order(order_id, note)` | staff | Moves the order one lifecycle step. Handles payment confirmation and stock deduction on dispatch. A paid order skips confirm and paid |
| `complete_delivered_orders()` | pg_cron (hourly) | Completes orders delivered 3+ days ago. Uses `advance_order_as()`, the internal step function |
| `keep_awake_tick()` | pg_cron (every 5 minutes) | Opens the site's home and sign-in pages, and the staff pages signed out, when `store_settings.keep_awake` is on, so its server stays awake |
| `cancel_order(order_id, reason)` | staff | Cancels before dispatch and releases stock |
| `pos_complete_sale(customer, items, discount, payments, client_ref, offline_at)` | staff | In-store sale priced by the engine (no manual tier). Records channel `pos` or `wholesale`, deducts stock atomically, and records payments. `payments` is a list of up to 5 `{method, amount, phone?, reference?}` (cash, M-Pesa, card, bank transfer): cash is the amount received and gives change; the others can't add up to more than the total. An M-Pesa code can be used only once. Returns the recorded payments. Idempotent by `client_ref`. Offline sales must be cash |
| `apply_order_tax(order)` | internal | Adds VAT to an order: spreads the discount over the lines, VAT per line by the product's tax type, VAT on delivery at the standard rate; sets `orders.tax_amount` and the total. `lib/tax.ts` repeats the same rule so screens match to the cent |
| `tax_rate(type)` / `effective_tax_type(type)` / `variant_tax_rates()` | anyone | VAT % for an eTIMS tax type (B 16, E 8, others 0; all 0 and type D when the shop isn't VAT registered), and every active variant's rate |
| `issue_tax_documents()` (trigger on `orders`) | internal | When an order becomes paid, issues its tax invoice (`INV-…`) with a snapshot of the lines and the VAT summary per tax type; when a paid order is refunded, issues a credit note (`CN-…`). Both start as eTIMS `pending` |
| `refund_order(order, items, delivery, method, reference, reason)` | admins | Refunds some or all of a dispatched, delivered or completed paid order; see migration `20261226120000` |
| `quote_cart(items)` | anyone | Engine prices and live availability for the caller's own cart |
| `pos_quote(customer, items)` / `pos_price_sheet(customer)` | staff | Engine prices for a till cart / price breaks for every product |
| `adjust_stock(variant_id, delta, reason)` | staff | Receive stock or correct counts |
| `admin_list_users()` | admin | Work users (staff and admins), with active status and last sign-in |
| `admin_save_staff_user(email, name, phone, role, password)` | admin | Creates a work user with a temporary password, or updates an existing account's role, phone or password. Admins can't remove their own admin role |
| `admin_set_user_active(user_id, active)` | admin | Deactivate (blocks sign-in and ends sessions) or reactivate a user. Not allowed on yourself |
| `delivery_fee(method, delivery, amount)` | anyone | The delivery rule, read from `store_settings`: Nairobi (county or town): free over the threshold or to a free area, else the Nairobi (bike) fee; elsewhere 0, because the customer's preferred courier charges apply (`in_nairobi()` decides). `deliveryFee()` in `lib/format.ts` mirrors it for the cart estimate |
| `admin_create_customer(name, phone, email, business, location)` | staff | Adds a customer without a password (they can't sign in yet). Rejects a duplicate phone (0712… and +254712… count as the same) or email. An optional business name creates a wholesale account |
| `admin_create_product(product jsonb, variants jsonb)` | staff | Adds a product with 1–20 options, retail and wholesale prices (wholesale ≤ retail) and opening stock, recorded as a `purchase` stock movement. Makes the slug, SKUs and a new brand if needed. Returns the slug |
| `admin_update_product(id, product jsonb, variants jsonb)` | staff | Edits details, photos (up to 10; the first is the main one), visibility and options. Options: price, SKU, reorder level, hide or show, and new options with opening stock. The slug never changes. Every existing option must be sent (hide, don't delete), and at least one must stay visible. Stock is changed only through `adjust_stock()` |
| `admin_set_customer_login(customer, email, password)` | staff | Gives a customer online access, or resets a forgotten password: sets their email and a temporary password (8+ characters) and creates the email sign-in identity. Customers only; the password is never logged |
| `submit_review(product, rating, body)` | customer | Posts a review for a product from a delivered or completed order (one each) and updates the product's rating |
| `popular_product_ids(p_limit, p_days)` | anyone | Best-selling product ids: units sold in the last `p_days` days (default 90, capped 1–365), cancelled orders and hidden products left out, up to `p_limit` (default 24, capped 1–48). SECURITY DEFINER because visitors can't read orders; it returns ids only, nothing about orders or customers |
| `product_sold_counts(uuid[])` | anyone | Units sold per product (up to 100 ids) from orders not cancelled since `store_settings.sales_count_since`. SECURITY DEFINER; returns totals only. The product page shows "Sold 10+ times" (rounded down to 10, 20, 50, 100, 200, 500, 1,000) and nothing below 10 |
| `get_variant_stock(uuid[])` | anyone | Storefront availability (`quantity_available`, `in_stock`, `low_stock`) |
| `shop_search(category, q, brand, color, length, size, min, max, in_stock, offers, sort, offset, limit)` | anyone | One page of Shop product ids, the total and the filter options (jsonb) |
| `admin_stock_alert_counts()` | staff | Out-of-stock and low-stock counts for the admin bell |
| `admin_product_search(q, category, brand, stock, show, sort, offset, limit)` | staff | One page of Admin → Products ids, the total, the summary-card counts and the brand list (jsonb) |
| `is_admin()` / `is_role_admin()` | signed-in | Staff-or-admin / admin-only checks used by policies |

Other triggers: `handle_new_user` (creates the profile, with email), `guard_profile_privileges` (protects `role`), and the event trigger `ensure_rls`.

Policy conventions:
- one permissive policy per role per action
- `auth.uid()` and `is_admin()` are wrapped as `(select ...)`
- staff policies apply `to authenticated`.

Follow this pattern for new tables.

Gotcha: Supabase blocks `DELETE`/`UPDATE` without a `WHERE` clause in API requests. Bulk statements inside functions need `where true`.

**Seed:**
- **Catalogue:** 66 products (124 variants).
- **Customers:** 20 retail customers including Grace Achieng, and 3 wholesale salons.
- **Orders:** 30 orders over 30 days: mixed channels, statuses and payment methods, plus Grace's history.
- **Promotions:** `SPARKLE10` (10% over KES 3,000), `WIGWEEK` (KES 1,500 off over KES 15,000), and one expired.
- **Stock:** demo situations include Bright Glow Serum at 6 units (about 1 sold a day, reorder level 5), plus several low-stock and two out-of-stock items.

The seed uses fixed IDs and a fixed random seed. The newest seeded orders are timed relative to when the seed runs, so **reset just before a demo** to make "today" look right.

## Decisions

| Date | Decision | By |
| --- | --- | --- |
| 2026-12-21 | A Safaricom STK success callback settles the payment at once when every check passes: the secret URL token; Safaricom's published callback IPs; the CheckoutRequestID and MerchantRequestID of our waiting prompt; the exact amount and phone; a new, well-formed receipt code. The database still re-checks the order and amount and stays idempotent. STK Push Query is now the fallback only: callbacks that fail a check, missed callbacks, pending prompts and reconciliation | Nicholas |
| 2026-12-21 | Real M-Pesa through Safaricom Daraja (production app, shortcode 1242786), replacing the 2026-12-15 "keep pending" for Daraja only (card, stock count and eTIMS stay pending). Keys only in Vercel's server environment. An order is marked paid only by Safaricom's confirmed result (STK callback plus status query, or an exactly matching C2B payment), never by the browser; duplicates change nothing; payments that don't match exactly wait for staff. Checkout stays simulated until an admin switches it live after a real KES 1/10 test; while live, card is "Coming soon" and the till needs the customer's real M-Pesa code | Nicholas |
| 2026-12-01 | Add/Edit Product: a single-item product (no options) has its price and stock on Basic Details, with "Same as retail" for the wholesale price (ticked only while the two prices match); the Pricing & Stock tab shows only for products with options. Goal: a non-expert adds a product from one screen | Nicholas |
| 2026-12-02 | Agents merge their own PRs once checks pass and there are no conflicts, without asking (`AGENTS.md` §5). Decisions that are Nicholas's (business rules, design choices, deleting things) are still asked first | Nicholas |
| 2026-12-01 | Keep every agent (Claude, Codex, Lovable, others) on the same page: `AGENTS.md` now asks each agent to read every WORKLOG entry since its own last one, to merge `main` before resuming a branch, to name overlapping PRs, and to follow the shared code rules in its new section 10 (first rules: `safeAction()`, `keepValues()`, unsaved work kept in the browser). New all-agent rules go there | Nicholas |
| 2026-12-01 | Add/Edit Product is one guided journey with Back and Next: 1 Product (name, category, brand, photos) · 2 Price & stock (one item or options as cards, "Wholesale price is the same as retail", stock) · 3 Details, optional · 4 Review & save. No sideways-scrolling tabs. VAT, SKU, barcode and the low-stock alert level sit under "More settings" with defaults. Editing can open any step and save from any step. Replaces the earlier tabbed layout and the single-item Price & Stock card | Nicholas |
| 2026-12-27 | The till has no barcode scanner: products are found by search alone (Nicholas). The scan button and the word "scan" are gone from the till; typing a product code and pressing Enter still adds that product. This overrides "Search / Scan" in `UX_NAVIGATION_DOCTRINE.md` §POS for Sparkle. The row of shortcut buttons under the products is gone too (its actions are in the sale panel; F2 to F7 still work), and on phones every filter is under one Filters button beside the search box. |
| 2026-12-01 | Add/Edit Product keeps unsaved work in the browser until it is saved or discarded, and brings it back after a crash, dropped connection or reload. It never saves to the database by itself; one press of Save finishes, so nothing is created twice | Nicholas |
| 2026-12-01 | AI product captions are planned but **not built yet**, and no AI service is connected. When added: a "Write with AI" button (not automatic) on Basic Details that reads the name, brand and first photo, looks the product up, and drafts the description, benefits, how to use and key ingredients, plus a category suggestion only when none is chosen. Every field stays editable and is marked as an AI draft; nothing saves until Save Product. Planned with the Claude API on the server (`ANTHROPIC_API_KEY`, server-only); needs Nicholas's go-ahead and key first. No placeholder UI meanwhile | Nicholas |
| 2026-10-29 | `nicsdeep/sparklebeauty` is the single GitHub repo. All work goes through branches and PRs | Nicholas |
| 2026-10-29 | `sparkle-beauty` is the single Supabase project. Schema changes only through migrations | Nicholas |
| 2026-10-29 | The written design system overrides the mockups | Nicholas |
| 2026-10-29 | Stack: Next.js 15 + Supabase on Vercel. Money and stock changes only through database functions; no service-role key in the app | Claude, for the CEO demo |
| 2026-10-30 | One pricing engine in the database for every channel: negotiated, then wholesale account, then 10+ units, then retail. Wholesale sales are their own channel. The till works offline for cash only and never forces a sale past real stock | Nicholas |
| 2026-10-31 | Sparkle is VAT registered. Prices are VAT-exclusive: VAT is added on top at the till and checkout. Tax invoices are built now; the KRA eTIMS connection is added when the KRA credentials are available | Nicholas |
| 2026-11-11 | **Prices include VAT** (replaces the 2026-10-31 VAT-exclusive rule). Sparkle's shelf prices already include VAT, so customers pay the shelf price, and receipts and invoices show the VAT inside it. Orders from before the switch keep their amounts | Nicholas |
| 2026-12-15 | Real M-Pesa (Daraja), a card provider, the real stock count and KRA eTIMS stay pending until Nicholas says the domain is ready. Until then payments stay simulated and the demo stock stays; everything else must keep working without errors | Nicholas |
| 2026-12-15 | Orders: a paid order skips "Confirm" and "Mark as Paid" (4 clicks instead of 7); a delivered order completes itself after 3 days and earns its points. Part of simplifying admin workflows | Nicholas ("simplify admin workflows … fully automate") |
| 2026-12-16 | Admin menu grouped into Sell, Catalogue, Customers and Money. Retail removed (its figures are on Reports, Dashboard and Orders; "Shop sales by hour" moved to Reports) and Categories removed (read-only counts; Products filters by category). `/admin/retail` and `/admin/categories` redirect (`next.config.ts`) | Nicholas ("simplify admin workflows") |
| 2026-12-19 | One WhatsApp number, 0702 388 724, for every customer-facing WhatsApp link (`store_settings.whatsapp_number`); the Support/Admin/Sales list is gone | Nicholas |
| 2026-12-19 | Free delivery over KES 10,000 is within Nairobi only; countrywide delivery is available and outside Nairobi the normal fee applies. Wording everywhere comes from `deliveryPromise()`: "Free delivery over KES 10,000 within Nairobi · Countrywide delivery available" | Nicholas |
| 2026-12-19 | Delivery within Nairobi is by bike for KES 300 (free over KES 10,000 and to CBD); the rest of Kenya goes by the customer's preferred courier at the courier's charges, named at checkout and not added to the order total. The "rest of Kenya" fee is gone | Nicholas |
| 2026-12-20 | Add/Edit Product step 3 is category-aware: `lib/product-details.ts` maps each top-level category to its fields, sections and labels (hair, beauty, perfume, Health & Wellness with "What the label says" and warnings, general). The same file decides the shop product page's sections (About this product with brand/category/type/size, How to use, Ingredients / Contents, What the label says, Important information), shown only when they have content. Admin keeps its own design; the storefront reference is for the shop page only | Nicholas |
| 2026-12-21 | No loyalty points. The programme (1 point per KES 100, 100 welcome points, no redemption) is removed everywhere: admin Loyalty page and nav, customer list and page, POS, receipts, My Account, checkout, FAQs, Terms and Privacy, and the database. The design system's checklist still lists loyalty areas; they are no longer in use | Nicholas |
| 2026-12-21 | No Reset demo. The database holds the real catalogue, so nothing may reload the demo data: the Settings card, `resetDemo` action and the six demo functions are removed. The demo sign-in accounts stay | Nicholas |
| 2026-12-19 | The POS till uses the full screen on laptops and desktops: no centred container, the menu starts as icons, products on the left, and the sale panel fills the height with totals and Pay always in view (only the cart scrolls). Phones keep the stacked layout | Nicholas |
| 2026-12-14 | A product with no photo of its own shows a drawn tile instead of its category's stock photo (replaces that part of the 2026-12-10 row): the kind of product, read from its name (`productType()` in `lib/product-type.ts`, e.g. Lotion, Fragrance, Faux locs), as an icon on a soft theme tint picked from its name, tagged "Photo coming soon". No stock picture stands in for a product anywhere (cards, product page, cart, checkout, orders, admin, POS). `CATEGORY_IMAGES` is only for the home page's category tiles. Real photos still come from Sparkle's bulk upload (audit G12) | Nicholas |
| 2026-12-14 | Demo stock counts (10 per variant) stay visible in the shop during testing, so stock, low-stock alerts and checkout can be tested. The real stock count is loaded before go-live (audit G5) | Nicholas |
| 2026-12-14 | The admin "AI Insights" page is now "Suggestions": it is rule-based, so nothing claims to be AI. Purple and the Sparkles icon are kept for a real AI feature | Nicholas |
| 2026-12-14 | Test orders: payment is simulated, so the checkout smoke test places a real order as the demo customer Grace Achieng, then staff (the demo admin) cancel it as a test (`orders.is_test`). Test orders are left out of order lists and send no cancellation notice; cancelled orders were already out of sales figures | Nicholas |
| 2026-12-14 | Every colour comes from a token in `app/globals.css`; no hex values in components. The checkout, cart and order screens ported from the mockups now use the brand palette (their `#E6007E` pink becomes `brand-600`). Third-party marks (WhatsApp, M-Pesa, Visa, Mastercard) have their own tokens | Nicholas |
| 2026-12-14 | Icons follow `ALL_SYSTEMS.md` §4 (replaces the "no arrow icons" part of the 2026-12-10 decision): `ChevronLeft` for Back, `ChevronRight` for Next and for rows that open a page, long-stem arrows only for real movement. "View all" stays a pill with no icon. Sparkles is kept for AI only | Nicholas |
| 2026-12-14 | `ALL_SYSTEMS.md` is the permanent Universal Design & Interaction Constitution for every current and future feature (storefront, admin, POS, AI, analytics, integrations, mobile). Sparkle's branding, approved functionality and architecture are preserved. Gaps are tracked in `docs/ALL_SYSTEMS_AUDIT.md`, and broad remediation waits for approval | Nicholas |
| 2026-12-10 | A product with no photo of its own shows its category's licensed Unsplash photo (`CATEGORY_IMAGES` in `lib/images.ts`), tagged "Sample photo" on cards and the product page, and listings put products with their own photo first (except price sorts). Each home "View all" opens the shop in the section's order: New Arrivals `?sort=newest`, Popular Now `?sort=bestselling`. No arrow icons on links or buttons that lead somewhere; "View all" is a pill button and breadcrumbs use "/" (gallery and pager chevrons stay as controls) | Nicholas |
| 2026-12-10 | Product cards: 3 per row on every screen and at most 3 rows, so 9 products per page or section (`CARDS_PER_PAGE` in `components/shop/product-card.tsx`): Shop and category pages page by 9; New Arrivals, Popular Now and You May Also Like show up to 9 | Nicholas |
| 2026-12-21 | Desktop product grids are 5 per row, 2 rows (10 per page or section). Phones and tablets keep 3 per row and 9. `cardsPerPage()` (`lib/cards.ts`) picks the count from the browser's user agent, so pages hold whole rows. You May Also Like (a side panel) stays at 9 | Nicholas |
| 2026-12-25 | Phones show product cards 2 per row, 5 rows (10 per page or section), as on the ESPR store Nicholas gave as the reference. Tablets keep 3 per row and 9; desktops 5 per row and 10. The grid changes at 640 px and 1024 px; `cardsPerPage()` gives 9 only to tablets | Nicholas |
| 2026-12-25 | Tablets show 3 per row on their side too, and phones 2 per row on their side too ("strictly mobile phone 2 columns"). Width alone can't tell an iPad on its side from a laptop, so the `product-grid` utility also asks whether the screen is worked by touch: touch and wide is a tablet (3), touch and short is a phone (2), a mouse and 1024 px or more is a desktop (5). The screen reports its row size in the `grid-cols` cookie (`GridColumns`), which `cardsPerPage()` reads before falling back to the user agent | Nicholas |
| 2026-12-25 | Fonts: Universalis ADF Std Bold for headings and large figures, Cantarell for text, system-wide, PDF invoices and reports included (the receipt keeps Inter) | Nicholas |
| 2026-12-25 | The product page says each thing once: no delivery box (the top bar has it), no SKU for customers, "You May Also Like" in the shop's own cards and rows | Nicholas |
| 2026-12-25 | Customers never see a sold-out product or option; staff see them in Admin. Cards show "In stock" and one line about the product (AGENTS §10 rule 14) | Nicholas |
| 2026-12-25 | Products without their own photo show an Unsplash stock photo of their kind, replacing the 2026-12-14 drawn-tile-only decision ("you are allowed to use unsplash"). Real photos replace them as staff add them | Nicholas |
| 2026-12-21 | The storefront follows the approved reference: about 95% of the desktop width (`shop-container`), a soft blush page background, and a one-row header (logo; Home, Shop menu, Brands, Health & Wellness, Track Order, Help; Sign in; Cart). A desktop search bar with a Search button appears on every page but Home and Shop. The home page has a category list beside the search bar and hero, a four-item trust strip (Fast Delivery, Secure Payments, Trusted Store, Easy Returns), and section titles on pink bars. Logo, colours and phone layouts are unchanged | Nicholas |
| 2026-12-09 | Social proof is real only: no invented reviews, ratings or sales numbers. Reviews come only from customers with a delivered or completed order (`submit_review()`), who are asked to review when their order arrives; the product page shows real units sold, rounded, from 10 up | Nicholas (Claude declined made-up reviews) |
| 2026-12-09 | No "Original Product" / "100% Original" claims anywhere in the shop (product page, photo badge, home trust strip, banner text) | Nicholas |
| 2026-12-09 | Each size or colour of a product can have its own photo (`product_variants.image_url`). On the product page, picking that option shows its photo; the cart shows it too. Add Photos sets it when a file is named by that option's SKU or shelf code (the first such photo; a product-code name stays a product photo). Merging a duplicate means one product page with the sizes as options: each size keeps its own SKU, price, stock and photo | Nicholas |
| 2026-11-12 | Product photos come from Sparkle's own photography (bulk upload matched by shelf-label code), not from scraping other websites (copyright and accuracy). Until then each product shows its category's licensed picture | Claude, on Nicholas's request for photos |
| 2026-10-29 | The O2C demo migrations were applied to the live database before their PR merged, to build and test the demo in time. The database held no real data | Nicholas approved |
| 2026-11-04 | `UX_NAVIGATION_DOCTRINE.md` is a binding standard: pages for major work, drawers for context, tabs for related sections, inline for small actions, modals only for short confirmations; Back follows the real path; state is preserved; large lists are paged in the database. Every PR that changes user interaction answers its UX review (PR template) | Nicholas |
| 2026-11-04 | Doctrine rules 22–38 added: large lists are searchable comboboxes (one shared component), filter values come from the database and depend on each other, active filters show as chips, product search and POS cards are variant-first (variant, SKU, price, compact stock), large-dataset search runs in the database | Nicholas |
| 2026-11-03 | While on the Supabase free tier, a daily Vercel Cron job calls a read-only health check (`/api/health` → `ping()`) so the project isn't paused. It never writes data. Upgrade the plan when Sparkle is production-critical | Nicholas |

## Known issues

- **The two price lists are not in a migration.** `pricing_tiers` (`retail`, `wholesale`) was filled before the first migration was written, so a database built only from `supabase/migrations/` has none; `scripts/concurrency/build-db.sh` adds them. A future migration should insert them if missing (found 2026-12-28).
- **Some database functions are stored with Windows line endings** on the live database (e.g. `pos_suspend_sale`). A migration that edits a function by text must strip them first, as `20261228190000` does.
- **Concurrency limits known today** are rows J2 and J3 in `docs/COMPLETENESS.md`.


- **Error alerts (2026-12-26):** `instrumentation.ts` (`onRequestError`) and the daily health check call `reportError()` (`lib/alerts.ts`), which records the failure in `error_log` and emails it through Resend when the server variables `RESEND_API_KEY` and `ALERT_EMAIL` are set in Vercel (optional `ALERT_FROM`; without a verified domain Resend delivers only to the account owner's own address, which is enough for alerts). Until Nicholas sets them, failures are recorded and shown at `/devCH` but not emailed. Not covered: crashes in the browser only, and the whole site being down (nothing runs to send the email). Resend is called over HTTPS; no package was added.

- **What remains from order to cash** is tracked item by item in `docs/COMPLETENESS.md` (shown at `/devCH`, staff only, since 2026-12-26). The points below give the detail.

- **Admin view switches can hang without `NavNudge` (framework fault, found 2026-12-26).** The React bundled with Next.js 15.5.31 (19.2.0-canary-0bdb9206) can miss the signal that a page's data has arrived when the page stays the same and only its `?params` change (tabs, filters, search, page numbers), if the data arrives in several pieces mid-render; the old view then stays on screen until some other update. It became frequent once every product had a photo (bigger pages). `components/admin/nav-nudge.tsx` (in the admin shell) re-renders nothing every 250 ms for 10 s after a click or key, which makes React look again. The shop is not affected (its pages change inside a loading boundary). Remove `NavNudge` after upgrading Next.js to a version without the fault, and check with the smoke test "admin suggestions…".
- **Previous prices are placeholders (2026-12-25):** every retail `compare_at_amount` was generated, not taken from a real earlier price, at Nicholas's request until the real price list is loaded at the custom-domain launch. Replace or clear them then (advertising a discount from a price that was never charged is a consumer-protection risk once the shop trades). Until then the Offers page lists every product. The percentage shown comes from `discountPercent()` (`lib/format.ts`).
- **Constitution gaps:** the compliance audit against `ALL_SYSTEMS.md` (2026-12-14) lists the open gaps and conflicts in `docs/ALL_SYSTEMS_AUDIT.md`. Remediation waits for Nicholas's approval.
- **Saving when the server can't be reached:** every browser call to a server action goes through `safeAction()` (`lib/safe-action.ts`; now a shared rule, `AGENTS.md` §10), so a request that never completes (connection dropped, or a page from before a deploy) shows "Couldn't reach the server…" instead of a blank "Application error" page. Forms submit with `keepValues()` instead of `<form action>`, because React's form actions clear typed fields after every submit, even a failed one. Still open:
  - turning on Vercel Skew Protection, if the plan allows it, would also stop the after-deploy case.
- **The catalogue is Sparkle's real product list, with DEMO STOCK** (imported 2026-11-11 from the UltimatePOS export, `scripts/migration/`):
  - 1,686 products and 3,595 variants;
  - every variant has **10 units of demo stock at Main Store**: not real quantities, so replace them with a stock count before go-live;
  - the 74 demo products are hidden, not deleted, because old orders refer to them;
  - **every Excel product is shown** (Nicholas, 2026-11-12): all 1,686 products are in the shop and the till. 40 have a hand-chosen category (`MANUAL_CATEGORIES`) to confirm. 6 likely prescription-only or injectable items (Diproson ×2, Epiderm, Lemonvate, Movate, Glutathione injection) are shown at Nicholas's request; their compliance warnings stay in the review workbook;
  - most products have no photo of their own: since 2026-12-25 (Nicholas) each of those 1,623 shows an Unsplash stock photo of its kind (416 photos, repeated; `isStockPhoto()` in `lib/images.ts` tells them apart by their `images.unsplash.com` address). They are **not** photos of the products; replace them before go-live where possible. Staff add a product's photos in Add Product or Edit Product, or many at once at Admin → Products → More → Bulk add photos, by naming each file with the shelf-label code (barcode), SKU or product code; adding a product's own photo removes its stock photo. A product with no photo at all still shows the drawn "Photo coming soon" tile. Photos are **not** scraped from other websites: that would copy others' copyrighted images and often show the wrong item;
  - descriptions: since 2026-12-25 every visible product has `description` and `details.short_description`; for 1,623 of them these are general copy written per kind of product, not label facts (Health & Wellness and skin-lightening or medicated products point to the pack). Later the same day every product got general `how_to_use` and `details.important_info` text for its kind, most got three general `benefits`, and `ingredients` names only what the product name states. None of it is label-verified: Health & Wellness products have no benefits and no `label_claims`, only pack-pointing directions and standard precautions. Staff replace it with the label wording in Admin. There are no wholesale prices;
  - the old POS SKU is each variant's barcode;
  - new categories: Nails, Makeup, Personal Care, Health & Wellness.
  - The review workbook still lists the open checks: uncertain groupings, brands, compliance wording.
- **Product migration: decisions still open** (the import is done; see the previous point). The review workbook (2026-11-11) covers 3,603 old-POS rows, proposed as 1,686 products (507 with variants). Before any import, Sparkle needs to decide:
  - whether today's shelf prices include VAT (prices are unchanged until then);
  - how per-ml refill perfumes are sold;
  - wholesale prices;
  - four new categories (Nails, Makeup, Personal care, Health & wellness);
  - compliance: designer-named refills, skin-lightening products, supplements, and 5 likely prescription steroid creams.

  Staff also need to review the 153 Blocker rows (duplicate old SKUs, below-cost prices, duplicates, no category, non-products) and the uncertain groupings. Stock comes from a count at go-live, and images are a later step.
- **`brands.featured_rank` is unused** since the Shop page's brand row was removed (2026-12-02). Drop it in a migration, or use it again if a featured-brands spot comes back.
- **Policy pages need Sparkle to confirm some terms.** An amber "to be confirmed by Sparkle" tag (`ToConfirm` in `components/shop/policy-page.tsx`) marks each unconfirmed clause on `/delivery`, `/shipping-policy`, `/returns`, `/terms`, `/privacy` and `/faqs`:
  - delivery times and failed deliveries;
  - the return window, non-returnable items, and refund timing;
  - the liability limit;
  - marketing consent and data retention.
  Confirm or change each clause, remove its tag, and update `POLICIES_UPDATED`. Fees, the address and opening hours come from `store_settings`.
- **TikTok and YouTube links aren't set.** Their footer icons appear once an admin adds the links in Settings.
- **Not yet compliant with `UX_NAVIGATION_DOCTRINE.md`** (audit of 2026-11-04; fix these as each area is next touched, or in dedicated PRs):
  - **Paging on large lists (§8):** Admin Orders and Invoices page in the database (since 2026-12-16), as do POS Recent Sales, Suspended Sales and Admin Products. Customers shows one page at a time but still adds up every customer's orders to sort by spend. Inventory shows one page at a time but still reads every stock row to count and filter them. Wholesale accounts aren't paged (few accounts).
  - **Preview drawers (§2, §7, §11), done 2026-12-22 on Nicholas's go-ahead:** on desktops, Orders, Customers, Invoices, Recent Sales and Suspended Sales open a record in a drawer beside the list (`components/admin/preview.tsx`; the open record is `?order=`, `?customer=`, `?invoice=`, `?sale=` or `?suspension=`). Back, Escape or the X closes it and the list keeps its state. Each drawer ends with a link to the full page, which stays for the full work. Phones and tablets open the full page. Products has no drawer: its row opens the edit form.
  - **Large dialogs that show records (§2):** the POS receipt after a sale (ReceiptDialog in `app/admin/pos/terminal.tsx`) and the checkout "Thank you" confirmation (`components/shop/order-confirmed-modal.tsx`).
  - **Hardcoded Back links (§4):** admin pages other than the POS pages, order, receipt, invoice and customer details. The storefront's order and Track Order pages use `ShopBackLink` (`components/shop/shop-back-link.tsx`, since 2026-12-16): back along the real path, or to the page's parent when opened from a link.
  - **Filters and search on admin lists (§3, §10):** most keep `?q=` and filters in the URL already, but they haven't all been checked against the doctrine.
  - **Searchable combobox not used everywhere yet (§22, §23, §35):** the shared `components/combobox.tsx` is used by the POS filters and the product form's category. Short fixed lists are fine as plain `<select>`s (tax type, discount type, staff role, page size, Recent Sales method and channel). The POS customer picker keeps its own list (it shows wholesale badges and the Walk-in row) and supports arrow keys, Enter and Escape since 2026-12-16.
  - **1,000-row limit:** Supabase returns at most 1,000 rows per request. Any list that can be longer must use `fetchAll()` (`lib/supabase/fetch-all.ts`) with a stable order, or `chunks()` for long id lists. This now applies to the shop catalogue, search, stock, the till's VAT rates and price sheet, admin stock and the product form.
  - **Searching in the browser (§36):** the POS loads the whole catalogue into the till on purpose, so it can sell offline. The admin and shop header search (`components/search-suggest.tsx`) loads products, categories and customers once per tab. That's fine at today's size, but it needs to move to database search, debounced and with stale requests cancelled, before the catalogue or customer list grows into the thousands.
  - **Checkout town (§22):** the county is a searchable list of Kenya's 47 counties (typing a big town such as Eldoret or Thika finds its county); the town itself is still typed, since there are too many to list.

- **M-Pesa (Daraja) set-up:**
  - Nicholas adds the Vercel variables (`docs/mpesa.md`) and runs the KES 1 test, then switches checkout live in Admin → Payments.
  - 1242786 is set up as Buy Goods (`MPESA_TRANSACTION_TYPE=CustomerBuyGoodsOnline`, till 1713359 in `MPESA_PARTY_B`), as Nicholas confirmed.
  - The first KES 1 tests (2026-12-21, SPK-1164 and SPK-1165) were accepted by Daraja, but Safaricom answered `4999 Wrong credentials` within a second, so no prompt reached the phone and no money moved. The Consumer Key and Secret work. The shortcode, Passkey and till pairing needs checking on the Daraja portal or the M-Pesa business portal, or with Safaricom API support (request ID `ws_CO_21122026154252639727939626`).
  - **The KES 1 test passed on 2026-12-28** (Nicholas, test order SPK-1278, a real M-Pesa code, settled by Safaricom's confirmation), after the 2026-12-21 failures. Checkout is still in demo (`store_settings.mpesa_live` false) until Nicholas switches it.
  - C2B URLs are registered from Admin → Payments; Safaricom usually accepts them once in production, so register after the domain is settled (or ask Safaricom to update them).
  - The till's M-Pesa prompt is still simulated: in live mode the cashier types the customer's M-Pesa code (a real STK Push at the till is a later step).
  - An STK payment whose callback is lost and whose customer closed the page is settled within about two minutes by the database's `mpesa-sweep` job (since 2026-12-27; `docs/mpesa.md`). **At the domain change, update `site_url()` in a migration**, or the sweep calls the old address.
- **KRA eTIMS isn't connected yet.** Tax invoices and credit notes are issued and kept in order with `etims_status = 'pending'`; nothing is sent to KRA. Connecting needs Sparkle's eTIMS (OSCU) registration from KRA: the shop's KRA PIN, branch ID, device serial and communication key (server-only secret). Then a server job sends pending invoices (never `is_test` ones: test orders' documents) and stores KRA's reply (`etims_receipt_number`, `etims_signature`, `etims_internal_data`, `etims_sent_at`). Admin → Invoices shows how many are waiting.
- **Orders from before VAT** (including the demo seed) have no VAT lines and no tax invoice. Reports and dashboard revenue use order totals, which now include VAT for new orders.
- **Offline POS limits:**
  - the till must already be open when the connection drops (there's no offline page caching);
  - queued and parked sales live only in that browser;
  - M-Pesa and card need a connection;
  - if prices changed while offline, the synced sale is recorded at server prices and flagged for a manager.
- **Negotiated prices are set by product code** on the customer page ("Special prices"). There's no bulk import.

- **Product photos:** the photos products have are Sparkle's own or ones staff added. A product without one shows the drawn "Photo coming soon" tile, never a stock photo (decision 2026-12-14). Unsplash photos are used only for the home page's category tiles.
- **Kids Collection gaps:** Marvel Junior has no photo (it shows the drawn tile), because no Sparkle post shows it. Sasha and Barbie use crops of the Angels brand poster that Sparkle posted, not pack shots. Kids products have a single variant (no colour options). No photo of the Angels Marvel Junior pack could be found online either.
- **Product photos:** staff upload them in Add/Edit Product (up to 10), paste a copied picture, or paste one or more links. A photo link is added as soon as it loads; a page link (a shop's product page, a Google ad or Google Images link) is looked up on the server for the page's main photo (`findPagePhoto`, `lib/page-photo.ts`: https only, public addresses only at every redirect, 8 s, 2 MB, staff only). Some shops block automated visitors; then the box says so and suggests saving and uploading the photo. A pasted link stays a link to the other website, so if that site removes or blocks the photo it disappears from the shop; uploading is safer. They're resized in the browser to 1600px JPEG and stored in the `product-images` bucket. Photos removed from a product are deleted from storage when it's saved. Photos uploaded and then abandoned without saving stay in the bucket. Ingredients are filled only where known (15 products): the key ingredients from the description or the product's known formula, or a perfume's notes. They are not full ingredient lists.
- **No email password reset:** the project has no email (SMTP) service, so "forgot password" emails can't be sent. Staff use **Online access** on the customer page to set a temporary password, and the customer changes it in My Account → Change password. Adding SMTP in Supabase would allow a self-service reset.
- **Admin colours:** the dashboard mockup uses purple for the Customers card and the "New Customer" action. These use teal instead, because purple is reserved for AI (`app/globals.css`).
- **Products without reviews** (e.g. newly added by staff) show "New arrival" on product cards instead of empty stars, and "No reviews yet" on their page. Ratings are never invented for real products.
- **Seeded ratings:** `products.rating` and `review_count` for the demo catalogue are demo numbers from the original demo seed, not real reviews. Written reviews start empty, and real ones are added on top of these counts.
- **Wholesale prices are readable by everyone, on purpose:** `product_prices` includes the wholesale tier, which is the 10+ unit price the product page already shows every visitor ("Buy 10+ and pay …"). There are only two tiers, so nothing private is exposed. Negotiated prices (`customer_prices`) are readable only by that customer and staff. Revisit if a hidden tier is ever added (checked 2026-12-16).
- **Work users are created directly in Supabase Auth by a database function:** this keeps the service-role key out of the app. There's no email invite or self-service password reset yet. Admins set a temporary password and share it privately.
- **Unconfirmed contact channels:** no shop email has been confirmed (`store_settings.email` is empty). An admin can add one in Settings. The Facebook and Instagram links are set.
- **Advisor warnings are expected:** Supabase advisors flag the `SECURITY DEFINER` functions callable by signed-in users (and `get_variant_stock` by `anon`). This is intentional; each one checks the caller.
- **Single location:** inventory assumes one location (`main_location_id()`).
