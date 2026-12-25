# ALL_SYSTEMS compliance audit

This audit checks Sparkle against [`ALL_SYSTEMS.md`](../ALL_SYSTEMS.md), the Universal Design & Interaction Constitution, version 1.0.

- **Audit date:** 2026-12-14.
- **Code checked:** `main` at `cbff6dd`.
- **Audited by:** Claude, reading the code. The audit made no changes to the code.

Sparkle is an existing system. So under constitution §1 this file lists the gaps and conflicts with evidence, and proposes fixes. Broad remediation waits for Nicholas's approval. When a PR closes a gap, it updates that gap's **Status** here. Rule 4 in `AGENTS.md` §10 requires this.

**Severity**

| Level | Meaning |
| --- | --- |
| High | It can mislead a customer, break a rule the constitution calls mandatory, or block go-live. |
| Medium | A clear standard is missed in many places. |
| Low | Polish, or a process gap. |

## Already compliant (evidence)

| Area | Evidence |
| --- | --- |
| Brand tokens centralised (§3) | `app/globals.css` `@theme`: the brand pink scale, ink, line and surface, plus semantic success (mint), warning (amber), error (rose) and info pairs, and a separate AI palette (`--color-ai-*`). |
| Zoom not disabled (§7) | `app/layout.tsx` `viewport` only sets `themeColor`. |
| Visible focus (§7) | A global `:focus-visible` outline in `app/globals.css`. |
| Reduced motion (§6, §7) | A `prefers-reduced-motion` block in `app/globals.css` turns off the WhatsApp twinkle, the glow and the announcement animation. |
| Tabular numbers (§3) | `tabular-nums` is used in 48 places (prices, totals, reports). |
| Lucide icons, no emoji controls (§4) | Every UI icon is from `lucide-react`. Only `✓` text marks remain, and they always sit next to status words ("✓ In Stock"). |
| Back keeps context (§5) | `UX_NAVIGATION_DOCTRINE.md`: shop state lives in the URL; `ShopBackLink` returns to the real previous page; long forms keep drafts (`AGENTS.md` §10 rule 3). |
| Multi-step workflows (§5) | 5-step checkout wizard (`app/(shop)/checkout/wizard.tsx`); stepped Add/Edit Product (`app/admin/products/product-form.tsx`). |
| Instant updates (§8) | `lib/live.ts` live subscriptions. Payments are confirmed by the provider, never optimistically: the M-Pesa modal waits until Safaricom's confirmed result marks the order paid (`docs/mpesa.md`). |
| Security (§12) | RLS on every table, `guard_profile_privileges`, service-role key server-only and used only for M-Pesa callbacks (`AGENTS.md` §6, §10 rule 9); Daraja keys server-only (source test). |
| No fabricated social proof (§11, §17) | Decision 2026-12-09: reviews, ratings and sold counts are real only (`product_sold_counts`). The 74 demo products stay hidden. |
| AI labelled honestly (§11) | There are no AI features. The rule-based admin "Suggestions" page says "no AI" and "Nothing changes until you choose an action". The AI palette and Sparkles icon are kept for a real AI feature (2026-12-14, G11). |

## Gaps and conflicts

### G1. Icon semantics conflict with the "no arrows" change (§4). High. Needs Nicholas's decision.

- **Evidence:** PR #112 (2026-12-10) removed arrow and chevron icons from shopper-facing links and buttons. This followed Nicholas's "Avoid the use of Arrow to show where". The removals:
  - Back links (`components/shop/shop-back-link.tsx`, cart, order, track);
  - checkout Next buttons (`app/(shop)/checkout/wizard.tsx`);
  - footer and Policies list rows;
  - product breadcrumbs (now "/").

  The constitution maps Back/Previous to `ChevronLeft`, Next to `ChevronRight` and "Open record" to `ChevronRight`. It also says "Use chevrons for sequential navigation, not long-stem arrows."
- **Proposed fix:** both rules can be kept. Use short chevrons where the constitution maps them:
  - `ChevronLeft` on Back links;
  - `ChevronRight` on checkout Next and on list rows that open a page.

  Keep "View all" as the pill button with no icon. Never use long-stem `ArrowLeft`/`ArrowRight` for navigation.
- **Affected:** the shop back link, cart, checkout, order and track pages, footer, Policies.
- **Risk:** low (icon-only changes).
- **Status:** closed 2026-12-14. Nicholas approved the chevrons; see the "Fixed" section below.

### G2. Admin uses long-stem arrows for navigation (§4). Medium.

- **Evidence:**
  - `ArrowRight` on the dashboard links "Reports" and "All orders" (`app/admin/page.tsx` lines 34, 121, 129).
  - `ArrowLeft`/`ArrowRight` on Add/Edit Product Back/Next and "View in shop" (`app/admin/products/product-form.tsx` lines 391, 583–589).
  - `components/admin/back-link.tsx`.
  - Text arrows: "View in shop →" (`app/admin/categories/page.tsx`), "Open …'s profile →" (`app/admin/insights/page.tsx`), "← Order …" (receipt and invoice pages), "← Back to the shop" (`app/login/page.tsx`).
- **Proposed fix:** switch to `ChevronLeft`/`ChevronRight` (or no icon), following G1's decision. Keep `ArrowLeft`/`ArrowRight` on the photo-manager "Move photo earlier/later" buttons: that is real movement, which §4 allows.
- **Status:** closed 2026-12-14. Admin now uses chevrons; the photo-manager move arrows stay.

### G3. Sparkles icon used for non-AI purposes (§4, §11). Medium. Needs a decision.

- **Evidence:** §11 makes Sparkles the customer-facing AI icon. Sparkle also uses it as:
  - a generic fallback icon (`components/shop/product-image.tsx` line 58; `app/(shop)/shop/page.tsx` line 88);
  - a product-page benefit marker (`app/(shop)/product/[slug]/page.tsx` line 123);
  - an announcement-bar icon option (`components/shop/announcement-bar.tsx`).

  Because the brand name is "Sparkle", this is a brand-versus-standard conflict.
- **Proposed fix:** keep Sparkles for AI only, and use `LayoutGrid`/`Star`/`BadgeCheck` for the non-AI uses. The alternative is that Nicholas approves the brand exception, and it's recorded here.
- **Status:** closed 2026-12-14 (Nicholas approved "Sparkles for AI only"). Changes:
  - the fallback icons are `LayoutGrid`;
  - the product benefit marker is `Check`;
  - the announcement icon stored as `sparkles` now shows a Star and is labelled "Star (highlight)". The `announcements.icon` check constraint still accepts the key, so no migration was needed.

  The WhatsApp button's twinkling sparkle shapes are a brand decoration made in CSS, not the Lucide icon, so they stay.

### G4. Touch targets below 44×44 px on phones (§6). Medium.

- **Evidence:**
  - card wishlist heart `size-7` (28 px) and add-to-cart `size-8` (32 px) under `sm` (`components/shop/card-actions.tsx` lines 34, 66), made smaller for the 3-across grid in PR #111;
  - photo-manager move buttons `size-6` (24 px).
- **Proposed fix:** extend each hit area to 44 px with padding or a pseudo-element, keeping the visible icon size, so the 9-card grid layout is unchanged.
- **Status:** closed 2026-12-14. An invisible `before:` hit area brings the card heart, the add-to-cart button and the photo-manager move buttons to 44 px. The visible sizes are unchanged.

### G5. Demo stock shown as live availability (§10, §13 Commerce, §17). High: blocks go-live.

- **Evidence:** `docs/PROJECT_STATE.md` Known issues says every variant has 10 units of demo stock. The shop shows "In Stock · N available" (`components/ui.tsx` line 63) from those numbers.
- **Proposed fix:** do a real stock count before go-live. Until then, Nicholas could decide to hide unit counts in the storefront.
- **Status:** accepted by Nicholas for the testing phase (2026-12-14): "For now we must test with that." The demo counts stay visible so stock reservation, low-stock alerts and the checkout can be tested with them. Loading the real counts is quick, and must happen before go-live. Nothing is hidden in the meantime.

### G6. Hard-coded colours bypass the tokens (§3, §15). Medium.

- **Evidence:** 14 `.tsx` files use raw hex classes instead of tokens. The most common are `[#111827]` (49 uses), `[#374151]`, `[#4B5563]`, `[#6B7280]`, `[#FDF2F8]` and `[#E6007E]`, mainly on the cart, checkout and order pages ported from mockups. The cart page also has its own `PINK` constant.
- **Proposed fix:** map them onto the existing tokens (`ink`, `ink-muted`, `brand-*`, `mint-*`) one page per PR. Check visuals before and after.
- **Status:** closed 2026-12-14. Every hard-coded colour in `.tsx` (about 650 uses in 16 files) now comes from a token in `app/globals.css`.
  - The mockup greys map to `ink`, `ink-muted`, `line` and `surface`.
  - The mockup pinks map to `brand-*`. Its pink `#E6007E` becomes the brand's `brand-600`, a small, deliberate shift to the one brand palette.
  - Greens, ambers and reds map to `mint-*`, `amber-*` and `rose-*`.
  - New tokens:
    - `navy` (the shop footer);
    - `mint-solid` (completed steps and ticks);
    - official marks for third parties only: `whatsapp`, `mpesa`, `mpesa-red`, `visa`, `mastercard-red` and `mastercard-yellow`.
  - The one literal left is the browser `themeColor` in `app/layout.tsx`, which must be a literal. It equals `brand-600`.

### G7. Supporting text below 12 px (§3, §7). Low.

- **Evidence:** the "Sample photo" tag is 9 px on phones (`components/shop/product-image.tsx`). Some card brand lines are 10–11 px (`components/shop/product-card.tsx`).
- **Proposed fix:** set a 11–12 px floor and test the 3-across grid at 320 px.
- **Status:** closed 2026-12-14. The "Sample photo" tag and the mini-card brand line are now 11 px on phones and 12 px from `sm`. The 10 px cart-count badge in the header stays: it's a numeric badge, not supporting text.

### G8. Breadcrumbs on small screens (§5). Low.

- **Evidence:** the product page shows the full Home / Shop / parent / category / product trail at every width (`app/(shop)/product/[slug]/page.tsx` line 79).
- **Proposed fix:** on phones, show only the parent category link (or hide the trail), and keep the full trail from `sm` up.
- **Status:** closed 2026-12-14. Phones show one "‹ Category" link; the full trail shows from `sm` up.

### G9. No automated regression tests or CI checks (§16, §17). Medium.

- **Evidence:**
  - `package.json` has only `typecheck` and `lint`;
  - there are no test files and no `.github/workflows`;
  - the only PR check is the Vercel preview;
  - live checks are ad-hoc Playwright scripts run by agents, not kept in the repo.
- **Proposed fix:**
  - a GitHub Actions workflow running `typecheck` and `lint`;
  - a small Playwright smoke suite in the repo: home, shop pagination and Back, product size switch, cart, checkout steps, admin sign-in, at 320, 390, 768 and 1280 px;
  - run it against the production URL after each deploy.
- **Status:** closed 2026-12-14.
  - `tests/source.spec.ts` checks rules on the code: tokens only, chevrons, Sparkles for AI.
  - `tests/site.spec.ts` has 11 read-only smoke tests of the live site, including 320, 390, 768 and 1280 px.
  - `.github/workflows/checks.yml` runs typecheck, lint and the source rules on every PR, and the smoke tests after every production deploy.
  - Added 2026-12-14: `tests/checkout.spec.ts` covers the full checkout with simulated M-Pesa payment. The order it places is cancelled as a test order (`orders.is_test`). Since 2026-12-21, once real M-Pesa is live it pays at the shop instead, so a smoke test never takes real money.
  - Not yet covered: staff screens beyond sign-in and the admin cancel, and keyboard and screen-reader checks.

### G10. Responsive test widths (§7). Low (process).

- **Evidence:** recent PRs report checks at 390 and 1280 px only. §7 names 320, 360, 390, 768, 1024 and 1440 as representative widths.
- **Proposed fix:** the PR template's ALL_SYSTEMS review now asks which widths were tested. G9's smoke suite would cover them automatically.
- **2026-12-14 finding:** the first 320 px check found the Shop page's quick-category row 52 px too wide (five 68 px tiles), so the page scrolled sideways. Fixed: the tiles are 54 px under 375 px, 62 px under 390 px, and 68 px from 390 px.
- **Status:** closed 2026-12-14. The smoke tests check 320, 390, 768 and 1280 px after every production deploy. 360 and 1440 px are still checked by hand when a change needs them.

### G11. "AI" label on rule-based insights (§11). Low.

- **Evidence:** `lib/insights.ts` is rule-based (no model), but the admin page is titled "AI Insights".
- **Proposed fix:** say plainly that the suggestions come from rules ("Smart suggestions" or a short note), or keep the label if Nicholas sees rules as AI for staff. Either way, record the decision.
- **Status:** closed 2026-12-14 (Nicholas: "Rename AI Insights so it doesn't claim to be AI").
  - The page and menu item are now "Suggestions", with a Lightbulb icon. The page says the suggestions come "from simple rules (no AI)".
  - `AiCard` is now `SuggestionCard`, in the info (blue) palette, headed "Suggestion · …". (2026-12-22: the page was redesigned in Sparkle's pink and white, grouped in sections; its "How it works" note still says "simple rules (no AI)".)
  - The purple AI tokens (`--color-ai-*`) and the Sparkles icon are unused, kept for a real AI feature.
  - The demo admin login line says "suggestions", not "AI".
  - `tests/source.spec.ts` fails if anything is called "AI Insights"/"AI Suggestion", uses the AI palette, or uses Sparkles.
  - The `/admin/insights` URL is unchanged, so existing links and bookmarks still work.

### G12. Category stock photos for products without photos (§6 cards, §14). Low (mitigated).

- **Evidence:** 1,623 active products have no photo of their own. Until 2026-12-14 they all showed their category's Unsplash photo, tagged "Sample photo" (PR #112), so one picture repeated across a category (about 500 skincare products showed the same serum).
- **Fix so far (2026-12-14, Nicholas: "do what can be done without the unsplash"):** no stock photo stands in for a product any more. Each photo-less product gets a drawn tile: its kind, read from its name (`lib/product-type.ts`: 36 kinds such as Lotion, Cream, Fragrance, Faux locs, Twists, Hair treatment, Nails), as an icon on one of five theme tints picked from its name, tagged "Photo coming soon". The product page, cart, checkout, orders, admin and POS use the same tile. `tests/source.spec.ts` checks the guesses and that `CATEGORY_IMAGES` is used only on the home page's category tiles; `tests/site.spec.ts` checks a card shows the tile and no image.
- **Still open:** Sparkle's own photos through bulk upload (decision 2026-11-12).
- **Changed (2026-12-25, Nicholas: "you are allowed to use unsplash"):** every product without its own photo now shows an Unsplash stock photo of its kind (416 photos across 1,623 products, so they repeat, most of all in Braids). The drawn tile remains for a product with no photo at all. Deviation from §6 that is accepted for now: the photo is not the product.
- **Status:** open by decision; the real photos are ongoing.

## Fixed

- **2026-12-14, G1 and G2 (chevrons), approved by Nicholas:**
  - `ChevronLeft` on every Back link: shop back link, cart (Continue Shopping, Back to Shopping), order, track, receipt, invoice, login, admin back link, Add/Edit Product Back;
  - `ChevronRight` on forward steps: Proceed to Checkout, checkout "Next: …", Add/Edit Product Next, admin dashboard links, the insights profile link;
  - `ChevronRight` on list rows that open a page: footer Quick Links, Policies;
  - "View all" stays a pill button with no icon, and the breadcrumb separator stays "/";
  - no long-stem arrows are used for navigation anywhere.

## Not applicable yet

- **Dark theme (§3):** not required by the brand. Light only.
- **Domain modules for finance ledgers, healthcare, booking and field operations (§13):** Sparkle has none. Commerce, inventory, documents and contact data apply and are covered above.
- **Future capabilities (§1):** this audit doesn't authorise building new features or buying services.
