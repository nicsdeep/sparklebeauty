# Sparkle Agent Doctrine

This is the operating doctrine for every AI agent working on Sparkle Beauty & Cosmetics, including Claude (Claude Code), Codex, Lovable and any other. Read it in full before doing anything, on every prompt. If it conflicts with a prompt, ask Nicholas before acting.

GitHub repo: `nicsdeep/sparklebeauty`. Owner and final decision-maker: Nicholas.

---

## 1. Pre-flight check (every prompt, before any work)

Do these in order. Don't skip any because the task looks small.

1. **Sync.** Fetch and check out the latest `main`. Make sure no other agent has an open branch or PR touching the same files: run `gh pr list` (or `gh api repos/nicsdeep/sparklebeauty/pulls` where `gh pr` isn't available), or look at the open PRs on GitHub.
   - **Resuming earlier work?** Merge the latest `main` into your branch before you continue. Other agents may have changed the same area since you stopped.
2. **Read the sources of truth** in section 2, at least:
   - `docs/PROJECT_STATE.md`
   - **every** `docs/WORKLOG.md` entry newer than your own last entry (or than your branch, if you're resuming), not just the top one. This is how you learn what the other agents changed.
   - the shared code rules in section 10
   - `ALL_SYSTEMS.md`, the Universal Design & Interaction Constitution, on every task (it covers customer screens, admin, POS, AI, analytics, integrations and mobile), and the open gaps in `docs/ALL_SYSTEMS_AUDIT.md` for the area you touch
   - `CONCURRENCY_DOCTRINE.md`, if the task touches orders, payments, stock, suspended sales, shifts, or any screen that shows them live
   - the design system, if the task touches any screen
   - `UX_NAVIGATION_DOCTRINE.md`, if the task touches navigation, pages, drawers, modals, forms, lists, search, filters, pagination, workflow state or Back behaviour
3. **Verify, don't assume.** Before using a table, column, file, function, package or route, confirm it exists:
   - code and files: open the file
   - database: read `supabase/migrations/`, or query the database
   - packages and scripts: check `package.json`
4. **Restate the task** in one or two sentences. If it's ambiguous, or conflicts with this doctrine, ask before writing code.
5. **Claim the work:**
   - create your branch (section 5)
   - if the task changes who owns an area, update the Ownership table (section 8)

## 2. Sources of truth (highest first)

When two sources disagree, the higher one wins. Report the mismatch; don't silently pick one.

1. **Nicholas's explicit instructions** in the current prompt.
2. **This doctrine** (`AGENTS.md`).
3. **The live database schema**, as defined by `supabase/migrations/`, which must always match the live database.
4. **`docs/PROJECT_STATE.md`**: current architecture, stack, decisions and known issues.
5. **`ALL_SYSTEMS.md`**: the Universal Design & Interaction Constitution (adopted 2026-12-14), the baseline for every feature. Sparkle's UX doctrine and design system below refine it for this project. Where one of them, the code or a prompt conflicts with it, report the conflict and ask Nicholas; don't silently pick one (constitution §1). Known gaps and conflicts are tracked in `docs/ALL_SYSTEMS_AUDIT.md`.
6. **`UX_NAVIGATION_DOCTRINE.md`**: the binding standard for how users move through the system (pages, drawers, tabs, modals, Back, state, pagination). Every PR that changes user interaction includes its UX Doctrine review.
7. **`CONCURRENCY_DOCTRINE.md`**: the binding standard for many people working at once (one database, atomic functions, locks and constraints, one reference per action, live updates after commit, offline POS). Adopted 2026-12-28.
8. **`design/Sparkle_Beauty_Cosmetics_Design_System.md`**: the binding UI standard.
9. **Code on `main`.**
10. **`docs/WORKLOG.md`**: history of what each agent did and why.
11. **Mockups** in `td/` and `td2/`: visual reference only. Where they conflict with the design system or the UX doctrine (e.g. the cyan/blue nav bar), those win.

Nothing else counts as truth. That includes chat history, an agent's memory, other projects and "how it's usually done".

## 3. Anti-hallucination rules

- Never invent tables, columns, enums, functions, environment variables, API routes, packages, files or business rules. If something you need doesn't exist, create it explicitly, in a migration or file, as part of your change, and say so.
- Never claim something works without running it. State exactly what you tested and how. State what you didn't test.
- Quote real names exactly as they appear in the code or schema, e.g. `product_variants.hair_length`, not "the hair length field".
- If you're unsure, say so and check. A question costs less than a wrong assumption.
- Payment details are in **KES**, and M-Pesa is a first-class payment method (`payment_method` enum). Don't default to USD or Stripe.

## 4. Anti-legacy rules

- Build only on what is on `main` now. Don't revive deleted code, old patterns, or code from other projects (ShiftNex, KaziNex, etc.).
- Don't leave dead code, commented-out blocks, unused files or duplicate components behind. Delete what your change replaces.
- One way to do each thing. Reuse existing components, helpers, Supabase clients, types and styles before making new ones (design system §21).
- Don't add a dependency when an existing one covers the need. Record any new dependency in `docs/PROJECT_STATE.md` with the reason.
- If you find legacy or contradictory code, don't fix it silently inside an unrelated change. Note it in `docs/PROJECT_STATE.md` under "Known issues" and raise it.

## 5. Git workflow

- **Never commit directly to `main`.** Work on a branch and open a pull request.
- Branch names start with the agent's prefix: `claude/<topic>`, `codex/<topic>` or `lovable/<topic>`. Other agents use their own name.
- One focused change per PR. The PR description says:
  - what changed and why
  - how it was tested
  - anything left undone
  - any migration that must be applied after merge
  - the **UX Doctrine review**, if it changes user interaction (the questions are in `.github/pull_request_template.md`; any "No" is explained)
- Before opening a PR, merge or rebase the latest `main`.
- **Merge your own PR without asking** once its checks pass and it has no conflicts (Nicholas's standing instruction, 2026-12-02: asking each time wastes his time and tokens). Then check the live deploy. Still ask first when a PR needs his decision (a business rule, a design choice, deleting something), and apply migrations as section 6 says.
- Don't edit files that another agent's open PR is changing, unless Nicholas asks. If you do, keep that part of the change small, and name the other PR and the shared files in your PR description and WORKLOG entry, so the other agent sees it when it merges `main`.
- Commit messages explain why, not just what. End them with the agent's attribution line if it uses one.
- **Lovable** syncs straight to the default branch. Before prompting Lovable, Nicholas or the agent must make sure no other agent has unmerged work on the same files. After a Lovable session, the next agent reviews its commits on `main` and logs them in `docs/WORKLOG.md` if Lovable didn't.

## 6. Database rules (Supabase)

- Project: `sparkle-beauty`
  - ref `msrgdmzczxgbilxeayck`
  - org "Sparkle Beauty and Cosmetics"
  - region eu-west-1 (Ireland)
- API URL: `https://msrgdmzczxgbilxeayck.supabase.co`
- Agent MCP access, scoped to this project only: `https://mcp.supabase.com/mcp?project_ref=msrgdmzczxgbilxeayck`
- **Every schema change is a new SQL file in `supabase/migrations/`.** Name it `YYYYMMDDHHMMSS_short_description.sql`.
  - Never edit a migration that is already on `main`. Write a new one.
  - Never change the schema through the dashboard, Lovable's database editor or ad-hoc SQL.
- Apply migrations to the live database **only after the PR is merged**, with `supabase db push --linked`. Say so in the PR. Where the CLI can't connect (Claude cloud sessions), use the Supabase management API as `docs/PROJECT_STATE.md` (Database) describes, which records the migration in the same history.
- Test risky changes on the live database inside a single block that ends by raising an exception, so everything rolls back. Then confirm nothing was left behind.
- **Row Level Security is on for every table, with no exceptions.** Every new table ships with policies in the same migration.
- Access rules that exist today. Don't weaken them:
  - Only an `admin` can change a user's `role`. A trigger, `guard_profile_privileges`, enforces it.
  - `is_admin()` is true for any team member (Admin, Manager, Associate Manager, Cashier) and grants nothing by itself. `is_role_admin()` is true for the Admin only. What a person may do is `has_permission('<key>')` (section 10, rule 17).
  - No account writes `orders`, `order_items` or `payments` directly: they have no write policies. They change only through the recorded functions.
- **Never commit secrets.**
  - Keys go in `.env.local` locally, which git ignores, and in the hosting provider's environment settings.
  - `.env.example` lists the variable names only.
  - The service-role key is server-only and never goes in client code or in a `NEXT_PUBLIC_`/`VITE_` variable.

## 7. Definition of done and handoff

A task is done only when every one of these is true:

1. The change works and was tested. The PR says how.
2. It follows `ALL_SYSTEMS.md`, and the PR answers its acceptance checklist (§17, in the PR template). Every deviation is named in the PR and recorded in `docs/ALL_SYSTEMS_AUDIT.md`; none is silent.
3. It follows the design system, if it touches the UI.
4. It follows `UX_NAVIGATION_DOCTRINE.md`, if it changes how users move or work. The user can enter, work, inspect related information, go deeper, return and continue from where they left off, and the full navigation chain was tested on desktop and mobile.
5. It follows `CONCURRENCY_DOCTRINE.md`, if it touches orders, payments, stock, suspended sales, shifts or a live screen: the concurrency test passes, and a new money or stock function has its own case in it.
6. There are no secrets, dead code or unexplained new dependencies.
7. **`docs/WORKLOG.md` has a new entry at the top** (format is in that file). This is how other agents learn what you did. Skipping it breaks the doctrine.
8. **`docs/PROJECT_STATE.md` is updated** if the change affects any of these:
   - stack, structure or hosting
   - schema, environment variables or decisions
   - known issues
9. **A new rule that every agent must follow from now on is added to section 10** in the same PR, and the WORKLOG entry says so. A rule written only in WORKLOG or PROJECT_STATE is easy to miss.
10. The PR is open, and its description is complete.

## 8. Ownership

Agree areas of work per task so agents don't edit the same files at once. Update this table when ownership changes.

| Area | Owner |
| --- | --- |
| Database schema and migrations (`supabase/`) | Claude (proposed; Nicholas to confirm) |
| Demo app (`app/`, `components/`, `lib/`) | Claude built it; open to Codex via PRs |
| _to be decided_ | |

## 9. Agent-specific notes

- **Claude Code:** reads this file through `CLAUDE.md`.
- **Codex:** reads this file automatically, as `AGENTS.md`.
- **Lovable:** doesn't automatically read repo files. Nicholas pastes the text below into the Lovable project's **Knowledge** settings:

  > Before every change, read `AGENTS.md` (including section 10, the shared code rules), `ALL_SYSTEMS.md` (the Universal Design & Interaction Constitution), `UX_NAVIGATION_DOCTRINE.md`, `docs/PROJECT_STATE.md` and every entry in `docs/WORKLOG.md` added since your last one in this repo, and follow them. Never change the database schema through Lovable; schema changes are SQL migrations in `supabase/migrations/` made through a pull request. After every change, add an entry to the top of `docs/WORKLOG.md`.

- **Any other agent:** point it at this file first.

## 10. Shared code rules

Rules every agent follows in every change, so that work from different agents fits together. When a change creates a new one, add it here (section 7).

1. **Calling a server action from the browser** goes through `safeAction()` in `lib/safe-action.ts`, e.g. `const res = await safeAction(() => saveThing(form))`. A request that never completes (dropped connection, or a page from before a deploy) then shows a "Couldn't reach the server" message instead of crashing the page to a blank "Application error" and losing what was typed.
2. **Forms submit with `onSubmit={keepValues(handler)}`** from the same file, not `<form action={...}>`. React's form actions clear typed fields after every submit, even a failed one. A form that should clear after a successful save resets itself there. A form that only posts to a server action, such as sign-in, sign-out or preferences, uses `<ActionForm action={serverAction}>` from `components/action-form.tsx`; it does both of these for you and works with `SubmitButton`. An action that calls `redirect()` still navigates.
3. **Long forms keep unsaved work in the browser** until it is saved or discarded, so a crash or reload doesn't lose it. Add/Edit Product (`app/admin/products/product-form.tsx`) shows how. This is `UX_NAVIGATION_DOCTRINE.md` §13 applied.
4. **Every change follows `ALL_SYSTEMS.md`** (adopted 2026-12-14), in the storefront, admin, POS, AI, analytics, integrations and mobile alike. Before changing an area, check its open gaps in `docs/ALL_SYSTEMS_AUDIT.md`. Don't fix a gap silently inside an unrelated change, and don't start broad remediation without Nicholas's approval (constitution §1). A PR that closes a gap updates that gap's status in the audit.
5. **Tests guard the rules.** Run `npm run typecheck`, `npm run lint` and `npm run test:source` before opening a PR; CI runs them too. When you change a flow the smoke tests cover (`tests/site.spec.ts`), update the test in the same PR, and add one for a new key flow. Smoke tests use demo accounts and otherwise only read. The one exception is the checkout test (`tests/checkout.spec.ts`; payment is simulated): it places one order as the demo customer, and the demo admin cancels it as a test order (`orders.is_test`) in the same test. No other test may place orders or change data on production. After a production deploy, CI runs `npm run test:site`; you can run it yourself the same way.
6. **One WhatsApp number and one delivery sentence.** Every customer-facing WhatsApp link uses `store_settings.whatsapp_number` (0702 388 724) through `whatsappHref()`; never hardcode a number or add a second one. The one other number is the developer's (`DEVELOPER_WHATSAPP`, `lib/support.ts`), used only by the Admin's "Contact support" in the staff menu and by "Send to developer on WhatsApp" in Admin, Support, and never shown to a customer. Everyone else's "Contact support" opens Admin, Support (`app/admin/support`), where a problem is written to the Admin through `support_send()` with the page the person was on; whoever has `support.answer` sees it in the bell and answers there. Every mention of free delivery uses `deliveryPromise()` or `deliverySummary()` from `lib/store-types.ts` and says it is within Nairobi; the fee itself comes only from `delivery_fee()` and its mirror `deliveryFee()` (`lib/format.ts`): Nairobi by bike, the rest of Kenya by the customer's preferred courier at the courier's charges (`COURIER_NOTE`; the delivery line shows `deliveryLabel()`). The smoke test "one WhatsApp number everywhere…" checks both.
7. **Product details come from one place.** Which details a product can have, their labels, Step 3's sections and the shop product page's sections are all in `lib/product-details.ts` (by top-level category). Add or rename a field there; don't hardcode category fields in the form or the page. New facts go in `products.details` and the `products_details_shape` check (a migration), never in a new table. Admin keeps the admin design; the storefront product-page reference is for the shop only.
8. **The storefront is wide, white, and its product grids count by screen.** Storefront content, header, announcement bar and footer use the `shop-container` utility (`app/globals.css`): about 95% of a desktop screen, with comfortable padding. Never wrap a storefront page in a narrower `max-w-*` container. The shop page is white and a product card has no box: the photo is the card, with the name and price under it (Nicholas, 2026-12-30); don't give the shop a tinted page or put a border or shadow round a product card. The product page is one screen with no boxes either: photo, buying, and the product's information beside them in two columns that pack; delivery, paying and collecting are not repeated there (the top bar, footer and policies say them), and its WhatsApp question carries the product's name, price and link. Product grids are 7 per row on desktops (Nicholas, 2026-12-31), 3 per row on tablets and 2 per row on phones, whichever way a tablet or phone is held; the row size and gap are the `--cards` and `--card-gap` variables in `app/globals.css`. A home section is 2 rows on a desktop (14 cards), 3 on a tablet (9) and 5 on a phone (10); a Shop page is sixty rows (`cardsPerShopPage()`: 420, 180 and 120; `ProductGrid long`); a home category row scrolls sideways by swipe or arrow (`ProductRow`, the `product-row` utility: cards as wide as in the grid). Every product grid uses the `product-grid` utility (`app/globals.css`), every sideways row `ProductRow`, and both the one `ProductCard`; don't write grid columns for product cards by hand or make a second card. "You May Also Like" on a product page is ten whole rows, the closest products first (same category and brand, then the category, then the department), from a query, never AI. The card's few words are `cardLine()`, from the product's own record (three lines at most); the product page lists a product's options in stock as small cards beside the photo (`ProductGallery options`), which choose the option exactly as the buttons beside the price do. A home section takes its count from `cardsPerPage()` and a Shop page from `cardsPerShopPage()` (`lib/cards.ts`), so a page always holds whole rows and paging never skips a product. A customer search and its products are remembered for one minute and shared by all visitors (`rememberedShop`, `lib/catalog.ts`), because the database is small and every page was asking it afresh; stock is never remembered (`getStock()` then `inStockOnly()` on every page), and an Admin change clears it (`revalidateTag(CATALOG_TAG)` beside `revalidatePath` in `app/admin/actions.ts`: keep the pair together in a new action).
9. **Only Safaricom marks an M-Pesa payment paid.** Online M-Pesa payments are settled only by `payment_stk_result()`, either straight from Safaricom's success callback once the route's `callbackChecks()` all pass (`lib/mpesa.ts`: secret token, Safaricom IPs, our request IDs, exact amount and phone, a new receipt code; never weaken or skip one), or after Safaricom's status query confirms it (the fallback), or `payment_c2b_record()` (exact order number and amount), both callable only by the server, or by staff through `payment_link()`; they all go through `payment_settle()`. Never mark an order paid from the browser, never invent an M-Pesa code in live mode, and never touch stock in payment code. Daraja keys and the service-role key live only in Vercel's server environment, never in a `NEXT_PUBLIC_` variable or a client component (`lib/mpesa.ts` and `lib/supabase/service.ts` are server-only; a source test checks). How it all works: `docs/mpesa.md`.
10. **Admin pages are built from the shared pieces.** A page starts with `PageHeader` (`components/ui.tsx`: icon, title, one summary line, one primary action; other actions go in a More menu). Summary figures are `Stat` inside `StatGrid` (`components/admin/charts.tsx`: 2 across on phones). The views of a list are `ViewTabs`, and a list shows `PhoneRows`/`PhoneRow` on phones and tablets and its table only on desktops (`DESKTOP_TABLE`), all in `components/admin/rows.tsx`: never a wide table that scrolls sideways on a phone. History, technical set-up and rarely used tools go in a `CollapsibleCard`, closed by default. Don't hand-build a header, stat card, tab row or phone list in a page. The smoke test "admin lists show compact rows on a phone…" checks the lists. A list whose records have their own page opens a preview drawer beside the list on desktops, built from `components/admin/preview.tsx` (`PreviewSpace`, `PreviewRow`, `PreviewButton`, `PreviewDrawer`, `usePreviewData`): the open record is a `?param=` in the address, Back, Escape or the X closes it, the list is not fetched again, and the drawer always ends with a link to the full page. The drawer only reads, except for actions the list row already had. Don't hand-build a drawer.
11. **Sales figures come from one place.** Every sales figure (dashboard, Reports, suggestions, a customer's history) reads orders through `loadSalesBetween()` (`lib/sales-data.ts`), which leaves out cancelled orders and test orders (`orders.is_test`, real-money payment tests included). Don't write a second sales query. The Reports page, its print layout and its CSV, PDF and DOCX exports are all made from `loadReport()` (`lib/report.ts`) with the same URL parameters, so they always show the same orders: add a figure, table or filter there, never in the page or one export alone. The CSV stays plain data (one header line, one row per record, numbers as numbers, no totals).
12. **An invoice is the same in every format.** The invoice page (admin and customer), its print layout, the PDF, the DOCX and the Invoices list's preview drawer all lay out `invoiceView()` (`lib/invoices.ts`), made from the one `InvoiceBundle` that `lib/invoice-data.ts` loads. Every figure in it is the one stored on the invoice, already written out as text. A format file (`components/invoice-document.tsx`, `lib/invoice-pdf.tsx`, `lib/invoice-docx.ts`, and the Invoices list's preview drawer `app/admin/invoices/invoice-preview.tsx`) only places that text: it never reads the invoice row, formats money, or adds, rounds or recalculates anything. To add or change what an invoice says, change `invoiceView()`, and every format follows. The invoice's CSV is `invoiceCsv()` in the same file: plain data (one header line, one row per invoice line, stored numbers as numbers, no totals row). A source test checks this.
13. **One approved logo.** The Sparkle logo is `public/brand/sparkle-logo.svg`: a true vector with a transparent background (33 outline shapes, three flat colours: pink `#fd0275`, light blue `#01b0fb`, lettering blue `#018aee`), traced from the picture Nicholas supplied on 2026-12-22 and approved by him on 2026-12-27. It is kept byte for byte. Show it with `<Logo />` (`components/logo.tsx`) or an `<img>` of that file, at its own proportions (1466 × 1073): never redraw it, rebuild it from text or CSS, crop, recolour, stretch it or add effects. PDF and DOCX files, which can't embed an SVG, use `public/brand/sparkle-logo.png`, the same logo drawn at 1466 × 1073 on a transparent background. The shop footer is one colour only (Nicholas, 2026-12-31): charcoal (`bg-charcoal`), white and light grey text, hairline dividers, outlined payment marks, no pink, gradients or boxes, and the logo as `sparkle-logo-dark.svg`: the approved vector with every shape white, used only there (`<Logo tone="dark" />`). Don't make any other one-colour version yourself. A source test checks the file and that no other logo file is used.
14. **Customers never see what is sold out.** A product or option with no stock is shown in Admin (Products, Inventory, POS) and nowhere in the shop. `searchShop()` (`lib/catalog.ts`) searches in-stock only unless a staff page passes `withSoldOut`; any other customer page that lists or opens products passes them through `inStockOnly()` with their stock first, and the search box's suggestions (`components/search-suggest.tsx`) drop them the same way. Don't add an "out of stock" state to a customer card or page.
15. **Two approved fonts.** Nicholas approved them on 2026-12-25: Universalis ADF Std Bold for headings and large figures, Cantarell (Regular and Bold) for everything else, in the shop, Admin and POS alike. They are loaded only in `lib/fonts.ts` and applied only in `app/globals.css` (`--font-sans`, `--font-display`, and the rule that gives `h1`, `h2` and text of 22px and up the display font). Don't name a font, add a font or load one anywhere else. Cantarell has no medium or semi-bold: `font-medium` shows as Regular and `font-semibold` as Bold. PDF invoices and reports use the same two fonts, from `public/fonts` (`lib/invoice-pdf.tsx`, `lib/report-pdf.tsx`: families "Text" and "Display"). The invoice keeps its serif shop name and script slogan, and the receipt (`components/receipt-document.tsx`, `lib/receipt-pdf.tsx`) keeps its own lettering, until Nicholas decides otherwise. A source test checks this.
16. **One completeness list.** `docs/COMPLETENESS.md` is the one list of what is done and what remains from order to cash; the staff page `/devCH` shows that file (`lib/completeness.ts`) with live health checks. A PR that closes or changes a gap updates that gap's row in the same PR, and a new gap gets a new row with the next free ID. Keep the table shape described at the top of the file; don't keep a second list or write statuses into the page. A source test checks the file.
17. **Access follows the ticks, never a role name.** There are four internal roles (Admin, Manager, Associate Manager, Cashier), one per person. What each may do is in `role_permissions`, set by the Admin in Team, Roles and Permissions; the Admin always has everything. A new policy or function checks `has_permission('<key>')` (or `has_any_permission(array[...])`); in a policy the check stands alone inside `(select …)`, never in the same sub-select as a column of the row, or it runs for every row; a server page or action checks `can('<key>')` (`lib/auth.ts`), and a client component hides an action with `useCan()` (`components/admin/perms.tsx`). A new admin page is added to `ROUTES` in `lib/permissions.ts`, which the menu, the middleware and the landing page all read; a page not listed there opens for the Admin only. A new kind of action gets a new row in `permissions` (a migration), not a role check. Never write `role === "manager"` or similar to decide access, never give a cashier a permission whose `cashier_allowed` is false, and never add a write policy to `orders`, `order_items` or `payments`. Screens say "POS", "POS sale" and "Close Shift" (Nicholas, 2026-12-28: the words cashiers use; not "End of Day"), not "till".
18. **Many people work at once; the database keeps it right.** `CONCURRENCY_DOCTRINE.md` binds every change. Money and stock change only inside one database function, in one transaction, that locks the record, then checks, then writes (never check first and write later without a lock or a constraint between). Every "only once" rule has a database constraint behind it. Every action that creates a sale, order or payment carries one reference made once per action (`newClientRef()`, `orders.client_ref`), reused for every retry and replaced only when the action is finished; a POS sale without one is refused. Several stock rows are locked in id order. Locks belong to one record or one person: nothing may make one cashier wait for another who is not touching the same record, and one cashier's End of Day never affects another's. Every table people watch has a broadcast trigger; screens listen only through `useLiveTopic()` (`lib/live.ts`) or `LiveRefresh`, re-read from the database rather than patch a copy, keep the person's cart, search, filters and place, and add no polling timers (the allowed ones are listed in the source test). An offline sale that can no longer be recorded stays on the cashier's screen with its reason: never dropped, never forced through. A change to any of this runs `scripts/concurrency/build-db.sh && python3 scripts/concurrency/run.py` (CI runs it too; it uses a private database, never the live one) and adds a case for a new money or stock function. No correctness may depend on how fast a screen updates.
19. **Cards side by side are one row, built from the card pieces.** Cards of information or forms that sit beside each other go in `CardRow` (`components/ui.tsx`): equal heights within a row, one per row on phones; `cols="wide"` is a main card with a narrower one beside it, `cols={2}` two equal cards. Each is a `Card` with `CardHeader` (one height, the soft pink band, and a Lucide outline `icon` where the card has one), `CardBody` and, for its actions, `CardFooter`, which stays at the card's bottom edge however much the card holds. Don't hand-build a card (`rounded-2xl border …`) or its heading, pin an action with margins, or set a fixed height. The order page is the reference Nicholas approved on 2026-12-29: Customer beside Next Step, Items beside Payment, Timeline across the bottom. A wide table or a chart beside a narrow panel keeps its own widths (Dashboard, Reports, a customer's page): don't force those into equal columns.
20. **One door to AI, and only where a query can't answer.** Every request to OpenAI goes through `runAi()` in `lib/ai.ts` (server only), which asks the database to open it (`ai_usage_begin()`: the feature's switch, the person's permission, the hourly limit, this month's spending limit), answers a repeated question from `ai_cache`, makes one request through `lib/openai.ts`, and records the result and its cost (`ai_usage_finish()`, priced from `ai_models`). Don't call OpenAI from anywhere else, and never from the browser; the key is `OPENAI_API_KEY` in the server's environment only. The models, the limit and each feature's switch are in `ai_settings`, changed by the Admin in Settings: never hardcode a model name in a feature. The everyday model is the cheap one; the dearer "detailed" model runs only when an Admin asks for it by name (`p_complex`, refused for anyone else). Before adding an AI feature, check that a database query or a plain rule can't answer: product suggestions, stock alerts and the Suggestions page are queries and stay so. AI writes words and makes pictures; it never decides a price, a stock figure, a payment or who may do what. On screen it is always "Sparkle AI": no message to staff or customers names the service behind it (only Settings does), and the two messages for "wait a moment" and "done for today" are in `lib/ai-messages.ts`; a screen that makes several requests waits out a busy minute itself rather than asking the person to try again. What it writes is offered to a person, labelled as AI, and saved only when they save. Card descriptions for many products are drafted in Admin, Products, Card descriptions (`app/admin/products/descriptions`, `draftCardLine()`): a draft stays on the screen until staff tick it and publish (`publishCardLines()`), and `products.words_checked_at` records that a person checked the product; never write AI wording into products in bulk any other way. It is given only the facts the task needs (never customer names, phone numbers or payment details), and it writes no health claim: health and wellness wording is typed from the label. The customer assistant (`components/shop/ask-sparkle.tsx`, `askSparkle()`; on screen "Sparkle AI", never "Ask Sparkle") is opened by the `SparkleAiButton` that `SearchSuggest` puts beside every search box in the shop (`components/shop/sparkle-ai.tsx`; a round icon in the phone header), and opens as a phone-sized chat at the right, above the WhatsApp button: don't add a floating button for it. It follows the same rule more strictly: the shop's records answer first, with no AI (`lib/ask.ts`: fixed answers for health and order questions, Settings for delivery, paying and hours, a search of the products in stock for a message that names one, and the records of the products on screen for "the cheapest", "show me others" and "which is best?", which first asks what the visitor wants it for); only what is left goes to the AI, and when the AI cannot answer the records still do, never a bare "can't answer". The AI reads the conversation and says what the visitor wants and what to search for (`aiAssistant()`); the products (in stock only), prices and every shop fact are then read from the database and Settings (`searchShop()`, `askAnswer()` in `lib/store-types.ts`). A follow-up about the products on screen ("which is best?") is answered in words only from those products' own facts, read again from the database (`askFacts()`; a wellness product gives its name and price only), never with an amount of money: the price stays beside the product, a health question always gets the fixed refusal, and WhatsApp is always offered. A visitor is known only by a random cookie and a hashed address (`ai_assistant_begin()`: 10 typed questions an hour). A source test checks the door.
