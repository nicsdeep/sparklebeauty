# Sparkle work log

## 2027-01-02 — Claude — Preview on every row of Suspended Sales, and checks for the slip

- **Why:** the slip's Preview was only in the side panel and on a suspended sale's page; the cashier reaches Suspended Sales from the POS ("Suspended (n)") and should see a sale before resuming it. The slip also had no automatic check.
- **What:** each row of the Suspended Sales list (table on a computer, rows on a phone or tablet) has "Preview" with the eye, which opens the slip over the list. A source test checks the slip is never a receipt (the not-paid box, no payment part, Print only, built in one place); a smoke test opens an ended one from History and only looks at it.
- **Tested:** private copy as Admin, 1366 × 768 and Pixel 7: Preview on each row opens the slip, the list stays behind it, Escape closes it; no sideways scroll. `tsc`, lint, source tests (19), build. Read only: nothing resumed, extended or released.

## 2027-01-02 — Claude — A suspended sale can be previewed as a slip

- **Why:** the owner asked to see a suspended sale before acting on it; Nicholas approved the look from pictures.
- **What:** "Preview" (eye icon) in the Suspended Sales drawer and on a suspended sale's page opens its slip in the one receipt window (`SuspensionSlipButton`, `suspensionForPreview()` in `lib/receipt-preview.ts`, read with the person's own sign-in). `ReceiptDocument` draws it when `ReceiptData.held` is set: "SUSPENDED SALE", suspended and held-until times, cashier, customer, the name or note, items and total, then a "Not paid · This is not a receipt" box in place of the payment and eTIMS parts. Print and (while active) Resume sit at its top; it is not downloaded or sent on WhatsApp. A receipt is unchanged.
- **Rule:** AGENTS §10 rule 24 extended.
- **Tested:** private copy as Admin, 1366 × 768 and Pixel 7, reading one real active suspended sale only (nothing resumed, extended or released): the slip opens from the drawer and from the page, print view shows only the slip, Escape closes it, and a paid sale's receipt still shows RECEIPT, its payment and Download. `tsc`, lint, source tests, build. No smoke test added: the live shop has no suspended sale a test may rely on.

## 2027-01-02 — Claude — The sold-out suggestions check follows the new search list

- **Why:** after #311 the live-site run failed one test (49 passed): "search suggestions leave out a sold-out product" pretended a product was sold out by editing the browser's stock answers, which the browser no longer asks for. The shop itself was right.
- **What:** the test now checks the real thing: the products the box may suggest (`/api/search-index`) are exactly as many as the Shop page counts (in stock only), and the browser reads no products table to suggest. AGENTS §10 rule 14 names where suggestions are built.
- **Tested:** that test alone against the live shop: passed.

## 2027-01-02 — Claude — Back on the title's line, the receipt view as one piece, search suggestions in one request

- **Why:** Nicholas: save the Back button's line on the Shop page; the receipt's buttons looked like a separate box laid over it, "PDF" should say Download, and the WhatsApp number box cut its words; the owner finds search slow, and each browser was reading the whole catalogue (about ten requests) before it could suggest anything.
- **What:** (1) Shop page: Back, the title and (on a computer) the search share one line; products start 44px higher. (2) `ReceiptDialog`: Print, Download and Share on WhatsApp sit at the receipt's top, the same width, joined to it; the number box has its own row. The receipt, its print and its PDF are unchanged. (3) `lib/search-index.ts` + `app/api/search-index`: the shop's suggestions (in stock only) are built on the server at most once a minute and sent in one request, fetched when the page is idle; staff search also matches the shop's own list names. The Shop page follows typing after 0.2s instead of 0.3s.
- **Rules:** AGENTS §10 rules 8 and 24 updated.
- **Tested:** private copy, 1366 × 768 and Pixel 7: Back and title on one line, no sideways scroll; suggestions 0.17–0.18s after the first key; the product grid followed a new search in 1.2s on the computer (not measured on the phone); receipt view: placeholder not cut, print view shows only the receipt. `tsc`, lint, source tests, build.
- **Not built, waiting for Nicholas:** a narrower desktop layout and editing a receipt (described to him first, as he asked).

## 2027-01-02 — Claude — Preview Receipt everywhere, a more compact Shop page, 69 rows on a computer

- **Why:** the owner wants to see a receipt before it prints, under a button she recognises; Nicholas asked for less white space at the top of the Shop page and many more rows on a computer.
- **What:** (1) `components/receipt-dialog.tsx` is the one receipt window (the POS's after-sale window now uses it); `ReceiptPreviewButton` ("Preview Receipt", eye icon; `lib/receipt-preview.ts` reads the receipt with the person's own sign-in) replaces the "Print Receipt" links on a sale, an order and a customer's order, and is in the Recent Sales / Orders preview drawer. The receipt itself (`ReceiptDocument`, its print size, PDF) is untouched. (2) Shop page: on a computer the title sits on the search's line (the search keeps its one width, centred), and the gaps above and below are smaller; products start about 65px higher at 1366 × 768. (3) `cardsPerShopPage()`: 69 rows on a computer (483 cards: whole rows of three too, and within `shop_search()`'s 500); tablets and phones keep 60.
- **New rule:** AGENTS §10 rule 24 (one receipt window, Preview Receipt); rule 8's row count updated.
- **Tested:** private copy as Admin, 1366 × 768 and Pixel 7: Preview Receipt on a sale opens the receipt with Print, print view shows only the receipt, Escape closes it; from the Recent Sales drawer Escape closes the receipt and leaves the drawer; All Products shows 483 cards; the search is not cut at five widths. `tsc`, lint, source tests, build.

## 2027-01-02 — Claude — The shop went down for about 35 minutes; a slow database is no longer asked three times

- **What happened:** from about 07:45 UTC the database server (Supabase Free plan, its smallest) slowed during #307's live-site run, with the owner testing and two more releases following; by 08:10 its API stopped answering and the shop and POS were down until a project restart (Nicholas approved) brought it back at 08:45 UTC. Postgres itself was idle (18 of 60 connections, nothing long-running): the server, not a query, was starved. Cause not proven.
- **What made it worse:** `patiently()` (`lib/catalog.ts`, #306) tried a failed shop search three times. When the failure is the database being too slow, that triples the load on it.
- **What:** `patiently()` now tries once more only, and not at all when the database said it ran out of time; the last good answer is shown instead, as before.
- **For every agent:** do not release several times in a row while the owner is testing; each release empties the page caches and starts a live-site run against the same small database. Recorded in `docs/PROJECT_STATE.md` Known issues. Moving the database to a paid plan is Nicholas's decision.
- **Tested:** `tsc`, lint, source tests, build.

## 2027-01-02 — Claude — The Products page counts items as well as products

- **Why:** Maureen compared the page's "1,765 products" with her earlier system's 3,707 items and took it that half her file was missing. Her system counts every shade, length and size as an item; here those are options grouped under one product (3,738 options, 3,708 different codes).
- **What:** `app/admin/products/list-data.ts` counts `product_variants`; the Products page heading reads "3,738 items in 1,765 products · an item is one shade, length or size" and the Total Products card carries the item count.
- **Tested:** `tsc`, lint, source tests, build; the figure checked against the database.
## 2027-01-02 — Claude — A suspended sale opened and suspended again stays one sale, with its name

- **Why:** Nicholas, with the owner testing at the shop's POS: a sale suspended as "Maureen", opened to add items and suspended again, lost its name and showed twice. The POS released the old suspension and made a new one (SUS-001014 released, SUS-001015 made), and the Suspend box came up empty.
- **What:** migration `20270102150000_pos_resuspend_sale.sql`: `pos_resuspend_sale()` changes the one suspension in place, in one transaction (locks it, locks its stock rows in id order, swaps the hold, replaces items, customer, discount and name; same reference; nothing changes if the new cart cannot be held). `suspendSale()` calls it when the cart came from a suspended sale. `terminal.tsx`: `resume()` puts the name back in the box, the "Resumed" line shows it, and the box is labelled "Name or note (optional)".
- **New rule:** AGENTS §10 rule 18 (a suspended sale keeps its name and stays one sale).
- **Tested:** concurrency test case 9b (20 at once: still one suspension, its name kept, right hold, no deadlock), 23 of 23; rollback-only trial of the migration on live; `tsc`, lint, source tests, build. Not tried by hand on the live POS: I do not make or touch real suspended sales.
- **Migration to apply after merge:** `20270102150000_pos_resuspend_sale.sql`.

## 2027-01-02 — Claude — The Shop page's new look, stars and Add to Cart on every card

- **Why:** Nicholas found the category page disorganised and approved a new look from pictures; he asked for customer star ratings on every card, and that the page use the one shop search with Sparkle AI, never cut at an edge.
- **What:** `app/(shop)/shop/page.tsx`: title and count, the one shop search (`SearchSuggest button`, `max-w-3xl`, centred, as on the home page), category buttons in one row across the page (`components/shop/category-tile.ts`; small tiles on phones), a boxed "Filter Products" panel with Clear all and parts that open and close (`shop-controls.tsx`), count and Sort on one line. `ProductCard`: `Stars` (`components/shop/stars.tsx`) under the name, and the cart button across the card ("Add to Cart" / "Choose option"). The Search button hides on phones (box and Sparkle AI fit). Still no box round a product, 7 / 3 / 2 per row.
- **Not done:** the shop holds no customer reviews (`product_reviews` has 0 rows), so every card shows five shaded stars except 74 early demo products whose `rating` / `review_count` were seeded with no reviews behind them. The real reviews are on the current website and must be imported (Nicholas to give its address or an export); the 74 seeded figures should be cleared then. Nothing was typed in.
- **Rule:** AGENTS §10 rule 8 (stars, Add to Cart, one shop search, the Shop page's look).
- **Tested:** private copy at 1536, 1280, 820, 412 and 360 wide: the search is the same three parts (two on phones), nothing past the screen; 7 and 2 cards per row. `tsc`, lint, source tests, build.

## 2027-01-02 — Claude — The shop's pages no longer fail at a busy moment

- **Why:** Nicholas: "Something went wrong" must never appear. `error_log` showed the real cause behind most of them: "Shop search failed: canceling statement due to statement timeout" on `/`, `/shop` and a product page, each time many pages asked the database at once (straight after a release, when nothing is remembered yet). Alone, `shop_search()` takes about half a second; a visitor's statement was allowed 3 seconds.
- **What:** (1) migration `20270102120000_visitor_statement_timeout.sql`: the `anon` role gets 8 seconds, as `authenticated` has. (2) `lib/catalog.ts`: a remembered shop search is tried three times (`patiently()`), and if the database still cannot answer, the last answer this server gave for the same search is shown (`lastGood`), with stock applied afresh as always, instead of an error.
- **Not done:** making `shop_search()` itself faster (it recomputes every filter count on each call). Worth doing before traffic grows; noted in Known issues.
- **Tested:** rollback-only trial of the role change on live; `tsc`, lint, source tests, build; private copy pages load.
- **Migration to apply after merge:** `20270102120000_visitor_statement_timeout.sql`.

## 2027-01-02 — Claude — Signing out never shows "Something went wrong"

- **Why:** Nicholas signed out and got the full-page "Something went wrong" screen, minutes after a release. The server logged no error: the page he was on was loaded before the release, and sign-out (a server action that redirected) tried to move to the new site inside the old page's program.
- **What:** sign-out is now a plain form post to `app/api/auth/sign-out/route.ts` (`SignOutForm`, `components/action-form.tsx`), which signs out, removes the session cookies even if the sign-in service can't be reached, and loads the shop's first page in full. The `signOut` server action is deleted. Staff still have the kept POS removed first. Separately, a page that crashes in the browser (no server error code) reloads itself once a minute at most before showing the error screen, so a page caught by a release carries on with the new site.
- **Rule:** AGENTS §10 rule 2 (sign-out is the exception to ActionForm) and rule 21 wording.
- **Tested:** `tsc`, lint, source tests, build; on live after release (see PR).

## 2027-01-02 — Claude — Back on the POS moves into the top bar

- **Why:** the release check for the Back button failed: its row made the POS on a computer taller than the screen, and the POS must fit one screen.
- **What:** on `/admin/pos` the one `BackButton` is shown in the shell's top bar, beside the menu button, instead of above the page. Everywhere else is unchanged. Rule 23 says so; the Back smoke test now checks the POS fits.
- **Tested:** private copy at 1366 × 768 and 1280 × 640 and on a Pixel 7: Back visible on the POS, the page does not scroll. `tsc`, lint, source tests, build.

## 2027-01-02 — Claude — One Back button at the top of every page

- **Why:** Nicholas: every page of the shop, Admin and POS must have one Back button, at the top, that returns to the page the person was on. Some pages had their own Back link, most had none.
- **What:** `components/back.tsx`: `Trail` (root layout) records the pages visited in this tab; `BackButton` is put once in the shop layout, `AdminShell` and `/devCH`. It goes back through browser history when there is a page before (search, filters, page number and scroll return), otherwise one level up (`pageAbove()`). A first page with nothing above it has none; Back never leads to sign-in (the trail starts again there).
- **Removed:** `components/admin/back-link.tsx`, `components/shop/shop-back-link.tsx` and their use on 18 pages (one way to do each thing). The browser's own Back is now told apart from a link to the same page (`popstate`), which the old trails guessed.
- **New rule:** AGENTS §10 rule 23.
- **Tested:** private copy, Pixel 7 and 1366 × 768, 34 checks each: shop chain home → search → product → Back → Back; six shop pages; opened directly; 20 admin, POS and /devCH pages each with exactly one Back at the top; Orders page 2 → an order → Back returns to page 2; no sideways scroll. `tsc`, lint, source tests, build. New smoke test.
- **Not tested:** on a real phone.

## 2027-01-02 — Claude — Settings, Payment integration: the Admin sets and tests M-Pesa without an engineer

- **Why:** Nicholas: the till number and the Daraja details must be changeable from the admin side by someone who is not an engineer, with links to where the details are found, Sandbox or Live, and a test there and then. He chose "keys in Admin" when asked, replacing his earlier "keys only in Vercel".
- **What:** new page `/admin/settings/payments` (`settings.mpesa`; button on Settings, link from Payments). M-Pesa details form (Live or Sandbox, Buy Goods or Pay Bill, store number, till number, Consumer Key, Consumer Secret, Passkey), "In use now" with Check connection, Test (KES 1 or 10 request; the till number with "Check this code"), Register with Safaricom, Real payments, and where to find the details. The set-up cards left the Payments page (one place for each thing).
- **How it is kept safe:** migration `20270102090000_payment_integration.sql`: table `payment_integration`, no policies; save and status functions check `settings.mpesa`; the read function is for the service role only. Keys are encrypted by the server (`lib/payment-integration.ts`), never sent back to a browser, and the Consumer Key and Secret are tried with Safaricom before they replace working ones. Changes are logged by name in Team, Activity. A detail never saved still comes from the server's environment, so nothing changes on live until someone saves.
- **Code:** `lib/mpesa.ts` now reads saved details first (`mpesaSetup()` and `strayC2bNotice()` are async); the POS till number follows the saved till.
- **New rule:** AGENTS §10 rule 9 rewritten for where the M-Pesa details live.
- **Tested:** rollback-only trial of the migration on the live database (save, status, log; nothing left behind). Private copy, Pixel 7 and 1366 × 768: page and POS till number. `tsc`, lint, source tests (new: keys are sealed, altered ones are not used, the page never reads keys back), build.
- **Not tested:** pressing Save on live (it would write the live settings; waiting for Nicholas's word), and a Sandbox payment.
- **Migration to apply after merge:** `20270102090000_payment_integration.sql`.

## 2027-01-01 — Claude — The till number shows at the POS when paying by M-Pesa

- **Why:** Nicholas: a cashier takes M-Pesa two ways, by sending the customer a request, or by reading out the till number for the customer to pay from their own phone; the till number must be on the screen, large, as Safaricom advertises it.
- **What:** with real M-Pesa on, the M-Pesa step shows "Lipa na M-Pesa · Buy Goods, Till Number 1713359" above the phone and code boxes, online and offline (`PaymentPanel`, `app/admin/pos/terminal.tsx`). The number is the one the server is set up with (`mpesaSetup()`: `MPESA_PARTY_B` for a till, the shortcode for a paybill, passed by `app/admin/pos/page.tsx` as `payTo`); it is public, not a key. Not shown in practice mode, where a real payment would not be recorded.
- **Not fixed here:** a code typed after paying the till is still refused, because Safaricom has not yet reported any till payment to us (see the entry below).
- **Tested:** private copy with the till set for display, Pixel 7 and 1366 × 768, online and offline: shown in all four; nothing sent or completed. `tsc`, lint, source tests, build.

## 2027-01-01 — Claude — A C2B notice that uses an old address leaves a trace

- **Why:** Nicholas paid KES 2 straight to the till (real money) and typed the code at the POS; it was refused because Safaricom never told us of the payment. No C2B notice has ever been recorded. Re-registering the URLs today answered "URLs are already registered" (500.003.1001), so Safaricom holds an address from 2026-12-21; if `MPESA_CALLBACK_TOKEN` changed since, its notices get a silent 404 and we cannot tell that from "never sent".
- **What:** the two C2B routes still refuse a wrong token with 404, but when the caller is one of Safaricom's addresses or names our shortcode or till, `payment_log` records `c2b_confirmation` / `c2b_validation` with outcome `wrong_address` (`strayC2bNotice()`, `lib/mpesa.ts`): where it came from and which fields it had, nothing it said. Nothing is recorded as a payment.
- **Next:** after the next direct till payment, look at `payment_callbacks`. A `wrong_address` row means the registered address is stale (delete it in Daraja's self-service URL management and register again). No row at all means Safaricom is not sending notices for this till, which only Safaricom can switch on.
- **Tested:** `tsc`, lint, source tests, build; on live after release: a wrong token still gets 404.

## 2027-01-01 — Claude — POS search shows every match, or says how many there are

- **Why:** Nicholas: typing any word of a product's name must bring the products with that word, narrowing until the full name. The matching already did (checked for all 3,595 list names, word by word), but the list showed only the first 10 matches and did not say so: "400MLS" matches 55 options.
- **What:** `product-finder.tsx` shows up to 50 (the list scrolls) and, past that, a line "Showing 50 of 55. Type more of the name."; a name typed as the shop's list writes it is ranked first like one typed as the screen shows it.
- **Tested:** private copy, Pixel 7 and 1440 wide: one word, several words, words in another order and the full list name; the wanted product is in the list at every step. `tsc`, lint, source tests, build.

## 2027-01-01 — Claude — POS search results show the whole product name

- **Why:** on a phone a result read "Nivea Co…" (Nicholas: show the full name, for transparency). A cut-off name can be the wrong product.
- **What:** `ProductResultRow` (`components/product-result-row.tsx`) lets the name take as many lines as it needs and no longer cuts the SKU; an option such as "95 g" stays on one line; offline, "last known" sits on its own line under the stock figure so the name has room.
- **Tested:** private copy on a Pixel 7: three searches (short, long and many-result names) show whole names, online and offline. `tsc`, lint, source tests, build.

## 2027-01-01 — Claude — Products are found by the name in Sparkle's own list

- **Why:** Maureen asked whether her product list is in the system. All of it is (3,595 of 3,603 rows; the other 8 are shop fittings, a delivery charge and a test row), but the import had tidied the names, so typing a name as her list writes it found nothing for 999 items ("400MLS" is stored as "400 ml", "ANGLES" as "Angels", "S/S" as "Small"). Nicholas: make the search accept the names as written in her file.
- **What:** `product_variants.list_name` holds the name from the list (`20270101190000_search_by_list_name.sql`; data in `20270101191000_list_names.sql`, names only, matched by old POS code, the 19 codes used twice matched by name and price). `shop_search()` and `admin_product_search()` look in it (the Admin search now also in the barcode); the POS search reads it too (`PosItem.listName`, `product-finder.tsx`). Names on screen do not change, and it is never shown to customers.
- **Tested:** rollback-only trial on live: six list names (sizes, spelling, short forms, words in another order) each find their product in both functions, a nonsense search finds none, 3,595 options named. Concurrency 22 of 22. New smoke test. `tsc`, lint, source tests, build.
- **Applied straight after merge**, before the deploy finished: the new code reads the column.

## 2027-01-01 — Claude — Print is on the first screen of every receipt

- **Why:** Maureen could not find how to print a POS receipt. Print was there, but under the receipt: on a phone and on a laptop it was below the screen.
- **What:** on the POS "Sale complete" screen the buttons (Print, PDF, Share, WhatsApp, Close, New Sale) stay at the bottom of the screen while the receipt scrolls (`ReceiptDialog`, `app/admin/pos/terminal.tsx`). On the three receipt pages (admin order receipt, customer order receipt, `/r/<token>`) `ReceiptActions` now sits above the receipt. Printing itself is unchanged.
- **Tested:** private copy, phone (Pixel 7) and 1366 × 768: Print is on the first screen in all four places; the printed page is one page, 80 mm wide and as long as the receipt (242 mm for SPK-1330), same as before. The POS screen was reached with an offline sale that was never sent. New smoke test "a POS sale's receipt shows Print on the first screen of a phone…". `tsc`, lint, source tests, build.

## 2027-01-01 — Claude — M-Pesa works offline at the POS, checked when the internet returns

- **Why:** Nicholas: M-Pesa must also work with no internet, "just like M-Pesa normally does on the small mobile phones". This replaces the same day's "offline is cash only" (#293).
- **How:** offline, the customer pays the till from their own phone and the cashier types the code (10 letters and numbers starting with a letter; a phone number is refused on the screen). The sale waits on the device. `pos_complete_sale()` (`20270101170000_pos_offline_mpesa_with_code.sql`, applied after merge) now takes an offline sale paid by cash or M-Pesa with a code, and checks the code as any typed code: Safaricom must have reported that payment, same amount, unused. One that fails stays on the cashier's screen as "needs attention" with the reason (Retry, or Mark resolved) and is never recorded as paid.
- **Receipt:** a receipt taken offline with M-Pesa says "M-Pesa code to be confirmed when the connection returns" (`offlineNote()`, `lib/receipt.ts`, used by the screen and the PDF).
- **Rule:** `AGENTS.md` §10 rule 21 updated.
- **Tested:** concurrency 22 of 22, with new case 6b (offline: an unreported code refused; a reported one accepted on 1 of 20 sales). `tsc`, lint, source tests, build.
- **Known risk, told to Nicholas:** a false code is found only when the internet returns. And it depends on Safaricom reporting till payments to the shop, which has not been seen yet.

## 2027-01-01 — Claude — Real M-Pesa switched on; the C2B registration answer is read correctly

- **Live:** at Nicholas's request ("switch on from practice mode to real request so that I can do the testing"), real M-Pesa was switched on through Admin, Payments (`payment_set_live`; `store_settings.mpesa_live` is now true). Checkout and the POS send real requests; the simulated payment is refused.
- **Found:** the C2B registration of 2026-12-21 was logged as `failed`, but Safaricom had answered `ResponseCode "00000000"`, "Success". `registerC2bUrls()` (`lib/mpesa.ts`) accepted only `"0"`. It now accepts any all-zero code. The old log row is left as it was written.
- **Not known yet:** whether Safaricom sends the shop each direct payment to the till (no `c2b` row has ever arrived). One real payment straight to the till will show it; typed codes at the POS depend on it.
- **Tested:** `tsc`, lint, source tests, build.

## 2027-01-01 — Claude — Only real M-Pesa at the POS; offline is cash only

- **Why:** Nicholas tested the installed POS offline and typed a phone number as the M-Pesa code: the POS said "Saved on this device". He requires that a payment which is not real is refused.
- **Found:** (1) a typed code was checked only for shape (8 to 12 letters or numbers) and reuse, never against Safaricom; (2) the screen offered M-Pesa with a code offline, but `pos_complete_sale()` has always refused an offline sale that is not cash, so such a sale could never be recorded.
- **Database** (`20270101150000_pos_mpesa_code_must_be_reported.sql`, applied after merge): a typed code is taken only when `payment_c2b_record()` stored that payment from Safaricom (same code, same amount, unused); the row is locked and linked to the sale. A code is 10 letters and numbers starting with a letter.
- **POS:** offline is cash only (M-Pesa, card and bank are greyed out; the badge says "Cash only"); the offline code box is removed.
- **Rules:** `AGENTS.md` §10 rules 9 and 21 updated. `docs/mpesa.md`, `docs/offline-pos.md`, `PROJECT_STATE` updated.
- **Tested:** concurrency 21 of 21, with a new case 6a (a code Safaricom never reported, and a phone number: 0 sales) and case 6 now using a reported payment (1 of 20 sales takes it; the payment is linked). `tsc`, lint, source tests, build.
- **Not done:** the C2B addresses are not registered with Safaricom (`payment_callbacks`: one `c2b_register`, failed), so no typed code can be accepted yet; M-Pesa at the POS is the request. Payments are still in practice mode (`store_settings.mpesa_live` false): switching live is Nicholas's step.

## 2027-01-01 — Claude — The POS is kept for offline on the first visit after signing in

- **Why:** regression test of the POS app (Android phone, tablet, desktop) asked for by Nicholas found one fault: after signing in, the POS was not kept on the device until it was loaded a second time. A cashier who signed in, worked, and then lost the internet before any reload had no kept POS.
- **Cause:** `keepPosForOffline()` (`lib/pos-offline.ts`) waited on `navigator.serviceWorker.ready`, which answers only for a helper covering the page the tab first loaded. After sign-in that page is `/login`, outside `/admin`, so it never answered.
- **Fix:** it uses the registration that `register()` returns and waits for that helper to start. The smoke test "POS opens and builds a sale with no internet…" now goes straight from sign-in to the POS with no second load, so it guards this.
- **Tested:** reproduced on live before the fix (0 files kept after 45 s; kept after a reload). Private copy after the fix: kept on the first visit, opens offline with its products. `tsc`, lint, source tests, build.

## 2027-01-01 — Claude — A success message after every action

- **Why:** Nicholas, 2027-01-01: "Success statuses is a must" on everything, and the line after a tick read badly ("Test role can users, roles and permissions").
- **What:** one shared notice: `notify()` (`lib/notify.ts`) and `Notices` (`components/notices.tsx`, in `app/layout.tsx`): a green line at the top of the screen for 5 seconds, which also shows on the page the person lands on. Added wherever an action used to succeed silently: role added, renamed, deleted; user added; customer added; promotion added; order advanced, cancelled, delivery time saved; refund recorded; return approved, declined, requested; shift closed; suspended sale extended, released; special price saved, removed; payments live or test; payment linked, resolved; support message sent, marked solved; card description kept; keep-awake on or off; account preferences and notifications (`ActionForm done=`). Screens that already said so beside the form keep that line.
- **Wording:** a tick now says `Saved. "Users, roles and permissions" is now allowed for Test role.`
- **Rule:** new `AGENTS.md` §10 rule 22 (every action says it worked; one notice).
- **Tested:** `tsc`, lint, source tests, build; on live after release, one throwaway role added, ticked, renamed and deleted with each message read from the screen.

## 2027-01-01 — Claude — Every box tickable; the sidebar's help card removed

- **Why:** Nicholas, 2027-01-01: the Admin must be able to tick any box for any role ("leave every box tickable"), and the sidebar should hold only the menu ("remove the need help contact support button").
- **Database** (`20270101120000_every_box_tickable.sql`, applied after merge): `permissions.admin_only` and `permissions.cashier_allowed` are dropped. So that the three formerly Admin-only ticks really do something, what they open follows the tick: shop settings (`store_settings` update policy: `settings.shop`), M-Pesa switches (`payment_set_live()`, `payment_create_test_order()`: `settings.mpesa`), and the team (`admin_list_users()`, `admin_save_staff_user()`, `admin_set_user_active()`, `set_role_permission()`, `role_save()`, `role_delete()`, username guard: `settings.users`). **Kept for the Admin alone:** adding or changing an Admin (including their password and sign-in name); nobody changes their own role or their own role's ticks; there is always one active Admin.
- **App:** Team pages and the M-Pesa actions check `can()` instead of the Admin role. The developer's WhatsApp stays with the Admin role (AGENTS §10 rule 6). `components/admin/shell.tsx`: the "Need help?" card and its props are gone; Support is in everyone's menu who may report or answer, and carries the page the person was on.
- **Rule:** `AGENTS.md` §6 and §10 rules 6 and 17 updated (no locked boxes; who changes a role).
- **Tested:** private database: a Manager ticked "Users, roles and permissions" lists users, adds a role and a person, saves shop settings; is refused on an Admin (add, edit, password, deactivate), on their own role and own ticks; a cashier without the tick is refused. 20 of 20 concurrency cases. `tsc`, lint, source tests, build. Smoke tests updated.

## 2027-01-01 — Claude — Roles the Admin creates herself

- **Why:** Nicholas, 2027-01-01, from the owner's video of the system she used before: she adds a role (her example: Supplies Manager), names it and ticks what it may do. He approved the two looks (Roles list; Edit Role).
- **Database** (two migrations, applied after merge): `20270101090000_role_custom_value.sql` adds `custom` to `app_role`; `20270101090100_roles_the_admin_creates.sql` adds the `roles` table (four built-in rows and any she adds), `profiles.role_id` (kept in step with `profiles.role` by a trigger) and `role_permissions.role_id` in place of `role_permissions.role`. `has_permission()`, `permission_limit()`, `payment_pos_stk_check()` read by `role_id`. **Changed signatures:** `set_role_permission(p_role_id uuid, …)`, `admin_save_staff_user(…, p_role_id uuid, …)`, `admin_list_users()` (adds `role_id`, `role_name`). New: `role_save(p_name, p_id)`, `role_delete(p_id)`.
- **Screens:** Team, Roles is now a list (Add; Edit and Delete per role; the Admin cannot be changed; built-in roles are not deleted). `/admin/team/roles/new` and `/admin/team/roles/<id>` are Add Role and Edit Role: the name, then the ticks grouped by area with Select all; each tick still saves by itself and is recorded. A user's role is chosen from the `roles` table. `lib/team.ts` no longer lists roles in code (`TEAM_ROLES` is gone; `ROLE_NOTES`, `roleLabel(name)`, `getRoleName()` in `lib/auth.ts`). `app/admin/team/roles/role-permissions.tsx` is replaced by `[id]/role-editor.tsx`.
- **Rule:** `AGENTS.md` §10 rule 17 and §6 now describe the `roles` table.
- **Tested:** private database with every migration: add, rename, tick, give to a person, refuse deleting while in use, move the person, delete; every refusal (not Admin, Admin-only tick, cashier limit, built-in rename or delete, duplicate name, direct table write); 20 of 20 concurrency cases. Rollback-only trial on the live database: all 4 staff had the same permissions and discount limit before and after, 93 ticks carried over, nothing left behind. `tsc`, lint, source tests, build. Smoke test rewritten for the new screens (reads only).
- **Not tested before release:** the screens against the new tables (the live database has them only after the migrations are applied); checked on live straight after.

## 2027-01-01 — Claude — Admin menu laid out as in the owner's earlier system

- **Why:** Nicholas, 2027-01-01, after the owner's video of the system she uses now: she must find the same names in the same order, so she does not learn a new layout.
- **What:** `components/admin/shell.tsx`: the menu is Home, User Management (Users, Roles, Activity), Contacts (Customers, Wholesale), Products (List Products, Add Product), Sell (POS, Online Orders, Payments, Invoices, Promotions), Stock Adjustment, Reports (Reports, Suggestions), Support, Settings. A group opens and closes; the one holding the page being shown is open; a closed group carries its pages' count badge. The page being shown is the most specific match. No page, address or permission changed: each person still sees only what their ticks allow, and a cashier's menu is unchanged. Purchases, Expenses and Stock Transfers are not in the menu until they are built; Notification Templates and Print Labels were dropped by Nicholas.
- **Tested** in a private copy as Admin, Manager, Associate Manager and Cashier: each menu closed and open, links land and are marked, phone drawer. `tsc`, lint, source tests, build. Smoke tests updated to the new names.
- **Next:** roles the Admin can create (separate PR).

## 2026-12-31 — Claude — POS installs as an app with its own icon

- **Why:** Nicholas, 2026-12-31: a desktop icon and a phone icon for the POS; he approved Look A (the logo on a white square).
- **What:** `public/pos.webmanifest` ("Sparkle POS", starts at `/admin/pos`, stays inside `/admin`, opens in its own window) and four icons in `public/pos` (192, 512, a round-safe 512 and 180 for Apple), drawn from the approved logo file, whole and unchanged. `app/admin/pos/page.tsx` names them; only the POS page offers the install. `public/pos-sw.js` keeps them for offline; `middleware.ts` lets the app file through without a session check.
- **Rule:** `AGENTS.md` §10 rule 13 now names these icons.
- **Tested** in a private copy: Chrome read the app file with no errors and reported no installability errors; all five files are served; the POS opened with the connection cut at computer and phone sizes. `tsc`, lint, source tests (a new one pins the icons and the app file), build. Smoke test extended.
- **Not tested:** installing on a real iPhone or Android phone.

## 2026-12-31 — Claude — POS opens and sells with no internet

- **Why:** Nicholas, 2026-12-31, after the owner lost her connection: the POS must open and sell with no internet, show Offline and Online by itself, and send the sales when the internet returns. M-Pesa must not stop a sale. Messages must be short.
- **What:** `public/pos-sw.js`, the one service worker (`/admin` only, `GET` only), keeps the signed-in person's POS page, program files and photos for 7 days; `lib/pos-offline.ts` starts it once the product list has arrived. `app/admin/pos/terminal.tsx`: a product list that cannot be fetched means Offline (a Wi-Fi with no internet behind it counts); while offline the POS asks every 15 seconds whether the server answers and turns Online by itself; offline it takes cash, or M-Pesa with the code from the customer's message (card, bank and Suspend need a connection); each queued sale carries who took it and is sent only under that person's sign-in; if the sign-in ended meanwhile it says "Sign in to send the saved sales". Signing in or out removes the kept POS (`ActionForm forgetsPos`). Other admin pages opened offline say so and lead back to the POS. `components/live-refresh.tsx` does not re-read while offline.
- **New rule:** `AGENTS.md` §10 rule 21 (the helper only reads; one worker; short POS messages). `CONCURRENCY_DOCTRINE.md` §7.4 now allows M-Pesa by code offline. `docs/offline-pos.md` explains it all.
- **Not possible:** an M-Pesa request to the customer's phone with no internet (it travels from the shop to Safaricom over the internet). A backup hotspot keeps it working.
- **Tested** in a private copy of the app reading the live database as the test cashier, connection cut: the POS opened in a new tab and after a reload; search; a sale by M-Pesa code and one by cash were queued and receipted; another page said "No internet" and led back with the sale intact; with the server stopped but the browser "online", the POS opened Offline and turned Online 12 s after the server returned. A queued sale was made unrecordable before reconnecting: it ended as "needs attention" and nothing was recorded (no order was created on live). `tsc`, lint, source tests (a new one for the helper). A smoke test opens the POS offline on live without completing a sale.
- **Not done:** a desktop icon of its own (needs an approved square icon); signing in with no internet (not safe to promise); the shop's M-Pesa number shown large on the offline payment step (waiting for the number).

## 2026-12-31 — Claude — POS: the way of paying is chosen once, in the foot row

- **Why:** Nicholas, 2026-12-31: with Multiple Pay, M-Pesa and Cash along the foot, the sale showed M-Pesa, Cash, Card and Bank again at the payment step. One place only; and the "Current Sale" heading broke onto two lines.
- **What (computers):** `app/admin/pos/terminal.tsx`: the foot row has Multiple Pay, M-Pesa, Cash, Card and Bank, and rings the one in use; the payment step in the sale shows only what that way needs under "Paying by …" (`PaymentPanel chosenBelow`); the choices show inside the sale only for a payment in parts, where each part needs its own. "Split payment" and the bin in the heading are not shown on a computer (Multiple Pay and Cancel do those). The heading stays on one line. Phones and tablets are unchanged.
- **Tested:** `tsc`, lint, source tests; smoke test updated. Checked on live after release (a cart built and cancelled only).

## 2026-12-31 — Claude — POS: the new layout fitted to a short laptop screen

- **Why:** the layout released earlier today was looked at on live at 1280 × 640 (the owner's laptop): the search box was squeezed to a sliver by the customer chooser, the total dropped to a second row, and at the payment step the pay button was pushed out of sight.
- **What:** `app/admin/pos/terminal.tsx`: the search bar has the whole row above the sale; the customer is one short line in the sale's heading; the total sits on the buttons' row (words above the amount); at the payment step on a computer the items give their room to the payment (Cart brings them back), the payment scrolls inside the sale and the pay button stays in view.
- **Tested:** `tsc`, lint, source tests; smoke test extended (short screen: pay button in view, total on the buttons' row, search wider than 250). Checked on live after release.

## 2026-12-31 — Claude — POS laid out as the owner's earlier POS; a different person starts with an empty sale

- **Why:** Maureen (the shop's owner), 2026-12-31, by video and messages, approved "Look C": she wants the POS to work as the one she uses now. She also found that signing out as Admin and in as Associate Manager on the same computer showed the Admin's sale, and that the browser tab said "Sparkle Admin" for everyone.
- **What (computers only; phones and tablets are unchanged):** `app/admin/pos/terminal.tsx`: the title, connection and clock are one strip; the customer and the search bar sit at the top left with the Current Sale under them (always there, with its empty message, which replaces the same day's "no empty panel"); the products are on the right; one row along the foot has Discount, Suspend, Cancel (asks for a second press), Multiple Pay, M-Pesa, Cash and the total payable, with their words in full. The pay buttons open the payment step with that way of paying; Suspend stays there at the payment step. Last Receipt, Suspended and Recent Sales are a slim row above the products. `product-finder.tsx` shows its search bar in the place the POS gives it (`searchHost`).
- **A different person:** the sale kept in the browser tab now carries who built it (`by`), and is ignored for anyone else. Admin tab titles read "· Sparkle Beauty".
- **Tested:** `tsc`, lint, source tests, build. The POS cannot be opened in the private copy, so it is checked on live after release (a cart built and cleared only). Smoke tests updated.
- **Not done (asked the same day):** a sale the customer pays later with its stock held longer than 24 hours; correcting a paid sale (Admin and Manager); new roles made by the Admin.

## 2026-12-31 — Claude — Uptime check: the phone sounds when the shop stops answering

- **Why:** Nicholas, 2026-12-31, after the outage and the owner's "site can't be reached" reports: he wants to know at once, with a sound, when the shop is down, and nothing that can charge him.
- **What:** `.github/workflows/uptime.yml` runs `scripts/uptime-check.sh` every five minutes on GitHub (free on a public repository; outside Vercel and Supabase). It opens `/login` and `/shop` as a visitor (three tries), and when they do not answer sends an urgent message through ntfy.sh to a private topic (secret `NTFY_TOPIC`; optional `ALERT_EMAIL`), repeated on every run until the shop is back, then one "back" message. It signs in nowhere and changes nothing. How it works and its set-up: `docs/uptime-check.md`.
- **Tested:** the script run here against the live shop (up), against an address that does not exist (alarm sent, exit 1), the "back" message and the test alarm, all to a throwaway topic. `tsc`, lint, source tests.
- **Not tested:** the workflow on GitHub (it runs only once merged), and the sound on a real phone.
- **Not done (Nicholas):** install the ntfy app, choose a topic, add the `NTFY_TOPIC` secret, run the test alarm. Until then the check runs and fails visibly on GitHub when the shop is down, but no phone sounds.

## 2026-12-31 — Claude — Sign-in screens: no picture; soft pink with twinkling sparkles, centred on every screen

- **Why:** Nicholas, 2026-12-31: the model's picture on the sign-in screen did not look professional; keep the pink, add sparkles, centre it well on phones.
- **What:** `app/login/frame.tsx` (used by Sign In and Forgot password): the banner picture is gone; the page is a soft pink gradient with two slow glows and twelve twinkling sparkles round the edges (still for people who ask for less motion), and the white panel is centred both ways at every size. `app/globals.css`: the `.login-art` and `.login-panel` rules are deleted, `.login-glow` added.
- **Forgot password** was checked and left as it is: it opens its own page, where a customer messages the shop on WhatsApp and a team member asks the Admin (who sets a new password in Team). A reset link by email still waits for the shop's own email sending (`docs/COMPLETENESS.md`).
- **Tested:** `tsc`, lint, source tests; the private copy at 320, 360, 820 and 1366 wide: the panel has equal space left and right and above and below, nothing scrolls sideways, no picture.

## 2026-12-31 — Claude — The help form takes pictures; the Admin's help opens the form first, then WhatsApp

- **Why:** Nicholas, 2026-12-31: typing the problem again in WhatsApp wastes time; write it once in a form, with screenshots, and send.
- **What:** migration `20261231170000_support_pictures.sql` (private bucket `support`, `support_messages.pictures`, `support_send()` with `p_pictures`). `AskForm` (`app/admin/support/forms.tsx`): paste a screenshot, add pictures from the device, or take a photo (up to 4, shrunk in the browser), shown before sending. For staff it goes to the Admin, who sees the pictures in the thread. For the Admin, "Contact support" now opens Support, "Ask the developer": the same form, and Send opens WhatsApp to the developer with the words, who and where, and a link to each picture (links work seven days; `developerHelpLink()`). Rule 6 updated.
- **Tested:** `tsc`, lint, source tests; migration tried on live in a block that rolls back; smoke test opens both forms and sends nothing.
- **Apply after merge:** `20261231170000_support_pictures.sql`.
- **Not done (asked the same day, coming next):** a profile page (name, nickname, photo); a cashier's restock request for sold-out products; one picture used by several products.

## 2026-12-31 — Claude — POS: thirty rows of smaller cards, centred pages, the clock above the search, a faster receipt

- **Why:** Nicholas, 2026-12-31, after the first POS round.
- **What:** `app/admin/pos/product-finder.tsx`: a page is thirty whole rows (`ROWS`), the cards across follow the width the products have (`cardsAcross()`, measured, so the count stays whole rows when the sale panel opens), cards are smaller, and the page numbers are centred (Previous, numbers, Next, then "Showing …"); turning a page returns to its first row. `terminal.tsx`: the connection badge sits beside "Point of Sale", the date and time are centred above the search bar (`clock.tsx`, phones too), and Quick actions stay at the foot of the screen while products scroll. `completeSale()` (`app/admin/actions.ts`) no longer revalidates: that drew the whole POS page again inside the answer and kept the receipt waiting; stock is never remembered, the tables broadcast, and the POS re-reads at New Sale.
- **Also in this change:** a sold-out option is no longer shown at the POS (grid or search); the Stock filter's "Out of stock" is the one place it appears (`sellable()`). The header's search box is not shown on the POS (it has its own), and the account menu repeats View Store only where the header does not show it.
- **Also today:** the live shop was down about 45 minutes from 00:30 UTC (Supabase's services for the project stopped answering; the database had no locks and nothing left behind). Restarted the project through the management API; it came back. Cause not proven; most likely the smallest server size under the tests' load. Nicholas will buy a larger size with the domain. Until then: one thing at a time against live, and no rollback trials while a live-site run is in progress.
- **Tested:** `tsc`, lint, source tests; smoke test extended. POS looked at on live after release (cart built and cleared only). The receipt's speed was not timed on a real sale (no sale may be completed in testing).

## 2026-12-31 — Claude — Staff support: a cashier or manager reports a problem, the Admin sees and answers it

- **Why:** Nicholas approved the picture on 2026-12-31: a problem reported by staff reaches the Admin with who, when and what they were doing.
- **What:** migration `20261231150000_staff_support.sql` (tables, RLS, three functions, permissions `support.ask` and `support.answer`, broadcast triggers). `app/admin/support`: for whoever answers, Waiting and Solved tabs with each thread, a reply box, Mark as solved and "Send to developer on WhatsApp"; for everyone else, Report a problem (topic, what happened; name, role, page and time sent with it) and their own messages with the answers. "Need help? Contact support" opens it for everyone but the Admin (whose link still goes to the developer). The bell says when a problem is waiting (answerer) or answered (sender). The Admin's menu has Support. Rule 6 says where support goes.
- **Tested:** `tsc`, lint, source tests; the migration tried on live in a block that rolls back (a cashier sends, cannot solve; the Admin replies and solves; nothing left behind). Smoke test (opens the screens, sends nothing). On live after release: the screens for Admin and cashier.
- **Apply after merge:** `20261231150000_staff_support.sql`.
- **Not done:** a pop-up when a problem arrives (the bell shows it); sending a real message on live (changes data: Nicholas or his staff try it).

## 2026-12-31 — Claude — POS: no empty sale panel, the shop's search bar, a ticking clock, Quick actions, the pointing hand

- **Why:** Nicholas's POS brief of 2026-12-31.
- **What:** on a computer the Current Sale panel shows only while there is a sale (something in the cart, a customer chosen or being chosen, or a held sale brought back); otherwise the products take the whole width (`saleShown`, `app/admin/pos/terminal.tsx`). Phones are unchanged (the sale is a sheet opened from the cart bar). The POS search and Filter are the shop's short, round-ended, centred bar. `app/admin/pos/clock.tsx`: the full date in bold and the time with seconds, ticking each second with its own timer (added to the source test's timer list; `terminal.tsx` keeps only its half-minute beat for held sales). "Sale actions" is "Quick actions": round-ended buttons with pink icons. `app/globals.css`: everything that can be pressed shows the pointing hand, everywhere. Sparkle AI's ready questions wrap instead of scrolling sideways.
- **Tested:** `tsc`, lint, source tests. The POS cannot be opened in the private copy (no staff sign-in there), so it is checked on live after release, building and clearing a cart only. Smoke tests updated.
- **Not done:** the staff support chat (approved, next); downloadable reports with a designed PDF (Nicholas: later).

## 2026-12-31 — Claude — Phone header fits a 320px screen again with the Sparkle AI icon

- **Why:** the live-site test "no sideways scrolling at 320px" failed after #273: the new Sparkle AI icon made the phone header 17px too wide on the narrowest phones.
- **What:** `components/shop/header.tsx`: tighter gaps and Sign-in padding below 640px.
- **Tested:** private copy at 320px and 390px; the smoke test on live after release.

## 2026-12-31 — Claude — Shorter search bar with Sparkle AI beside it; the chat is a small window at the right

- **Why:** Nicholas: the search bar ran the width of the page; "Ask Sparkle" should be "Sparkle AI", sit beside the search (as on YouTube), and its chat should not open large on the left.
- **What:** `SearchSuggest` (shop scope) is one row of complete round ends: the box, Search, and `SparkleAiButton` (`components/shop/sparkle-ai.tsx`, with `SparkleAiProvider` in the shop layout). The desktop bar is centred and at most 48rem wide (home and the header on other pages); the Shop page's live search has the button too; phones get a round Sparkle AI icon beside the search icon. The floating button on the left is gone. The chat is 22.5rem wide at the right above the WhatsApp button; on a phone it is a sheet over the lower 82% of the screen. On-screen name is "Sparkle AI" (Settings labels and the assistant's instructions too). Rule 20 updated.
- **Tested:** `tsc`, lint, source tests; private copy on a computer and an iPhone 13 (button on home, a policy page and Shop; chat at x 1064, 360 wide; Escape closes; no sideways scroll). No typed question was sent. Smoke test rewritten; run on live after release.

## 2026-12-31 — Claude — Product page: ten rows of related products, faded stars for no reviews, nothing said twice, heart turns at once

- **Why:** Nicholas's product-page brief of 2026-12-31.
- **What:** "You May Also Like" is ten whole rows (20/30/70), closest first: same category and brand, the category, then the department (a query; `product-grid-short` is deleted). No reviews shows five faded stars and a "Be the first to review" button (to the form for a buyer, to sign-in for a visitor; only buyers may review, as before). The Delivery / Pay with / Collect lines are gone from the product page. "Ask about this product on WhatsApp" sends the product's name, price and page link, and the page has `og:image` so the link shows the photo. The information columns pack (CSS columns), so a short section beside a long one leaves no gap. The wishlist heart turns and beats the moment it is pressed (`useWishlist`, `components/shop/card-actions.tsx`), on cards and the product page; a visitor is still taken to sign in. Rule 8 updated. The name-suggestion smoke test waits for the cursor to return.
- **Tested:** `tsc`, lint, source tests; private copy on a computer and an iPhone 13 (70 and 20 related, no sideways scroll, no errors). Smoke tests updated; run on live after release.
- **Not done:** ordering or paying inside WhatsApp; the search bar and Sparkle AI (next PR).

## 2026-12-31 — Claude — Choosing a suggested product name puts the cursor back at the end of the name

- **Why:** the live-site test for the name suggestions failed: after choosing a name, typing went to the start of the box (" 400mlVaselina Lip Balm").
- **What:** `product-form.tsx` returns focus to the name box with the cursor after the chosen name.
- **Tested:** `tsc`, lint; the smoke test on live after release.

## 2026-12-31 — Claude — Add Product offers names already in the shop; Edit opens every filled section

- **Why:** Nicholas asked that typing a product name (e.g. "VASE") offers about ten names to pick from without blocking typing, and that Edit Product shows every detail the shop's product page shows.
- **What:** `suggestProductNames()` (`app/admin/actions.ts`: a plain query, no AI, `products.edit` only) and `NameSuggest` (`app/admin/products/name-suggest.tsx`) under the name box in Add and Edit Product: up to ten names, those starting with the typed letters first; choosing one fills the box; it says when the exact name already exists. In Edit, every Details section that already holds something is open on arrival (before, only "Basic" was, so benefits, how to use and important information looked missing).
- **Checked on live before the change:** for "3 Formula Serum Set" every line of the product page's four sections, its name and its lead line is in the Edit form. Live `products.details` holds only keys every family offers.
- **Tested:** `tsc`, lint, source tests; new smoke test "add product: typing a name offers names…" (types only, saves nothing), run on live after release.

## 2026-12-31 — Claude — "Sparkle AI" wording, drafts that wait, taller footer, sidebar logo and Sign Out, Admin support to the developer

- **Why:** Nicholas pressed "Draft this page with AI" and read "OpenAI is busy right now. Wait a minute and try again." The cause was the OpenAI account's limit of 50 requests a day (`ai_usage`: `429 … requests per day (RPD): Limit 50`), reported with the wrong words. He also asked for a larger footer with the columns closer, a bigger centred sidebar logo, Sign Out at the foot of the sidebar, and the Admin's Contact support to reach him on WhatsApp.
- **What:** `lib/ai-messages.ts` (`AI_BUSY`, `AI_DONE_FOR_TODAY`); `lib/openai.ts` tells the day's limit from a busy minute and never names OpenAI on screen. Card descriptions: "Draft this page" shows "Drafting 3 of 20…", leaves 4 seconds between products, waits 20 seconds and tries again (three times) on a busy minute, and stops with the plain reason on the day's limit. Footer: about three quarters of a computer screen, logo 160 px, larger text, columns in a narrower centred block. Admin sidebar: logo 76 px, centred; Sign Out at the foot for everyone (desktop and the phone drawer). Admin's "Contact support" opens the developer's WhatsApp (`lib/support.ts`) with who, role and page filled in; other staff keep the shop's number for now. Rules 6 and 20 gained a sentence each.
- **Not yet:** Sparkle AI's name and place in the shop, the search bar's size, a support chat from cashier to Admin, product-name suggestions in Add Product, and a check that Edit Product holds every detail the product page shows.
- **Tested:** `tsc`, lint, source tests; footer in the private copy on a computer (675 px of a 900 px screen) and an iPhone 13. The sidebar and the drafting wait are checked on the live site after release (the private copy cannot sign in).

## 2026-12-31 — Claude — Shop footer in one colour: charcoal grey

- **Why:** Nicholas chose look 1 of 4 from pictures: a charcoal footer, white one-colour logo keeping the original design, white and light grey text, outlined payment marks, five columns, no pink, gradients or boxes, and a small developer credit.
- **What:** `components/shop/footer.tsx` rewritten as one layout (five columns on a computer; stacked on tablets and phones); `--color-charcoal`; `public/brand/sparkle-logo-dark.svg` is now the approved vector with every fill white (same proportions as the logo). Rule 13's footer sentence, the design system and PROJECT_STATE updated. The phone footer's wave, gradient line and chevron list are gone.
- **Tests:** three smoke tests counted the Shop page's cards the instant the page loaded; a sixty-row page streams in, so on a busy moment they counted none (the live run after #267). They now wait for the first card (up to 20 s) before counting. Cold pages measured 1 to 1.6 s.
- **Also fixed:** "Draft with AI" on the new Card descriptions screen (#267) answered "Product not found": its read named a `brand` column that does not exist (the brand is `brands.name`). Found on the live site within minutes of release; nothing was saved wrongly.
- **Tested:** `tsc`, lint, source tests; private copy on a computer and an iPhone 13; the corrected read tried in the private copy against the live database.

## 2026-12-31 — Claude — Admin, Products, Card descriptions: AI drafts, staff tick and publish

- **Why:** Nicholas wants fuller, more appealing words on product cards using AI. Rule 20 keeps a person in charge of every AI text, so this is a screen for approving drafts, not a bulk rewrite.
- **What:** `/admin/products/descriptions` (permission `products.edit`; under Products, More): products outside Health and Wellness, "To check" and "Checked" views, search by name, 20 a page. "Draft with AI" for one product or the page (`draftCardLine()`: facts read from the product's record on the server, through `aiDescribeProduct()` and `runAi()`, so the switch, limits and cache apply); the draft is editable, labelled "AI draft", limited to 150 characters, and saved only by "Publish ticked" (`publishCardLines()` writes `details.short_description`). "Keep as it is" marks a product checked without changing it. Migration `20261231120000_product_words_checked.sql`: `products.words_checked_at`. Rule 20 gained a sentence. Smoke test added (presses nothing that asks the AI or saves).
- **Tested:** `tsc`, lint, source tests; migration in a rollback-only block on live. The screen needs the new column, so it was tried on the live site after the migration: see the PR.
- **Also:** two smoke tests corrected after the sixty-row change (#266) failed the live run: skincare has no page 3 at 420 a page, and a list of 112 has no page numbers. The site was right.
- **Note:** the OpenAI account still allows 50 requests a day until a payment method is added, so about 50 drafts a day for now.

## 2026-12-31 — Claude — Seven cards per row, sixty rows, sideways category rows, tighter product page

- **Why:** Nicholas: 7 cards per row on a computer so cards are not so big; 60 rows per Shop page (phones too: scrolling down is easy); categories you can scroll left and right; no white space above the buy buttons; the information sections in even columns; the product's options as small cards beside the photo that react to the mouse; a little more description on a card.
- **What:** `--cards` and `--card-gap` (`app/globals.css`) now set the row size for `product-grid` and the new `product-row`; computers 7 per row; the `desk:` variant sizes card text for the smaller card. `lib/cards.ts`: `cardsPerRow()` 2/3/7 (cookie value "7"), `cardsPerPage()` 10/9/14, `cardsPerShopPage()` 60 rows (120/180/420), `cardsPerScrollRow()`. Home: one sideways row per category (`ProductRow`, `components/shop/scroll-row.tsx`: swipe, arrows on a computer, arrow keys), from `searchShop()` (remembered), in stock only. Product page: quantity and the buttons in one row (the wishlist is a heart), option cards beside the photo (`ProductGallery options`; they lift and tilt under the mouse), information in two equal ruled columns, You May Also Like 7. `cardLine()` adds the first benefit when it says something new; three lines. Migration `20261231090000_shop_search_long_pages.sql`: `shop_search()` page cap 100 → 500, nothing else. Rule 8 updated. Smoke tests updated; a new one for the sideways row.
- **Not done:** descriptions written by AI. Rule 20 has a person approve each AI text, the OpenAI account allows 50 requests a day, and wellness wording must come from the label; asked Nicholas.
- **Tested:** `tsc`, lint, source tests; the migration in a rollback-only block on live (420 ids returned, nothing left behind); private copy on a computer and an iPhone: 7 per row, the row arrow moves one screen, product page on one screen, no sideways page scroll, no page errors. The private copy could show only 100 cards a page until the migration is applied.

## 2026-12-30 — Claude — Smoke test follows the ten-row Shop page

- **Why:** after the ten-row change (#264) the live-site run failed on "shop filters run in the database": the test still expected "Showing 1–10 of N" and the page now says "Showing 1–50". The site was right; the test was missed.
- **What:** `tests/site.spec.ts` expects 1–50 on a computer.
- **Tested:** the other 41 live tests passed on the deployed site; this one re-run after the change. Live search, typed to results on a computer: 0.8 to 2.0 s after #264 (2 to 7 s before).

## 2026-12-30 — Claude — White shop, cards without boxes, one-screen product page, ten rows, faster search

- **Why:** Nicholas chose, from pictures: a white page with no card boxes (look 2 of 4), the product page with everything on one screen (look A of 2), and ten rows per Shop page; and asked for search to be quick.
- **What:** `app/(shop)/layout.tsx` drops the blush page background. `ProductCard` has no border, background or shadow: the photo (rounded) is the card. Product page (`app/(shop)/product/[slug]/page.tsx`): three columns on a wide screen (photo, buying, information), no boxes; "Good to know" is three lines and a WhatsApp link under the buttons; key facts are one line; information sections are plain headed lists; reviews are a ruled section; `AddToCart` spacing tightened. `cardsPerShopPage()` (`lib/cards.ts`): ten rows (50, 30, 20); `ProductGrid long` and the `product-grid-long` utility. Home sections unchanged. Speed: `searchShop()` for customers goes through `rememberedShop` (`unstable_cache`, 60 s, tag `CATALOG_TAG` in `lib/catalog-tag.ts`), read with a signed-out client; `listProducts()` takes an optional client; every Admin action that revalidated a layout now also clears the tag. Rule 8 rewritten.
- **Found:** the slowness is the database, not the search: `shop_search()` runs in about 25 ms, but the instance is the smallest size (224 MB of buffers) and one request through the API took 0.4 to 7 s under a burst (the live test suite was running). Told Nicholas; a larger database size is his decision.
- **Tested:** `tsc`, lint, source tests. Private copy against the live database: Shop shows 50 cards on a computer and 20 on a phone; the product page fits one computer screen (Adora Antidandruff, Amara Cocoa Butter Lotion) and stacks on a phone with no sideways scroll; no page errors. Smoke tests updated (ten rows; product page). Live timings in the PR after deploy.

## 2026-12-30 — Claude — Ask Sparkle answers from the database first

- **Why:** Nicholas typed "Do you have wigs" on his phone and got "Sorry, I can't answer right now" twice: every typed question went to OpenAI, and the account's free allowance (50 requests a day) was used up. His instruction: the database is the source of truth; use AI only for what the database cannot answer; for "which is best" compare by sales, descriptions and the customer's need, and ask the customer a question first.
- **What:** `lib/ask.ts` (new, no imports): `askRoute()` (health, order, delivery, pay, hours, greeting, thanks), `askFollowUp()` (cheapest, dearest, more, best, compare), `askSearches()` (the words that could name a product). `askSparkle()` now answers in this order: fixed answers and Settings; the products on screen from the database (`product_sold_counts()` for sales): the cheapest, "show me others" (leaves out everything already shown), and "which is best?", which lists what each is and comes in, which sells most and which costs least, then asks `ASK_NEED`; a search of products in stock, including one word that is a shop category; and only then the AI. When the AI fails, the records answer (`askCompare()`, `askStandouts()`), or a plain "I did not find that" with what to try. Rule 20's assistant sentence updated; source test for the rules.
- **Tested:** `tsc`, lint, source tests. In a private copy with the AI switched off (as on the day's limit): wigs, "which is the best among them all?", the answer to its question, cheapest, others (no repeats), difference, body lotion for dry skin, the cheapest perfume, a brand and product, braids, an order question, a health question, an unrelated question, hello, thank you: every one answered from the records, none with "can't answer". **Not tested:** the AI paths again (allowance used up); they are unchanged apart from where they are called.

## 2026-12-30 — Claude — 61 product photos on a white and pink background (data only)

- **Why:** Nicholas chose "white centre with pink glow" from six backgrounds drawn for him, and approved putting the clean ones live.
- **What:** no code. For 61 of the 66 products that have their own photo, the product was cut out of its shop photo and placed on the background (1200 × 1200 JPEG; the pack and label are the real photo, unchanged). Each new picture is `glow-<id>.jpg` in the product's own folder in the `product-images` bucket and is now first in `products.image_urls`; the shop photo stays as the second photo, so any product can be switched back in Admin, Products. Five keep their shop photo because the cut-out was not clean: Beauty Aifasi Hair Styling Mousse, Daynee Cranberry Gummies, Daynee Flat Tummy Gummies, Lush Mega Braids, Nice & Lovely Glycerine Lotion. The cutting tool ran on Claude's side only and is not part of the site (it is AGPL).
- **Tested:** all 61 files answer on their public address; the live Shop and a product page show the new photo first and the shop photo second, on a computer and a phone.

## 2026-12-30 — Claude — Ask Sparkle answers follow-up questions

- **Why:** Nicholas asked "do you have wigs?", then "which is the best among them all?", and got the same three products again with no answer. The AI only sorted each message into a search.
- **What:** the browser now sends the ids of the products on screen; `askSparkle()` reads them again from the database (in stock only) and gives their facts to the AI (`askFacts()`: name, brand, category, price range, lengths, colours, sizes, description, benefits; a wellness product gives name and price only). New intent `about`: a reply in two or three sentences from those facts, with the products it means (`picks`) beside it; an answer that names money is not shown. `products` gained `sort` (cheapest, most expensive) and `more` ("show me others" leaves out the ones on screen). Rule 20's assistant sentence updated.
- **Tested:** `tsc`, lint, source tests. In a private copy with the real model: wigs, then "which is the best among them all?" (says what each is for), "which one is the cheapest" (names it, no price), "what is the difference between them", "show me others" (three different wigs), "thank you". **Not tested:** the last wording changes ("Here are 3 others", ask one question when the customer has not said what they want) with the model, because OpenAI's free allowance of 50 requests a day ran out during the test.
- **Found:** without a payment method the OpenAI account allows 50 requests a day in all. After that every typed question gets "can't answer right now" until the next day. Told Nicholas.

## 2026-12-30 — Claude — Report summary: "down 99.4%", not "fell -99.4%"

- **Why:** the first live summary read "Revenue fell -99.4%": the figures were sent to the AI with a minus sign, and it kept the sign after its own word.
- **What:** `summariseReport()` (`app/admin/actions.ts`) now writes each change as "up 12%" or "down 12%" before the AI sees it.
- **Tested:** `tsc`, lint, source tests. Checked live after deploy. Also confirmed live today, with the key now in Vercel: Ask Sparkle (computer and phone), the report summary and the usage record. A studio picture still answers "no credits" from OpenAI.

## 2026-12-30 — Claude — Ask Sparkle: the customer chat assistant (Look 1)

- **Why:** Nicholas approved Look 1 ("Friendly chat") of three drawn looks, and the rules put to him (products and prices only from the database, no health advice, WhatsApp always offered, labelled as AI, no orders or customer details, 10 typed questions a visitor an hour).
- **What:** `components/shop/ask-sparkle.tsx` (button bottom left on every shop page; full screen on a phone, a corner panel on a computer; Escape or X closes). The three ready questions (Delivery, How to pay, Opening hours) are answered in the browser from Settings (`askAnswer()`, `lib/store-types.ts`): no AI. A typed question goes to `askSparkle()` (`app/(shop)/actions.ts`): `aiAssistant()` (`lib/ai.ts`) only sorts it (products, delivery, pay, hours, health, other) and names what to search for; the server then shows up to three in-stock products from `searchShop()` with the card's own cart button (`QuickAdd`), or the Settings answer, or the fixed health refusal. Memory is the last six messages, sent with the question; nothing is stored. Migration `20261230040000_ai_assistant.sql`: `ai_settings.assistant_on`, visitor columns on `ai_usage`, `ai_assistant_on()`, `ai_assistant_begin()` / `ai_assistant_finish()` (service role only), one `ai_cost()` for all requests, the cache opened to the server, the Settings form's new switch. `PAY_WITH` is now one constant (product page and assistant).
- **New rule?** Rule 20 gained the assistant's sentence.
- **Shared files:** none with another open PR.
- **Tested:** `tsc`, lint, source tests; the migration in a rollback-only trial on live (10 questions then refused; another visitor still served; cache; staff requests unchanged; switched off refuses and hides). Fourteen real questions to `gpt-6-luna` with the same instructions (products, delivery, M-Pesa, location, two health questions, a greeting, an order question, an unrelated question, a trick to state a price: all sorted correctly; about 540 tokens in and 22 out each). The whole chat in a private copy of the site on a computer and an iPhone 13, with the database opening step stood in (the migration is not applied before merge): real products with prices, Add to cart, the health refusal, delivery from Settings, no sideways scroll, no page errors. **Not tested:** on the live site (no `OPENAI_API_KEY` in Vercel yet, so the button does not show). OpenAI's free tier allowed only 10 requests a minute in testing: credit on the account raises that.
- **After merge:** apply the migration (done by the ship step).

## 2026-12-30 — Claude — One AI centre: models, spending limit, cache; product descriptions and report summaries

- **Why:** Nicholas: a centralised, cost-efficient OpenAI integration with `gpt-6-luna` as the default, token saving, caching, rate limits, a configurable spending limit, usage monitoring, model choice without a redeploy; AI only where a query can't answer; dearer models only when explicitly authorised.
- **What:** `lib/ai.ts` is now the one door (`runAi()`): the database opens every request (`ai_usage_begin()`: switch, permission, hourly limit, monthly spending limit; it also names the model), a repeated question is answered from `ai_cache`, and `ai_usage_finish()` prices the request from `ai_models`. `lib/openai.ts` only talks to OpenAI (`askText()`: no reasoning tokens, brief wording, a ceiling on the reply, nothing stored at OpenAI; `studioPhoto()`). Migration `20261230030000_ai_centre.sql`: `ai_settings` (one row; saved by `ai_settings_save()`, Admin only, written to the activity log), `ai_models` (prices), `ai_cache`, cost and cache columns on `ai_usage`. Two new uses: **Write with AI** on a product's Basic description (not for Health and Wellness), and **In plain words** on Reports (made only when asked; the Admin may ask for a more detailed one, which uses the dearer model). Settings card "AI (OpenAI)": spending against the limit, use by feature, switches, models, limit. Studio pictures now go through the same door.
- **Not built, on purpose:** product recommendations stay database queries (no AI). The customer chat assistant is not built: it is customer-facing, so its look and its rules go to Nicholas first; conversation memory arrives with it.
- **New rule:** AGENTS section 10, rule 20 (one door to AI).
- **Tested:** `tsc`, lint, source tests; the migration in a rollback-only trial on live (cashier refused; manager gets the everyday model; the dearer model refused for a manager and given to the Admin; an unknown model priced as the dearest; a switched-off feature and a reached limit both refused; cache hit and expiry; settings change logged). Real requests to `gpt-6-luna` from the cloud container: three descriptions (one tried to make it claim a cure; it did not), a report summary (462 tokens in, 132 out), a wrong model name and a wrong key (both answered in plain words). **Not tested:** a real studio picture (OpenAI answers "no credits" for pictures), and the buttons on the live site until `OPENAI_API_KEY` is in Vercel.
- **After merge:** apply the migration (done by the ship step).

## 2026-12-30 — Claude — OpenAI (Responses API) on the server: studio pictures of products

- **Why:** Nicholas: integrate the OpenAI Responses API through the backend, with system instructions, rate limiting, error handling, usage monitoring and secure access to data; never expose the key. The owner wants product photos with a clean studio background.
- **What:** `lib/openai.ts` (server only; key from `OPENAI_API_KEY`; one call to `/v1/responses` with the image tool forced to edit the product's own photo; system instructions that forbid changing the pack or its label; plain-word errors; 170 s timeout). `makeStudioPhoto` (`app/admin/actions.ts`) sends only a photo already in the shop's storage, stores the result beside the original and returns it; the product changes only when the form is saved. Migration `20261230020000_ai_studio_photos.sql`: permission `products.ai_photo` (off for every role; the Admin has it), table `ai_usage` (RLS; no write policy), `ai_usage_begin()` (permission, one at a time, 30 a person an hour, 300 for the shop a day) and `ai_usage_finish()`. A sparkle button on each uploaded photo in `components/admin/photo-manager.tsx`; a usage card in Admin, Settings.
- **New rule?** No. The source test now also keeps `lib/openai.ts` and `NEXT_PUBLIC_OPENAI` out of browser code, and lists the two files that may use the Sparkles icon.
- **Tested:** `tsc`, lint, source tests; the migration in a rollback-only trial (cashier refused, second request refused while one is open, finish recorded). The key was checked against OpenAI's model list. **Not tested:** a real picture. The OpenAI account has no credit yet, and `OPENAI_API_KEY` is not yet in Vercel.
- **After merge:** apply the migration (done by the ship step). Nicholas: add credit at OpenAI, add `OPENAI_API_KEY` in Vercel (Production), redeploy.

## 2026-12-30 — Claude — Product page: compact, everything on one screen, no tabs

- **Why:** Nicholas approved the look on 2026-12-30: no large white spaces, a smaller photo, details clear enough that a customer need not call, health products explained plainly, small square photos beside the main one.
- **What (`app/(shop)/product/[slug]/page.tsx`):** three columns on a wide screen: photo (about 60% of its old size), a buying card (name, lead, price, options, buttons, up to four key facts), and "Good to know" (delivery from `deliverySummary()`, ways to pay, where to collect, "Ask about this product on WhatsApp" through `whatsappHref()` with the product's name). Below, each kind of information (`productInfo()`, unchanged) is an open card with short points; warnings stand out in amber. Reviews are their own card (`#reviews`, as order pages link). `components/shop/product-tabs.tsx` is deleted.
- **Gallery (`components/shop/product-gallery.tsx`):** moving a mouse over the photo zooms in on that spot; pointing at a small photo shows it.
- **Not done:** a turning (3D) photo needs several photos per product (23 of 1,689 have more than one); clean photo backgrounds, still to be shown as a sample. No health text was written: the cards show what the database holds.
- **Tested:** `tsc`, lint, source tests; the product-page smoke test rewritten for the cards; a private copy on a computer and a phone (a tea, a lotion with two photos, a wig with colours).

## 2026-12-30 — Claude — Signed-out visits to Admin no longer record an error

- **Why:** a status check for Nicholas found "Product list failed: Staff only" in `error_log` every five minutes since 2026-12-29. The keep-awake visit opens `/admin/products` signed out; the admin layout sent it to sign-in, but the page beside it had already asked the database, was refused, and the refusal was recorded as an error. No visitor saw anything wrong.
- **What:** `middleware.ts` sends a signed-out GET for `/admin…` to `/login?next=%2Fadmin` (the same place as before) before the page starts. Other requests are untouched, so a form posted after a session ends still gets its own message.
- **Tested:** `tsc`, lint, source tests; a private copy: signed-out `/admin`, `/admin/products`, `/admin/pos/catalog` answer 307 to sign-in, the shop and sign-in 200, a cashier's allowed and refused pages as before.

## 2026-12-30 — Claude — A real M-Pesa request at the POS (C6)

- **Why:** Nicholas: "Yes, build the real M-Pesa prompt at the POS". Until now a cashier typed the code from the customer's message, checked only for shape and reuse.
- **What:** with real M-Pesa on, the POS sends the same M-Pesa Express request as checkout and waits; the sale is recorded only after Safaricom confirms. Migration `20261230010000_pos_mpesa_request.sql` (`payment_transactions.pos_client_ref`, `payment_pos_stk_check()`, `payment_pos_stk_record()`, `pos_mpesa_status()`, and changes to `payment_stk_result()` and `pos_complete_sale()`); server actions `sendPosMpesa` and `checkPosMpesa`; the waiting panel `app/admin/pos/mpesa-request.tsx`. How it works: `docs/mpesa.md`, "At the POS". A typed code still works; practice mode is unchanged.
- **Rules kept:** only Safaricom's answer through `payment_stk_result()` makes a request usable; the browser passes only the request id; no stock in payment code; one request pays one sale (row lock, same `client_ref`, equal amount). The new timer file is in the source test's list with its reason.
- **Tested:** `tsc`, lint, source tests; the migration in a rollback-only trial on live (confirm, refuse early use, other sale, wrong amount, typed code of another sale, late receipt code, cancelled); concurrency case 15b (20 of 20 pass); the three screens in a private copy with Safaricom's answer stood in. **Not tested:** a real request, which needs real M-Pesa on (Nicholas's step).
- **After merge:** apply the migration (done by the ship step).

## 2026-12-29 — Claude — One stock count everywhere is now tested live; cashier wording

- **Why:** Nicholas: "POS sells a wig, that wig disappears in both POS and website", and use words his client understands.
- **Live stock test:** `tests/checkout.spec.ts` now keeps a cashier's POS and a visitor's shop page open, untouched, while the one test order is placed and cancelled. The POS search row for the product must show one fewer, then the original number again, and the shop page must re-read itself, all without a reload. It is the existing path (`inventory_levels_broadcast` to the `catalog` topic, `LiveRefresh`); nothing in it was changed. Passed on the live site (SPK-1291, cancelled as a test order; stock back to 10 and 10).
- **Wording:** the sales list is "My Sales" for someone who only sells (heading, Back links) and "Recent Sales" for the others, with a plain subtitle. Migration `20261229030000_close_shift_wording.sql` renames two permission labels ("Close own shift and count the cash", "See other cashiers' sales and shift closes"). The activity log says "Shift closed". `docs/COMPLETENESS.md` says POS, not till; new row J5.
- **Tested:** `tsc`, lint, source tests; the migration in a rollback-only trial; the checkout test on live.
- **After merge:** apply the migration (done by the ship step).

## 2026-12-29 — Claude — POS M-Pesa says what it really does

- **Why:** checking that payment works with real money. At the POS, an M-Pesa part with a phone number and no code showed "M-Pesa request sent… ask the customer to enter their PIN", but nothing is sent: `pos_complete_sale()` records it with an invented code (`mpesa_reference()`). With real M-Pesa on, `mpesa_reference()` already refuses, so the cashier would have been told a request was sent and then got an error.
- **What:** `app/admin/pos/terminal.tsx`. Real M-Pesa on (`store.mpesa_live`): the M-Pesa part asks only for the code from the customer's payment message, and the sale cannot be completed without it. Practice mode: the button reads "M-Pesa (practice)", the note says nothing was sent and no money is taken, and the last button reads "Record Practice M-Pesa and Complete". No database change.
- **Tested:** practice mode on a local copy as the cashier, up to the last button (not pressed); `tsc`, lint, source tests. The real-M-Pesa layout was not seen on screen, because the switch is Nicholas's.
- **Still open (C6):** a typed code is checked for its shape and for reuse, not against Safaricom. A real prompt from the POS, or matching against Safaricom's confirmations (C3), closes that.

## 2026-12-29 — Claude — The page gatekeeper runs beside the database

- **Why:** Nicholas asked for a faster first open of sign-in and POS. The browser download is small (sign-in 113 kB, POS 218 kB); the time is on the server. `middleware.ts` ran at the edge location nearest the visitor (`x-vercel-id: iad1::dub1`), and its session check and `my_permissions()` call each crossed to Ireland and back on every page. Measured signed in, from one place: a static file 45 ms, `/login` 520 ms, `/admin/pos` 560 to 1,060 ms.
- **What:** `middleware.ts` `config.runtime = "nodejs"` (stable in Next.js 15.5), so it runs in the Dublin function region next to Supabase. No check was changed or removed.
- **Tested:** build lists `/_middleware` with `runtime: nodejs`; on the local copy a signed-out `/admin/orders` goes to sign-in, `/devch` to `/devCH`, the cashier lands on `/admin/pos` and is sent back there from `/admin/orders`, `/admin/team` and `/admin`; `tsc`, lint, source tests. Timings measured again on live after merge.
- **Not done:** the full POS catalogue request (`/admin/pos/catalog`) takes about 2.4 s; it loads behind the first screen.

## 2026-12-29 — Claude — The automatic visit wakes the staff pages too

- **Why:** the 30-minute idle test after the keep-awake change: shop home 3.4 s to 1.6 s and POS usable 3.3 s to 2.0 s, but sign-in ready (2.3 s), signing in (2.1 s) and Orders (1.6 s) were no better; awake they take 0.5 to 0.9 s. The visit only opened `/` and `/login`. Nicholas approved extending it.
- **What:** migration `20261229020000_keep_awake_staff.sql` replaces `keep_awake_tick()`: it also opens `/admin`, `/admin/pos`, `/admin/orders` and `/admin/products`, with no account, so each only redirects to sign-in. Nothing is read or changed. The Settings text says so.
- **Tested:** signed-out requests to those four addresses on live answer 307 to `/login`; the migration in a rollback-only trial on the live database; `tsc`, lint, source tests.
- **After merge:** apply the migration (done by the ship step), then one more 30-minute idle test.

## 2026-12-29 — Claude — Keep the site awake, with a switch in Settings

- **Why:** a clean 30-minute idle test showed the first page after a quiet spell takes 3.4 s (0.4 s when awake). Nicholas asked for an automatic visit, with a button in Admin to remove it.
- **What:** migration `20261229010000_keep_awake.sql`: `store_settings.keep_awake` (default on), `keep_awake_tick()` and pg_cron job `keep-awake` every 5 minutes, which opens the home page and the sign-in page through `pg_net`. Public pages only; nothing is written.
- **Switch:** Settings, "Keep the site awake" (`app/admin/settings/keep-awake.tsx`, `setKeepAwake()` in `app/admin/actions.ts`; `can("settings.shop")`, and RLS lets only the Admin update `store_settings`). The change is written to the activity log by the existing settings trigger.
- **Tested:** the migration in a rollback-only trial on the live database (nothing left behind); `tsc`, lint, source tests. The switch was not pressed on live.
- **After merge:** apply the migration (done by the ship step).

## 2026-12-29 — Claude — Cashier live test no longer runs out of time

- The live-site run after #247 failed on "role cashier…": seven blocked pages each send the cashier back to the POS, which loads its product list, and the test hit its 60 s limit (and an aborted navigation). Not caused by #247.
- `tests/site.spec.ts`: this test gets 150 s; a blocked page is opened up to three times and the check polls the address until it settles; the phone check no longer waits for the network to go quiet. No check was removed.

## 2026-12-29 — Claude — Sign-in pressed too early no longer puts the password in the address bar

- **Found by** the 30-minute idle test: on a slow first load, Sign In pressed before the page's script was ready was sent by the browser itself as a GET, so the address became `/login?email=…&password=…` (kept in browser history and request logs).
- **Fix:** `method="post"` on `ActionForm` (sign-in, sign-out, preferences) and on the three other forms with a password box (`app/(shop)/account/change-password.tsx`, `app/admin/customers/[id]/online-access.tsx`, `app/admin/team/user-form.tsx`). Pressed too early, the page now just shows the form again with nothing in the address; pressed normally, nothing changes.
- **Rule for every agent:** a form that holds a password has `method="post"`. A new source test ("a form with a password never puts it in the address bar") checks it.
- **Tested:** local build with scripts switched off: submit is a POST, the address stays `/login`, the password is not in it.
- **Note:** only the shared demo password (username `am`) went into an address, from the test machine.

## 2026-12-29 — Claude — Order page matches Nicholas's reference; pink card headings with icons everywhere

- **Why:** Nicholas sent an approved reference picture for the order page, replacing the four-equal-cards layout of the entry below.
- **Order page** (`app/admin/orders/[id]/page.tsx`): row 1 Customer (customer on the left, pickup or delivery on the right) beside Next Step; row 2 Items beside Payment; Returns and Refund when present; Timeline across the bottom. Each pair is a `CardRow cols="wide"` (2:1 from 1280px; stacked below), so its cards are always the same height. Icons on the headings, the page title, the main button, Cancel Order, Open CRM profile and Print receipt; pink band on the items table heading and the Total line.
- **Every admin card heading** now has the soft pink band (`CardHeader`, `bg-brand-50/70`) and takes an optional `icon`. This changes the look of every `CardHeader` in Admin; pages other than the order page have no icons yet.
- **Dispatch form** (`order-actions.tsx`): rider and waybill share a line and the note is a placeholder box again, so Next Step is shorter. With that form open the Customer card beside it still has spare room.
- **Rule 19** in AGENTS.md section 10 rewritten to this reference.
- **Tested:** local build as Admin at 1440, 820 and 390 wide on the payment test, a packed order, a dispatched order, a POS sale, a suspended sale, a customer, Dashboard, Reports and Inventory: rows equal in height, no sideways scroll, no page errors.

## 2026-12-28 — Claude — One card layout: order page rebuilt, POS sale and suspended sale follow

- **Why:** Nicholas asked for the order page to be balanced (his sketch: progress on top, four equal cards, full-width items) and for one card standard across Admin.
- **New shared pieces** (`components/ui.tsx`): `CardRow` (equal widths, equal heights in a row, one per row on phones), `CardBody`, `CardFooter` (actions at the card's bottom edge). `CardHeader` now has one height everywhere (`min-h-14`, title centred) — this touches every admin card header by a pixel or two.
- **Order page** (`app/admin/orders/[id]/page.tsx`): Order Progress across the top (four stages side by side on every screen; on phones the times are in Full history), then Customer Details, Fulfilment Details, Payment Details and Order Actions as a `CardRow` (Order Actions comes first on phones), then Order Items full width with the totals at the right, then Returns and Refund when present. `OrderActions` puts its fields two across where the card is wide enough (container query) and its buttons at the bottom; the note has a visible label now. No function, permission or action changed.
- **POS sale and suspended sale pages** use the same shape: a `CardRow` (Customer and Payment / Customer and History), then the items full width.
- **Not changed, on purpose:** Dashboard, Reports, Suggestions and Promotions (their grid rows already stretch to equal heights), the customer page (a long list beside tools), Team and Settings (list beside a form).
- **New rule:** AGENTS.md section 10, rule 19.
- **Tested:** local build as Admin at 1440, 820 and 390 wide on five pages (a payment test, a packed order with the dispatch form, a dispatched order, a POS sale, a suspended sale): cards in each row measure the same height, no sideways scroll, no page errors.

## 2026-12-28 — Claude — Order page: the timeline lies across, under the total

- **Why:** Nicholas found the order page's eight-step timeline in the narrow right column too long, and chose from a picture a four-step timeline across the page under Items and Total.
- **What:** `OrderTimeline` has an `across` mode (`components/order-timeline.tsx`), used by the admin order page only: four stages (Order received, Being prepared, On the way, Delivered; for store pickup Ready for pickup and Collected), side by side from tablets up and stacked on phones. A stage only groups statuses: the order still moves through every status with the same buttons, and the later statuses inside a stage show as small lines under it ("Packed 28 Oct, 11:00"). Notes and the complete record are under "Full history". Cancelled orders and POS sales keep the plain list of what happened.
- **Layout** (`app/admin/orders/[id]/page.tsx`): on a computer the Timeline card sits in the left column under Items; the right column holds Next step, Returns, Refund and Payment. On phones and tablets it comes last, after Next step.
- **Not changed:** the customer's tracking and order pages (they keep their own stages), and test orders (same timeline as any order, at Nicholas's choice).
- **Tested:** local build as Admin at 1440 and 390 wide on a payment test (pickup, first stage) and a packed delivery order (second stage, Full history opened): no sideways scroll, no page errors.

## 2026-12-28 — Claude — Team live test looks at the visible table

- **Why:** the live-site check after PR #242 failed on the Team test (and it had been flaky all evening): `page.locator("table")` sometimes matched four tables, three of them hidden ones the page holds while it is still arriving. Not caused by #242.
- **What:** the check now looks at the visible table (`tests/site.spec.ts`). Nothing else changed.

## 2026-12-28 — Claude — M-Pesa KES 1 test passed; Enter sends the test

- **The real-money test works.** Nicholas ran the KES 1 test from Admin, Payments: test order SPK-1278 was paid with a real M-Pesa code and settled by Safaricom's confirmation (checked in `orders`, `payments` and `order_events`: `is_test` true, paid, both events). The "wrong credentials" answer of 2026-12-21 is gone. Checkout is still in demo: switching it live is Nicholas's step. `docs/COMPLETENESS.md` C2 is now Partial.
- **Enter sends the test** (`app/admin/payments/payment-tools.tsx`): the phone box and button are a form (`keepValues`), so Enter does what the button does, under the same conditions.
- **Not tested by pressing:** Enter with a full number sends a real prompt to a phone, so it was checked only with a number too short to send (nothing happens, as with the button).

## 2026-12-28 — Claude — The POS's first screen comes with the page

- **Why:** after the last change a first open on a new device still took about 2.5 s on live: the page opened, then asked for the first screen. Nicholas asked for it to be quicker.
- **What:** the POS page starts `loadPosFirst()` itself and sends the result in the same answer as the page, without holding the page back (a promise prop read with `use()` inside `Suspense`, `FirstScreen` in `terminal.tsx`). A device that already keeps the list says so with the cookie `sparkle-pos-kept` (the person's id only, path `/admin/pos`, 12 hours, set by `writeCatalog()`), and then the page does no extra work, so later opens are as fast as before. If the cookie is there but the kept list is gone, the POS asks `/admin/pos/catalog?first=1` as before.
- **Tested:** local build, three fresh browsers as the cashier: first open usable in about 1.9 s (about 3 s before on the same machine), second open 1.06 s (unchanged), item added on the first screen kept when the whole list arrives, cookie set, no page errors.

## 2026-12-28 — Claude — The POS's first open on a new device shows Frequently Sold first

- **Why:** Nicholas asked for the first open to be fast too. A device with no kept list waited for all 3,602 options (3 to 11 s on live) before showing anything.
- **What:** `/admin/pos/catalog?first=1` (`loadPosFirst()` in `catalog-data.ts`) answers with the first screen only: the Frequently Sold options with their stock, prices and tax, the categories and the customers. The POS asks for it and for the whole list at the same time, shows whichever arrives first, and the whole list replaces the first screen (`PosCatalog.partial`). While partial, the chip says "Loading all products…", and search and "View all products" say the rest is still loading instead of "No products found". Only the whole list is kept on the device. Same tables and functions as the whole list; prices and stock are still confirmed by `posQuote` and `pos_complete_sale`. No polling.
- **Tested:** local build, three fresh browsers as the cashier: Frequently Sold usable about 1 to 1.5 s before the whole list; an item added and "View all products" opened on the first screen are still right after the whole list arrives (3,602 options, cart kept); no page errors. Live timings are in the PR's follow-up.

## 2026-12-28 — Claude — Live tests allow for the POS's first open

- **Why:** the live-site check failed twice on POS tests that pass when run again. A browser that has never opened the POS waits 3 to 11 seconds for the product list (measured on live), and the test allowed 5. The cashier test's next page was sometimes aborted while the POS was still loading.
- **What:** `tests/site.spec.ts` waits up to 30 seconds for "Frequently Sold" on first open, and tries a blocked page once more if the first try is aborted. No check removed. The first open itself is still slow: making the list smaller is the real fix and is not done.

## 2026-12-28 — Claude — Suspended Sales history fits beside its preview

- **Why:** the live-site check after PR #237 failed on "admin lists open a preview drawer beside the list on a desktop": the history table was 14px too wide at 1366 wide. Not caused by #237: a suspended sale of KES 2,091 expired and became the first row, and its wider total pushed the table over. (Two other tests failed in that run and passed when run again.)
- **What:** beside the preview drawer the "Ended" date may wrap onto two lines (`app/admin/pos/suspended/page.tsx`).
- **Tested:** local build at 1366 wide with the drawer open: overflow 0 (was 14 on live).

## 2026-12-28 — Claude — Orders show one status, led by the payment; "Paid" is green

- **Why:** Nicholas found two status columns unnecessary and did not understand "New". From pictures he chose one Payment column and the soft green "Paid" (look 2 of 4).
- **What:** `OrderState` (`components/ui.tsx`) is an order's one status in the team's lists: `PaymentBadge`, then a short grey note of what the shop still has to do (`stageNote()` in `lib/format.ts`; nothing for a finished order). A cancelled order that was never paid shows "Cancelled" alone. Used in the Orders table, its phone rows and the preview drawer. `PaymentMark` (added earlier today) is deleted.
- **"Paid" is green everywhere the team sees it:** `PaymentBadge` shows a pale green pill with a Safaricom-green tick (new colours `paid`, `paid-bg`, `paid-fg` in `app/globals.css`); the others are "Not paid yet", "Payment failed", "Money returned", "Part returned". POS sales pages use it too. **Use `PaymentBadge` for a payment status on a team screen; don't make another green.**
- **Plainer order words** (`STATUS_META`, so everywhere, the customer's account and order timeline included): "New" is now "To prepare", "Processing" is "Being prepared", "Ready" is "Ready to send", "Dispatched" and "Out for delivery" are "On the way". The Orders tile and filter say "To prepare".
- **Not changed:** `PAYMENT_STATUS_META` (reports, invoices and the customer's order page still say "Awaiting payment").
- **Tested:** local build as Admin at 1440 and 390 wide with the preview drawer open: no sideways scroll, no page errors.

## 2026-12-28 — Claude — Orders list: Order and Payment are two columns

- **Why:** Nicholas found the two pills side by side under one "Status" heading confusing ("Completed" "Paid"). He chose the two-column look from a picture.
- **What:** the Orders table has an **Order** column (the status pill: where the order is) and a **Payment** column (`PaymentMark` in `components/ui.tsx`: an icon and plain words, "Paid", "Not paid yet", "Payment failed", "Money returned", "Part returned"). Phone rows and the preview drawer show the same mark beside the pill. The first column's heading is now "Number". **Use `PaymentMark` wherever a payment status sits next to an order status**, so the two never look alike; `PaymentBadge` stays for places that show the payment alone.
- **Not changed:** the order status words (`STATUS_META`) and the payment words in reports, invoices and the customer's pages.
- **Tested:** local build as Admin at 1440 and 390 wide, with the preview drawer open: no sideways scroll, no page errors.

## 2026-12-28 — Claude — The POS opens at once; totals no longer fade

- **Why:** Nicholas: "Opening POS…" takes forever, and totals look faded while they update. Measured on live: 3 to 8 seconds every time the POS is opened, waiting for the whole list (3,602 options, 1.9 MB).
- **POS opens from the device** (`app/admin/pos/catalog-cache.ts`, IndexedDB, per person, at most 12 hours old, without customers): the POS shows the list it last had on that device straight away and says "Updating stock…" until the fresh list from the database replaces it, as it always did. It is only the first picture: `posQuote` still confirms price and stock on every change to a sale, payment still waits for that, and `pos_complete_sale` checks again. No polling added. The first visit on a device still waits for the list.
- **The list itself loads faster** (`catalog-data.ts`): every read is asked for at once instead of in three rounds.
- **No fading:** the POS total and the shop cart's line totals, subtotal and VAT show at full strength while the server confirms them (they already showed the price-list figure). In the POS, "Confirming prices and stock…" now shows only on the payment step, where it explains why Pay is not ready yet.
- **Tested:** local build as the Associate Manager: first visit 6.2 s, every later visit usable in about 1.1 s with the fresh list arriving behind it; a sale started on the kept list is still there after the refresh; the customer chooser fills when the fresh list arrives; no page errors.

## 2026-12-28 — Claude — Sign-in picture shows the whole head; one "Sign In"; the cashier's menu grows with the ticks

- **Sign-in picture** (Nicholas: "that woman head is cut"): the banner is now placed by `.login-art` in `app/globals.css`. The page takes the banner's own pink and the picture's edges fade into it, so the model's whole head shows with room above it: a band above the panel on phones and tablets, beside the panel (mirrored) on a wide screen. The fade also keeps the banner's lettering out of the mirrored view. The slow drift is gone.
- **One "Sign In":** the large title above the form repeated the button and is removed; the page's heading is now the line "Access your Sparkle Beauty and Cosmetics account".
- **Cashier's menu** (`components/admin/shell.tsx`): Point of Sale, Suspended Sales, My Sales, Close Shift, then **any other page the Admin ticks for the role in Team, by itself** (the same `ROUTES`/`allowedPath` every menu reads), then support and Sign Out. The POS frame is now for anyone whose start page is the POS (`homeFor(perms) === "/admin/pos"`), not only for someone with no other page. On a phone the bottom menu gets "More" when there are such extra pages.
- **Tested:** local build at 1600, 2560, 1024 and 390 wide (no sideways scroll); cashier's menu and POS check as before. **Not tested:** ticking an extra permission for the cashier on live (that would change a real role); the menu logic is the one the Manager and Associate Manager menus already use.

## 2026-12-28 — Claude — The phone walk through Admin gets three minutes

- **What:** the smoke test "admin pages have no sideways scrolling on a phone" opens fifteen pages and takes about 45 of its 60 seconds on a warm site. In the live-site check after #232 the pages were cold after the deploy and it ran out of time twice, on a different page each time. It now has its own limit of three minutes (`test.setTimeout`). Nothing is skipped and every page is still checked.
- **Tested:** the full live suite after #232: 41 passed; this test alone twice: 43 s and 41 s.

## 2026-12-28 — Claude — POS in the approved look; "Close Shift" replaces "End of Day" (rule 17 wording changed)

- **Wording (every agent):** screens now say **"Close Shift"**, not "End of Day" (Nicholas: the words cashiers use). AGENTS §10 rule 17's wording sentence is changed; the menu, the page, `CONCURRENCY_DOCTRINE.md`, PROJECT_STATE and COMPLETENESS follow. The route stays `/admin/pos/close`; no database name changes.
- **POS products area** (`app/admin/pos/product-finder.tsx`): big search with one Filter button, a tile per main category, and **Frequently Sold** as the default view: the cashier's own best sellers of the last 90 days (cancelled and test orders left out), then the shop's (`pos_best_sellers()`), in stock only, at most 12. It replaces the Quick Picks, Recent, Fast-Moving and Low Stock tabs; `UX_NAVIGATION_DOCTRINE.md` §33 is updated to say so (low stock is still a filter). "View all products" lists the catalogue a page at a time. Cards are upright: photo, name, option, price, stock, Add.
- **Sale actions** (`app/admin/pos/terminal.tsx`): Add Customer, Apply Discount (`pos.discount`), Suspend Sale (`pos.suspend`) and Last Receipt come from one list, `saleActions`: beside the products on a computer, inside the sale sheet on a phone or tablet, never both. Clear sale is the bin in the sale's header. On a computer a walk-in sale shows one line instead of the customer chooser until Add Customer is pressed.
- **Cashier's frame** (`components/admin/shell.tsx`): the sidebar shows the person's name and role, POS, My Sales, Close Shift and Sign Out. `usePosOnly()` (`components/admin/perms.tsx`) tells a page the menu already has My Sales, so the POS shows "Recent Sales" only to the others.
- **Not changed:** every sale, price, stock, payment, suspend and offline rule and function; the two-step payment with its existing methods. No barcode scanning, wishlist, locations or new permissions. No migration.
- **Tested:** local build as cashier and manager at 1600, 1280, 1024, 768 and 390 wide: no sideways scroll, no page errors; category tile, search and Enter to add, Add Customer, Proceed to Payment and back, Clear sale; the cashier sees no discount or suspend. Nothing was paid, suspended or saved. Smoke tests updated.
- **Note:** on the demo data Frequently Sold holds four products, because most of the demo sales history is of products no longer on sale. It fills as real sales come in.

## 2026-12-28 — Claude — Sign-in screen in the approved look

- **What:** `/login` is rebuilt to the look Nicholas approved: the shop's own banner picture across the screen (`app/login/frame.tsx`; mirrored from tablets up so the model sits beside the panel and the banner's lettering stays off screen), a white panel with the logo, show or hide password, Remember me, Forgot password and Back to Shop. Still one sign-in: no role choice, no account creation; the account decides where the person lands.
- **Remember me** (`lib/supabase/session.ts`): ticked keeps the session cookie; unticked sets the marker cookie `sparkle-session-only`, and the three places that write the session cookie (`lib/supabase/server.ts`, `middleware.ts`, `lib/supabase/client.ts`) leave out its lifetime, so the browser forgets it on closing. **A new place that writes the Supabase session cookie must pass its options through `sessionCookie()`.**
- **Forgot password** (`/login/forgot`): a customer messages the shop on WhatsApp (the one number), a team member asks the Admin. A reset link by email still waits for an email service (H3, now Partial).
- **Back to Shop** returns a shopper to the shop page they came from, as they left it; otherwise the home page.
- **Tested:** local build at 1600, 2560, 1024 and 390 wide (no sideways scroll); sign-in ticked (cookie lasts 400 days) and unticked (session cookie, still so after a reload and a token renewal by the browser); show/hide; Back to Shop. Smoke test added.
- **Not tested:** closing a real browser to see the session end.

## 2026-12-28 — Claude — The logo is now a true vector (rule 13 changed)

- **What:** `public/brand/sparkle-logo.svg` was one picture inside an SVG with a white background, so it showed a white box on any coloured background and went soft when enlarged. Nicholas asked for a trace and approved it on 2026-12-27. The file is now 33 outline shapes in three flat colours (measured from the picture) with a transparent background; `sparkle-logo.png` (PDF, DOCX) is drawn from it at 1466 × 1073, also transparent.
- **Rule 13 (AGENTS section 10) now names this file as the approved logo.** Same proportions, so no screen changed its code. The footer's `sparkle-logo-dark.svg` is unchanged.
- **Tested:** laid over the supplied picture, 99.8% of pixels match (the rest are edge softness). Checked on the shop header, Admin, an invoice, a receipt and the PDF invoice.

## 2026-12-28 — Claude — Buttons follow the role's permissions; cashier Quick Picks

- **What:** every action in Admin is now shown only to a person whose permissions allow it (the database already refused the rest). Orders: next step and delivery fields need `orders.fulfil`, Cancel needs `orders.cancel`, return decisions `orders.returns`. Stock buttons `inventory.adjust`. Products: Add, Edit, Bulk photos need `products.edit` (`/admin/products/new` and `/photos` are in `ROUTES`; the edit page redirects without it); a saved option's price is locked without `products.price`, with a note. Promotions: Create needs `promotions.manage` (`/admin/promotions/new` in `ROUTES`). Customers: New Customer, online access and KRA PIN follow `customers.lookup`/`customers.manage`; special prices `wholesale.manage`. Payments: matching needs `payments.match`; the M-Pesa switch and tests `settings.mpesa`. Settings: the shop form `settings.shop`.
- **Removed two role-name checks** (`profile.role === "admin"` in Payments and Settings) in favour of `can()`, as rule 17 requires.
- **Cashier:** the POS subtitle no longer mentions discounts without `pos.discount`. Quick Picks and Fast-Moving come from `pos_best_sellers()` (migration `20261228230000`; a ranking only), so a cashier sees the shop's best sellers, not only their own sales.
- **Tested:** a local build signed in as each of the four roles on an open order, a completed order, Products, a product's edit page, Inventory, Promotions, Customers, a customer, Payments, Settings and Wholesale: each button present or absent as its permission says, no page errors. `pos_best_sellers()` on live in a block that rolls back (cashier gets the ranking; customer and signed-out refused). Role smoke tests extended.
- **Open:** the owner's review of the default ticks (H6).

## 2026-12-28 — Claude — Cash refunds and End of Day never overlap (J4)

- Migration `20261228210000_refund_shift_lock.sql`: `refund_order` takes the refunding person's shift lock (shared) and stamps the refund when recorded.
- New case 13b in `scripts/concurrency/run.py` (40 cash refunds during 5 End of Day saves). Without the fix it failed 3 runs of 3; with it, 19 of 19 at 20 and 100.
- `docs/COMPLETENESS.md` J4 is Done.

## 2026-12-28 — Claude — Concurrency doctrine, a 20/100/500-cashier test, and the gaps it found closed

- **Why:** Nicholas asked for a permanent doctrine for many people working at once (20, 100, 500 cashiers with managers and online customers), an audit, a test with at least 20 simultaneous cashiers, and enforcement for all future work.
- **New rule for every agent:** `CONCURRENCY_DOCTRINE.md` (root), listed in `AGENTS.md` sections 1, 2 and 7, and **section 10 rule 18**. The PR template has a Concurrency review.
- **The test** (`scripts/concurrency/`): a private Postgres built from every migration; N people call the real functions at the same instant, each on their own connection as their own user. It never touches the live database. CI job `concurrency` runs it with 20 on every PR.
- **What it found on `main`** (20 at once): one M-Pesa code accepted on 11 POS sales; one suspended sale sold 5 times; a suspended sale sold while being released; a double-sent sale or checkout recorded once (correct) but 19 replies were a database error instead of "already recorded". Never wrong before the fix: the last unit (1 sale), ten left (10 sales), Safaricom confirming twice (paid once), 20 payments for one order (1 applied, 19 flagged).
- **What changed:** migration `20261228190000_concurrency_guards.sql` (see `docs/PROJECT_STATE.md` 74). POS: one reference per sale, reused for a second tap, a retry and the offline queue (before, a retry after a dropped connection made a new reference and could record the sale twice); the cart is re-confirmed when the live connection returns. `LiveRefresh`: at most one re-read every few seconds per screen, with jitter; background tabs wait; one catch-up re-read after a reconnect.
- **Result after the fix:** 18 of 18 with 20, 100 and 500 at once. 500 cashiers ringing 10 sales each: 5,000 sales, none lost or doubled (different products: 9 s on the test machine; all the same product, the worst case: 34 s).
- **Tested on live:** the migration in a block that rolls back (sale, same sale again, no reference refused, End of Day, suspended sale recovered twice refused, stock adjustment). Not tested on live: load (a write test on the live database was not permitted), and live-update speed.
- **Open:** `docs/COMPLETENESS.md` J2 to J4. Two findings recorded in Known issues (price lists not in a migration; Windows line endings in some stored functions).
- **For the next agent:** a new function that writes money or stock needs its own case in `scripts/concurrency/run.py`. A new file with `setInterval` must be justified in the source test's list.

## 2026-12-28 — Claude — Role smoke tests allow for a menu badge

- The new role tests failed for the Manager and Associate Manager only because "Orders" is named "Orders 1" when an order is waiting. The tests now accept a badge count after the label. No app change.

## 2026-12-28 — Claude — Order rules made fast again after the roles switch-over

- **Why:** after the switch-over the live checks took 18 minutes instead of 4 and six timed out. The new read rule on `orders` called `has_permission()` inside a sub-select that also used a column, so Postgres ran it for every row, and every table that hangs off an order ran it again.
- **What:** migration `20261228170000_fast_order_rules.sql`. Same access for every role (row counts identical before and after for Admin, Manager, Associate Manager, Cashier and a customer); reading all seven tables went from about 600 ms to about 10 ms.
- **For the next agent:** in a policy, keep a permission check on its own inside `(select public.has_permission('<key>'))`, never in the same sub-select as a column of the row.

## 2026-12-28 — Claude — Roles switched on: four roles, access by permission everywhere

- **What:** migration `20261228150000_roles_switch_over.sql` (PROJECT_STATE 72) and the app side: `lib/permissions.ts` (page → permission, `allowedPath`, `homeFor`), `getPermissions()` / `can()` in `lib/auth.ts`, `useCan()` in `components/admin/perms.tsx`; the middleware turns a signed-in person away from pages their role may not open; sign-in lands each role on its own start page; menu, bottom bar, header search and alerts show only what the role may use; someone who only sells gets a POS-only frame (POS, My Sales, Suspended, End of Day). POS hides Discount and Suspend without the permission. Team's role list is the four roles.
- **New rule:** AGENTS.md section 10 rule 17 and section 6's access rules.
- **Accounts:** the demo `staff` account becomes a cashier. Demo accounts `mn` (Manager) and `am` (Associate Manager) are created through `admin_save_staff_user` after the migration (data, not a migration).
- **Left:** hiding the remaining buttons a role may not use (Known issues); the owner's review of the default ticks.
- **Migration:** apply straight after merge, then create `mn` and `am`.

## 2026-12-28 — Claude — Public demo sign-in removed

- **Why:** `/login` let anyone become the Admin or the cashier with one click (audit, 2026-12-27). Nicholas added the GitHub secret `DEMO_PASSWORD`, so the checks no longer need the buttons.
- **What:** the three demo buttons, `demoSignIn`, `DEMO_ACCOUNTS` and the checkout's "Continue as Grace Achieng (demo)" are deleted. Every sign-in is the one form with a password. `tests/sign-in.ts` needs `DEMO_PASSWORD` and fails clearly without it. The app no longer reads `DEMO_PASSWORD`.
- **For other agents:** to run `npm run test:site` yourself, set `DEMO_PASSWORD` in your shell; never commit it. Don't add a sign-in shortcut again.
- **Still to do:** the test accounts share one password until the domain is bought (Nicholas's decision); real people get their own then.
## 2026-12-28 — Claude — Live checks say why a sign-in failed

- The live-site check failed after PR #220 with no readable reason. Playwright's `github` reporter is added in CI, so failures appear as annotations on the check, and `tests/sign-in.ts` fails at once with a plain message when the form refuses the password.

## 2026-12-28 — Claude — The Team module (Users, Roles and Permissions, Activity and Audit Logs)

- **What:** `/admin/team` (Users), `/admin/team/roles`, `/admin/team/activity` (the Activity page, moved from `/admin/activity`), admins only, one "Team" menu item. Team left Settings (`staff-users.tsx` deleted). Shared pieces: `lib/team.ts`, `components/admin/team-tabs.tsx`. A chosen person or role is a `?user=` / `?role=` in the address: beside the list on a wide screen, alone with a back link on a phone or tablet. Ticks save one at a time through `setRolePermission` → `set_role_permission()`.
- **Words (Nicholas, 2026-12-28):** the team does not say "till". Screens say "POS", "POS sale", "End of Day" and "Save Cash Count"; code names (`close_till`, `till_closes`) are unchanged. Use these words in new screens.
- **Not yet:** the role list in the user form is still Admin or Staff, and the ticks do not control access until the switch-over (next PR), which also gives each role its own menu and puts a cashier straight into POS.
- **Migration:** `20261228110000_team_users.sql`, apply after merge.

## 2026-12-28 — Claude — Roles step 1b: the permission table and the one check

- **What:** migration `20261228090000_role_permissions.sql`: `permissions`, `role_permissions`, `has_permission()`, `permission_limit()`, `my_permissions()`, `set_role_permission()`. The Admin always has everything and is not stored. Defaults are proposals for the owner (Nicholas: "do as you recommend, she will later decide"): Manager everything grantable except discounts; Associate Manager without cancel, refund, prices, wholesale and promotion changes, reports, banner content and audit logs; Cashier only sell, close own till and find or add a customer. Discounts are off for every role and carry no assumed percentage.
- **Nothing is switched over yet:** no policy, function, page or menu calls `has_permission()`. `is_admin()` still decides everything, and the one `staff` account is unchanged. The switch-over (and moving `staff` to `cashier`) is the next step and needs every `is_admin()` policy and function reviewed.
- **For the next agent:** new access checks use `has_permission('<key>')`, never a role name. A rule for section 10 is added when the switch-over lands.
- **Migration:** apply after merge.

## 2026-12-28 — Claude — Roles step 1a: the three new role names

- **Why:** the owner confirmed four internal roles (Admin, Manager, Associate Manager, Cashier), one per person, access set per role; Nicholas approved building with recommended defaults.
- **What:** migration `20261228080000_app_role_values.sql` adds the three names to `app_role`. Nothing uses them yet; the permission tables follow in the next PR (an enum value cannot be used in the transaction that adds it).
- **Migration:** apply after merge.

## 2026-12-27 — Claude — Sign in by username; "Team"; first half of closing the public demo sign-in

- **Why:** the audit for the roles work found that `/login` lets anyone sign in as the Admin or the cashier with one click. Nicholas approved closing it (Step 0) and asked for usernames (`admin`, `cashier`, later `mn` and `am`) sharing one password until the domain is bought, and for "Work Users" to be called "Team".
- **What:** migration `20261227200000_profile_usernames.sql`. `/login` now leads with one form, "Username or email" and password; the demo buttons sit below it for now. Smoke tests sign in through `tests/sign-in.ts`: with `DEMO_PASSWORD` set (a GitHub secret) they use the form, otherwise the buttons. "Work Users" is "Team".
- **Still open (blocking):** the demo buttons and `demoSignIn` are removed as soon as Nicholas adds the GitHub secret `DEMO_PASSWORD` (the same value as in Vercel). The shared password is never in the repo.
- **Roles plan** (four roles, permission table, Team module) is approved in outline; nothing of it is built yet.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-27 — Claude — Smoke test waits for the admin menu's slide before measuring width

- **Why:** after #215 the live-site check failed, then was flaky, on the POS test ("page is wider than the screen"). Cause: the test shrinks a 1366px window to 390px, and the Admin content's `transition-[padding]` (`components/admin/shell.tsx`) takes 150 ms to slide the menu's space away; measured in that moment the page is too wide. Real phones never resize from desktop, and the till itself was not at fault.
- **What:** `noSidewaysScroll()` in `tests/site.spec.ts` re-measures for up to 2 s before failing and names the element that sticks out. A page that stays too wide still fails. No app code changed.
- **Tested:** see the PR.

## 2026-12-27 — Claude — Cash notes at the till; /devCH link fixes

- **Why:** Nicholas asked for the cash buttons to be the notes 50, 100, 200, 500 and 1,000, and reported the `/devCH` link as broken.
- **What:** the till's cash buttons are Exact and the five notes; a note adds to the cash received (500 then 100 gives 600). `/devCH` worked only with that exact spelling and, signed out, returned to Admin after sign-in: `middleware.ts` now sends `/devch` in any spelling to `/devCH`, and `requireStaff(next)` returns to the page that asked.
- **Tested:** see the PR.

## 2026-12-27 — Claude — A simpler till: no scanner, quick cash amounts, less clutter

- **Why:** Nicholas asked for a simple, seamless till, and to drop the scanner for good: Sparkle finds products by search alone.
- **What** (`app/admin/pos/terminal.tsx`, `product-finder.tsx`): the scan button and scan wording are gone (a typed code plus Enter still adds the product). Cash shows Exact and the next round amounts, so most cash sales need no typing. The row of eight shortcut buttons under the products is replaced by one line naming F2 to F7, which still work; Reprint and Resend (they did the same thing) are one Last Receipt button in the empty sale panel. On phones the description is gone, the connection pill sits beside the title, and Category and Brand moved into one Filters button beside the search box, so four products show before scrolling instead of two. The payment buttons no longer clip "M-Pesa" on laptops.
- **Not changed:** how a sale is priced, paid, recorded or printed.
- **Decision recorded** in `docs/PROJECT_STATE.md`. Smoke test updated.
- **Tested:** see the PR.

## 2026-12-27 — Claude — Staff audit trail shown in Admin (gap F4 closed)

- **Why:** `activity_log` recorded who cancelled, refunded, sold, adjusted stock and so on, but no screen showed it.
- **What:** new page `/admin/activity` (Activity, in the menu for admins only): who, when, what, in plain words, with views for Orders, Money, Products and Stock, People and Settings; rows link to the record. Wording is `describeActivity()` in `lib/activity.ts`; a new action gets its wording there. Cancellations of automatic test orders are left out. Migration `20261227180000_settings_audit.sql` records shop-settings changes, the one action that was not logged.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-27 — Claude — Lost M-Pesa confirmations settle by themselves (gap C5 closed)

- **Why:** a paid order whose Safaricom callback was lost stayed unpaid until an admin opened Admin → Payments.
- **What:** migration `20261227150000_mpesa_sweep.sql` and route `app/api/pay/sweep/route.ts`. Every minute the database checks for prompts waiting over a minute; only then it calls the route with a one-time ticket, and the route asks Safaricom (`verifyStk`) and records the answer through `payment_stk_result()`. No new secret and no new payment path: rule 9 is unchanged.
- **Remember:** `site_url()` in the database holds the site address; update it in a migration at the domain change.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-27 — Claude — End-of-day till close (gap F3 closed)

- **Why:** Nicholas chose F3 next: nothing compared the cash in the drawer with the cash sales.
- **What:** migration `20261227120000_till_closes.sql` (`till_closes`, `till_summary()`, `close_till()`). New page `/admin/pos/close` (Close Till, opened from Recent Sales): the cashier's sales since their last close by method, a form for the float and the counted cash that shows short, over or matched as they type, and Past closes (admins see every cashier). A difference needs a note. Cash refunds the cashier recorded come off the expected cash.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-27 — Claude — Customer returns (gap D6 closed)

- **Why:** Nicholas chose D6 next: a customer had no way to ask for a return, and staff no record of one.
- **What:** migration `20261227090000_return_requests.sql` (`return_requests`, `request_return()`, `decide_return()`, a trigger that closes the return when its refund is recorded). Customer order page: a Returns panel on a delivered, paid order (items, units, reason; `return-request.tsx`, action `requestReturn`), showing each request's status and the shop's reply. Admin order page: a Returns card with Approve and Decline (`return-decision.tsx`, action `decideReturn`); an approved return opens the Refund card already filled in with the units and the reason. Every staff member gets a bell notification that opens the order. `/devCH` Health now counts returns waiting for a decision. Labels: `RETURN_STATUS_META` in `lib/format.ts`.
- **Not decided here:** no return window or non-returnable list is enforced, because Sparkle has not confirmed them (gap B4); staff decide each request.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-26 — Claude — Rider or courier and proof of delivery (gap D5 closed)

- **Why:** Nicholas chose D5 next: when a customer says an order never arrived, there was nothing to check.
- **What:** migration `20261226170000_delivery_proof.sql` (four `orders` columns, `set_delivery_details()`, two checks in `advance_order_as()`). Admin order page: "Dispatch Order" asks for the rider or courier (prefilled with the courier the customer chose) and an optional waybill number; "Mark as Delivered" asks who received or collected it. Both order pages (admin and customer) show who carried it and who received it, with the time. A fully refunded order's history on the customer's page is listed plainly, like a cancelled one.
- **Tracker:** D5 Done. New "Do last:" line in `docs/COMPLETENESS.md` (read by `prioritise()`): Nicholas asked for error alerts (I5) to be the last thing in the list.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-26 — Claude — Error alerts (gap I5, partly closed)

- **Why:** go-live blocker I5: nobody was told when the live site failed. Nicholas asked for the alerts by email.
- **What:** migration `20261226150000_error_log.sql` (`error_log`, `error_record()`, server only). `instrumentation.ts` reports every server error, and `/api/health` reports a failed database check, through `reportError()` (`lib/alerts.ts`): recorded always, emailed through Resend when `RESEND_API_KEY` and `ALERT_EMAIL` are set in Vercel, at most once an hour per failure. `/devCH` shows server errors in the last 24 hours and whether email is set up. `.env.example` lists the new names.
- **Left:** Nicholas creates the Resend account and adds the two Vercel variables; then one test error proves the email. I5 stays Partial until then.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-26 — Claude — Refunds and part refunds (gap C8 closed)

- **Why:** go-live blocker C8 in `docs/COMPLETENESS.md`: money returned after an order left the shop had no record.
- **What:** migration `20261226120000_order_refunds.sql` (table `order_refunds`, function `refund_order()`, admins only; several credit notes per order). Admin order page: a Refund card for admins on dispatched, delivered or completed paid orders (`app/admin/orders/[id]/refund-form.tsx`, action `refundOrder`): units per line, put back in stock or not, the delivery fee, how the money went back (an M-Pesa refund needs its code), and why. The Payment card lists refunds. `loadSalesBetween()` leaves out fully refunded orders and takes part refunds off totals and lines, so every figure follows. `OrderTimeline` lists a fully refunded order plainly, like a cancelled one. The system records refunds; it does not send money (staff send it, then record it).
- **Also:** `/devCH` wording ("1 blocker", shorter "Waiting on" title). C8 is Done in the tracker.
- **Follow-up:** the quantity box in the Refund card took the whole row on a phone and squeezed the product name; it is now a fixed 80px.
- **Migration:** apply after merge.
- **Tested:** see the PR.

## 2026-12-26 — Claude — /devCH fits one screen

- **Why:** Nicholas asked that everything that can be closed by default is, so the page isn't long.
- **What:** Health now, Build queue, Waiting on people and Done are each a `CollapsibleCard`, closed by default, with a short title, the count in its summary line and a badge (titles shortened in a follow-up so they fit one line on a phone). Readiness and "Do this next" stay open at the top.
- **Tested:** see the PR.

## 2026-12-26 — Claude — /devCH shows what to do next, in priority order

- **Why:** Nicholas wants to open the page and see readiness, the one change to make next (highlighted), and finished work moving to the bottom, updating by itself.
- **What:** `/devCH` now shows two bars (complete, and go-live blockers closed), a glowing "Do this next" card, the numbered build queue, what waits on a decision, then Done (closed by default). The order comes from `prioritise()` in `lib/completeness.ts`: buildable items first, go-live blockers before others, bigger before smaller. The page re-reads itself every 20 seconds while showing (`app/devCH/auto-refresh.tsx`), so a deploy that closes a gap appears without a reload. `docs/COMPLETENESS.md` is unchanged.
- **Tested:** see the PR.

## 2026-12-26 — Claude — Completeness tracker and /devCH

- **Why:** Nicholas wants one list of what is done and what remains from order to cash, ticked off gap by gap, and a small health and completeness page.
- **What:** `docs/COMPLETENESS.md` (54 items in 9 sections, each with side, size, status, whether it blocks go-live, who it waits on and the next step; first score 58%). `/devCH` (staff sign-in, not indexed) reads that file through `lib/completeness.ts` and adds six live read-only health checks. `next.config.ts` ships the file with the page. A source test checks the file reads cleanly.
- **New shared rule:** AGENTS §10 rule 16: a PR that closes or changes a gap updates its row in `docs/COMPLETENESS.md` in the same PR.
- **Tested:** see the PR.

## 2026-12-26 — Claude — "and" instead of "&" everywhere

- **Why:** Nicholas asked for the word, not the sign (the heading font's "&" reads oddly).
- **What:** the shop's name is written "Sparkle Beauty and Cosmetics" in every screen, PDF and DOCX, and every label that had "&" now says "and" (e.g. "Stock and Restock", "Returns and Refund Policy", "Terms and Conditions", "Hair and Wigs"); the smoke tests follow. Data, after merge: `store_settings.name` and the category "Health and Wellness". Brand and product names that contain "&" (e.g. Dark & Lovely) are not changed, and invoices already issued keep the name they were issued with.
- **Tested:** see the PR.

## 2026-12-26 — Claude — Admin tabs, filters and search no longer hang

- **Why:** the live-site check kept failing on "admin suggestions…": tapping a tab did nothing. Measured on live: 25–40% of same-page switches in Admin (tabs, stat tiles, page numbers; search 1 in 8) left the old view on screen for good.
- **Cause:** a fault in the React bundled with Next.js 15.5.31, not our code (details in `docs/PROJECT_STATE.md`, Known issues). Found by logging inside Next and React in a local build: all page data arrives, React is left "suspended" and is never told to continue. It showed up now because every product got a photo on 2026-12-25, so pages are bigger and arrive in more pieces.
- **What:** `components/admin/nav-nudge.tsx`, mounted in `components/admin/shell.tsx`: for 10 s after any click or key it re-renders nothing every 250 ms, which makes React look again. No page changed.
- **Tested:** local production build, signed in as the demo admin: before 0–1 of 8 switches worked, after 6 of 6 on Suggestions (tab, stat tile), Orders, Products (tab, page 2), Customers, Reports, Inventory, and 8 of 8 for typing in the Products and Orders search. After deploy: the same on live (see the PR).
- **Left:** upgrade Next.js and remove `NavNudge` (Known issues).

## 2026-12-25 — Claude — POS top row fits a phone again

- **Why:** the live-site check failed after #198 on "POS: cards add…": the page was 3px wider than a 390px phone (25px at 360px). Cause: the New Sale / Recent / Suspended row, wider since the font change (#196); it had passed by a pixel until then.
- **What:** `app/admin/pos/terminal.tsx`: the two link icons in that row hide below 420px (was 359px). The smoke test now also checks 360px.
- **Tested:** see the PR.

## 2026-12-25 — Claude — Sales Report PDF: room for the wider font

- **Why:** Cantarell is wider than the old PDF font, so on the live report "Unique customers" touched its icon and percentages ran into amounts in the category and bar lists.
- **What:** `lib/report-pdf.tsx`: the category legend is 8.5pt with a 76pt amount column, the bar rows have a 100pt amount column, and a key-figure label longer than 14 letters is 7.2pt. Widths were set from the font's own measurements.
- **Tested:** Sales Report PDF downloaded from the live site after deploy and page 1 viewed.

## 2026-12-25 — Claude — PDF invoices and reports use the new fonts

- **Why:** Nicholas asked for the PDFs to match the screens.
- **What:** `lib/invoice-pdf.tsx` and `lib/report-pdf.tsx` register "Text" (Cantarell Regular and Bold; 600 maps to Bold) and "Display" (Universalis ADF Std Bold) from `public/fonts` (`cantarell-latin-400.woff`, `cantarell-latin-700.woff`, `universalis-adf-std-bold.woff`). What was weight 800 (document number, totals, report title, key figures) and the report's card and section titles are now Display. The four Plus Jakarta Sans files are deleted. AGENTS §10 rule 15 updated.
- **Not changed:** the invoice's serif shop name and script slogan (they match the invoice page), and the receipt and its PDF (Inter).
- **Tested:** a PDF made with `@react-pdf/renderer` from the three font files embeds UniversalisADFStd-Bold, Cantarell-Regular and Cantarell-Bold (`pdffonts`). After deploy: an invoice PDF and a Sales Report PDF downloaded from the live site and their fonts listed (see the PR).

## 2026-12-25 — Claude — New fonts across the whole system: Universalis ADF Std Bold and Cantarell

- **Why:** Nicholas chose them after comparing eight options on mockups of the shop, Admin, POS and checkout.
- **What:** `lib/fonts.ts` loads Cantarell (400, 700; `next/font/google`) and Universalis ADF Std Bold (`app/fonts/UniversalisADFStd-Bold.woff2`, converted from the Debian `fonts-adf-universalis` package; GPL with the font exception, licence text beside it). `app/globals.css` sets `--font-sans` and `--font-display` and one rule that gives `h1`, `h2` and any text of 22px and up (titles, prices, dashboard figures) the display font with normal letter-spacing. `app/layout.tsx` and `app/global-error.tsx` use `fonts`. Plus Jakarta Sans is no longer loaded for screens.
- **New rule:** AGENTS §10 rule 15, with a source test.
- **Design system:** its typography section asks for one font family "ideally"; Nicholas's choice is a heading font plus a text font. Recorded there.
- **Not changed:** the invoice and receipt documents keep their own heading and signature fonts (`components/invoice-document.tsx`, `components/receipt-document.tsx`), though their plain text follows the new text font; PDF invoices and reports still use Plus Jakarta Sans (`public/fonts`, `lib/invoice-pdf.tsx`, `lib/report-pdf.tsx`); the logo and the hero banner's script are images.
- **Tested:** local build on 390px, 360px and 1440px: home, shop, product, cart, delivery and sign-in have no sideways scroll and no clipped heading or button; body text reports Cantarell and headings the display font. Smoke tests listed in the PR. Admin and POS were checked on the live site after deploy (demo sign-in does not work locally).

## 2026-12-25 — Claude — Checkout is as wide as the rest of the shop

- **Why:** Nicholas asked for it after the `max-w-6xl` wrapper was reported (AGENTS §10 rule 8).
- **What:** `app/(shop)/checkout/wizard.tsx` no longer wraps the page in `max-w-6xl`, so the heading, steps and cards line up with the header and footer; the order summary column is 400px, the same as the cart's. The Known issue in PROJECT_STATE is removed.
- **Tested:** local build at 1440px: the heading starts at the page edge (36px, was 144px), no sideways scroll on computer or phone; steps 1 and 2 viewed; "add to cart, then the cart leads to checkout" passes. The order-placing checkout test can't sign in locally and runs in the live-site check.

## 2026-12-25 — Claude — Home, cart and checkout: less white space, nothing said twice

- **Why:** the same clean-up Nicholas approved for the product page, now on the other shop pages; he approved the before/after pictures.
- **Home:** the "Fast Delivery" tile is gone (the top bar says it) and the other three sit in one row; "Popular Now" shows whole rows only, from the new `cardsPerRow()` (`lib/cards.ts`), so with fewer best sellers than one row the section is not shown; smaller gaps between sections.
- **Cart:** removed the "Review your items…" line, the Countrywide Delivery / Secure Checkout / Customer Support box and the second "Back to Shopping" link. The free-delivery progress bar stays.
- **Checkout:** removed "Complete your order in a few simple steps." and the three icons under the total.
- **Every shop page:** `main` no longer leaves a tall empty band above the footer on phones (`app/(shop)/layout.tsx`).
- **Found, not changed:** `app/(shop)/checkout/wizard.tsx` wraps the page in `max-w-6xl`, against AGENTS §10 rule 8; noted in PROJECT_STATE Known issues for Nicholas.
- **Tested:** local build, before/after screenshots of home, shop, cart and checkout on phone and computer; home, shop, cart and delivery smoke tests pass.

## 2026-12-25 — Claude — Product page: two cards per row on phones, less white space, nothing said twice

- **Why:** Nicholas: strictly 2 cards per row on a phone (3 on an iPad, 5 on a computer), small consistent gaps, and no repetition (the delivery sentence is already in the top bar). He approved the before/after pictures.
- **"You May Also Like"** is now a full-width row of the shop's own `ProductCard` in `product-grid` with the new `product-grid-short` utility (`app/globals.css`): five cards are loaded and whole rows shown (4 on a phone, 3 on a tablet, 5 on a computer). `ProductMiniCard` is deleted. AGENTS §10 rule 8 names the utility.
- **Removed from the product page:** the Delivery / Free Pickup box, "No reviews yet" under the name (the Reviews section says it), and the Size / SKU / Brand box unless it has more than a size (hair options keep it; SKU and the brand badge are gone from it). The shop footer no longer repeats the delivery sentence. Delivery details stay in the top bar, the Delivery and Contact pages and checkout.
- **Spacing:** smaller gaps between the page's blocks and smaller benefit boxes. The page is about a sixth shorter on a phone and a quarter shorter on a computer.
- **Tested:** local build on phone, tablet and computer sizes: cards per row 2 / 3 / 5 and visible cards 4 / 3 / 5; product-page, cart and WhatsApp/delivery smoke tests pass.

## 2026-12-25 — Claude — Search suggestions leave out sold-out products

- **Why:** the gap left by the sold-out change: the shop search box's drop-down could still name a sold-out product (its page then answered "not found").
- **What:** in the shop, `loadIndex()` (`components/search-suggest.tsx`) reads stock with `get_variant_stock` and keeps only products with an option in stock. If stock can't be read it suggests no products (categories and brands still work). Admin search is unchanged and still finds sold-out products. AGENTS §10 rule 14 now names the suggestions.
- **Limit:** the list is loaded once per browser tab, so a product that sells out while the tab is open stays suggested until reload; its page answers "not found".
- **Tested:** new smoke test "search suggestions leave out a sold-out product": answers the browser's stock request as if one product were sold out (nothing is changed in the database) and checks it is no longer suggested while another still is.

## 2026-12-25 — Claude — Benefits, how to use and safety information on every product page

- **Why:** Nicholas asked for benefits, ingredients, directions and warnings on every product.
- **Data, not a migration, and no code change beyond a comment:** every visible product (1,689) now has `how_to_use` and `details.important_info`; 1,428 more have three `benefits` (1,487 in all); 178 more have `ingredients`. Only empty fields were filled; text staff had entered is untouched.
- **What the text is:** general guidance per kind of product (`productType()`), not label facts. `ingredients` lists only what the product's own name states ("Named on the product: Shea butter. See the pack for the full list of ingredients."); no full ingredient list was invented. `details.label_claims` is empty everywhere.
- **Health & Wellness (56 products):** no benefits were written (a benefit there is a health claim). They carry "use as directed on the pack", standard supplement precautions in `details.warnings`, and a pointer to the pack. Skin-lightening and medicated creams (42) carry "use only as a doctor or pharmacist advises" and a caution, with no benefits.
- **Next:** staff replace this with the label's own wording per product in Admin → Products → Edit → step 3.
- **Tested:** the update in a rolled-back block on the live database, then applied; four live product pages opened (lotion, braid, supplement, medicated cream) and each section read.

## 2026-12-25 — Claude — A line about every product, "In stock" on cards, sold-out products hidden from customers

- **Why:** Nicholas: every product needs an engaging description; cards should fit their contents and show "In stock"; a sold-out product is for Admin to see, never customers.
- **Cards:** `ProductCard` shows one line about the product (`cardLine()`: `details.short_description`, else the first benefit, else how the description starts), then the price, then "In stock". "Out of stock" is gone from cards because a sold-out product is never on one.
- **Sold out is hidden (new rule, AGENTS §10 rule 14):** `searchShop()` now always asks `shop_search()` for in-stock only (staff search passes `withSoldOut`), and `inStockOnly()` (`lib/catalog.ts`) drops sold-out options and products on Home, Shop and the product page (a product with nothing in stock answers "not found"). The shop's "Availability: In stock" filter is removed, since everything shown is in stock. Admin Products, Inventory and POS are unchanged and still show sold-out items.
- **Descriptions (data, not a migration):** the 1,623 visible products without a description got `products.description` and `details.short_description`, written per kind of product (`productType()`) with the product's name. They are general copy, not label facts. Health & Wellness products (22) and skin-lightening or medicated creams (42) get neutral copy that points to the pack; no benefits, ingredients, directions or warnings were invented. Those fields stay empty until staff enter them from the label in Admin → Products → Edit → step 3, which already has them (extra ones for Health & Wellness).
- **Not covered:** the header's search suggestions can still name a sold-out product; opening it answers "not found".
- **Tested:** `shop_search()` on the live database inside a rolled-back block: a product found while in stock, not found by customers once its stock is 0, still found with `p_in_stock := false`. Description update tested in a rolled-back block, then applied (0 visible products without a description). Local build: ten smoke tests on Home, Shop, search, filters, product page and cart pass; cards viewed on phone and desktop.

## 2026-12-25 — Claude — A tablet's first page holds whole rows too

- **Why:** after PR #188, a first visit from an iPad that calls itself a Mac sometimes kept 10 cards in rows of 3 (2 of 8 tries on the live site): fetching the page again after the screen reports its row size did not always take effect.
- **What:** in its 3-per-row state the `product-grid` utility hides a tenth card. The next page is made for 9 and starts with that product, so nothing is skipped. The only product grids are paged (`ProductGrid` on Home and Shop).
- **Tested:** local build and the live site, an emulated iPad with a Mac user agent, both ways up, repeated: 9 cards, 3 per row, on the first page and the next; phone and desktop unchanged.

## 2026-12-25 — Claude — Tablets 3 per row and phones 2 per row, either way up

- **Why:** Nicholas: "make ipad landscape show 3 per row too. Strictly mobile phone 2 columns." An iPad on its side is as wide as a laptop, so width alone showed it 5 per row; a phone on its side showed 3.
- **What:** new `product-grid` utility (`app/globals.css`), used by `ProductGrid` and the shop loading skeleton: 2 per row under 640 px or on a short touch screen (a phone on its side); 3 per row from 640 px; 5 per row from 1024 px only with a mouse or trackpad. `GridColumns` (`components/shop/grid-columns.tsx`, in the shop layout) stores the row size in the `grid-cols` cookie (`lib/grid.ts`) and `cardsPerPage()` reads it, so an iPad (which calls itself a Mac) gets 9 cards, in whole rows; the page is fetched again once when the first guess was for a different row size.
- **Rule:** AGENTS §10 rule 8 now says product grids use `product-grid`, and that it holds whichever way the device is held.
- **Limits:** an iPad used with a trackpad counts as a desktop (5 per row). A touch-only screen 1024 px or wider counts as a tablet.
- **Tested:** local build, emulated iPhone 13 (upright and on its side: 2 per row, 10 cards), iPad gen 7 and iPad Pro 11 (upright and on their side: 3 per row, 9 cards), 1440 px desktop (5 per row, 10 cards); smoke test updated.

## 2026-12-25 — Claude — Stock photos for products without their own photo

- **Why:** Nicholas asked for every product to show with a photo, and allowed Unsplash photos where a product has none (2026-12-25). This replaces the 2026-12-14 decision that no stock photo stands in for a product.
- **Data (not a migration; `products.image_urls` only):** the 1,623 visible products with no photo each got one Unsplash photo of their kind (`productType()`: lotion, fragrance, braiding hair, nails…), 416 different photos, dealt in name order so neighbours differ. Photos were found through the Unsplash API (key saved as a network secret on Nicholas's cloud environment, never in the repo), filtered by description and, for hair, nails, accessories, soaps, supplements and a few more, picked by eye. Products with their own photo were not touched; hidden products were not touched.
- **These are not photos of the products.** Braiding hair has only 17 fitting photos for 307 products, so they repeat. Staff replace a stock photo by adding the real one.
- **Code:** `isStockPhoto()` (`lib/images.ts`). `addProductPhotos()` drops a product's stock photo when its own photos are added. The home page's category tiles prefer a product's own photo over a stock one. The drawn "Photo coming soon" tile stays for a product with no photo at all (e.g. one added later).
- **Tested:** the update inside a rolled-back block on the live database (0 visible products without a photo, 1,623 stock photos; nothing left behind). Contact sheets of the chosen photos viewed. Smoke test replaced: "every product card has a photo…".

## 2026-12-25 — Claude — Phones show two product cards per row

- **Why:** Nicholas asked for two card columns on phones and three on tablets (ESPR's store as the reference).
- **What:** `ProductGrid` and the shop loading skeleton are 2 per row under 640 px, 3 per row from 640 px and 5 per row from 1024 px (unchanged). `cardsPerPage()` now gives phones 10 cards (5 whole rows), tablets 9, desktops 10. AGENTS §10 rule 8 is updated to say so.
- **Tested:** local build: iPhone 13 shows 10 cards, 2 per row; 820 px wide shows 3 per row; 1440 px shows 5 per row; no sideways scroll. Smoke test updated.

## 2026-12-25 — Claude — Discount badges, placeholder previous prices and stock

- **Why:** Nicholas asked for every product card to show a previous price struck through beside the price and a discount badge on the photo (ESPR's store as the reference look), with every product in stock. Real pricing comes at the custom-domain launch; until then he asked for random previous prices in a market range.
- **What:** `discountPercent()` (`lib/format.ts`) is the one place the percentage is worked out. `ProductCard` shows a "-24%" badge at the top left of the photo and the previous price struck through; the product page shows the same badge beside its price. Both show only when the previous price is above the price.
- **Data (migration `20261225090000_placeholder_previous_prices_and_stock.sql`):** every retail `product_prices.compare_at_amount` that was empty gets a placeholder 10–30% above-the-price figure, picked from the option's id and rounded up to a shelf figure. `amount` (what customers pay) and wholesale prices are untouched. The 9 options of visible products with no stock get the same 10 units of demo stock as the rest, each with a `stock_movements` row.
- **These previous prices are not real.** They are recorded under Known issues in `docs/PROJECT_STATE.md` and must be replaced or cleared when the real price list is loaded. Because every product now has one, the Offers page (`/shop?offers=1`) lists everything.
- **Tested:** the migration inside a rolled-back block on the live database (0 retail prices left without a previous price, discounts 10–50%, the 50% being four items priced under KES 20; 0 wholesale prices touched; 0 visible options out of stock; 9 movements; nothing left behind). Local build at 1440 and 390 px with previous prices simulated: 10 of 10 cards show the badge and the struck price, no sideways scroll; product page viewed. New smoke test "every product card shows a previous price…".

## 2026-12-22 — Claude — The approved Sparkle logo everywhere

- **Why:** Nicholas supplied `Sparkle_Beauty_Approved_Logo.svg` as the single approved primary logo and asked for it everywhere the full-colour logo is shown, unchanged.
- **What:** `public/brand/sparkle-logo.svg` is now that file, byte for byte; it replaces the 2026-10-30 vector redraw. Every screen already read that path (`<Logo />`: shop header, login, admin sidebar and drawer, POS, error screens, hero; plain `<img>`: invoice, receipt, report print), so they all show it at its own 1466 × 1073 proportions. PDF and DOCX files can't embed an SVG: they use `public/brand/sparkle-logo.png`, the same picture at exactly half size, which replaces `sparkle-logo-invoice.png` (deleted). Logo boxes in the PDFs and DOCX were widened to the new proportions.
- **About the file:** it is a picture inside an SVG, not vector curves: 1.2 MB, with an off-white (not transparent) background and margins of its own. The background shows as a faint box where the page is not white (e.g. the login page).
- **Not changed:** the navy footer keeps `sparkle-logo-dark.svg` until Nicholas supplies the approved black-and-white logo. The favicon and phone icon (the mark only) are untouched.
- **New rule:** AGENTS §10 rule 13, with a source test that checks the file's hash and that no other logo file is used.
- **Tested:** local build at 1440 and 390 px: shop home, footer, login, admin, POS, invoice, reports, account all load the file at ratio 1.366 with no filter and no sideways scroll; invoice and report PDFs and DOCX downloaded and the PDFs viewed.

## 2026-12-22 — Claude — Settings: Work Users above Save Settings on phones

- **Why:** Nicholas asked for it.
- **What:** below `xl` the two Settings columns dissolve (`display: contents`) into one ordered list: shop sections, Work Users, Save Settings, then Price Lists and Storefront. The Save bar is now beside the form rather than inside it; its button submits the form through `form="store-settings"`. Desktop is unchanged.
- **Tested:** local build at 1440, 1024, 390 and 320 px: order, no sideways scroll, the form posts the same fields, an empty required field still blocks the save and reopens the editor. The smoke test checks the order. Nothing was saved.

## 2026-12-22 — Claude — Settings page revamp

- **Why:** Nicholas: the Settings page was one long form; make it a compact workspace with sections that open when needed, without changing any setting, permission or save logic.
- **What:** `/admin/settings` starts with six shortcut cards (`shortcuts.tsx`) that jump to a section and open it. Shop Details is a summary (name, hours, address, landmark, WhatsApp, email, phone lines) until Edit. Delivery Pricing, Tax and KRA, Channels & Links, Price Lists, Announcement Bar and Homepage Banner are closed `CollapsibleCard`s. Work Users are compact rows; adding or editing one opens the shared `Sheet`. Desktops show two columns.
- **Unchanged:** every field keeps its name and `saveStoreSettings`, `saveStaffUser`, `setUserActive`, `saveAnnouncements` and `saveHeroBanner` are untouched. Shop details, phones, delivery, tax and links are still one form with one "Save Settings"; closed sections stay in the form, so typed values are kept and posted. The map and social links moved from Shop details into Channels & Links; phone numbers moved into Shop Details.
- **Still separate saves:** Announcement Bar and Homepage Banner keep their own Save buttons inside their sections, because they save to other tables through other actions.
- **Shared piece:** `CollapsibleCard` takes an optional `id` and `icon`.
- **Tests:** new smoke test "admin settings: a summary first…".
- **Tested:** local build against the live database at 1440, 390 and 320 px, closed and with everything open: no sideways scroll, no errors; the form posts the same 19 field names as before; shortcuts open sections; typed values survive closing; an empty required field reopens the editor. Nothing was saved, so the save actions themselves were not exercised.

## 2026-12-22 — Claude — Suggestions page revamp

- **Why:** Nicholas: the Suggestions page was too long and repetitive; make it an actionable workspace on phones and desktops, with no change to the rules, data or actions.
- **What:** `/admin/insights` now has a one-line "How it works" note, four count cards (out of stock, running low, sales opportunities, customer insights), tabs (`?view=` all, stock, sales, customers) and three sections: Stock & Restock, Sales Opportunities, Customer Insights. The All view shows the top 3 of each section (4 stock cards on desktops) with "View all"; a section's own view shows up to 30. Desktops use two columns.
- **Card:** `SuggestionCard` (`components/ui.tsx`) is rebuilt: product photo or icon, title, status badge, one insight, one recommendation, one figure, one action. The repeated "Suggestion · …" heading is gone. The customer page's suggestion uses the same card.
- **Rules:** unchanged in `lib/insights.ts`; they now return their wording in parts (`Advice`) instead of one sentence. One ordering change, asked for: out-of-stock items come first (fastest sellers first), then predicted run-outs, then other low stock. The page no longer caps stock at 6 and customers at 4; the views do that.
- **Actions:** all need a click. Record delivery (the same `RestockButton`, now a filled button here), Create promotion, Open profile, and links to the matching report.
- **Tests:** new smoke test "admin suggestions: three sections…".
- **Tested:** local build against the live database at 1440, 390 and 320 px: all four views, no sideways scroll, no errors. Tab and View all clicks could not be tested locally (clicked links don't navigate in my local setup on any admin page), so they were checked on the live site after the deploy.

## 2026-12-22 — Claude — Reports: the PDF is a designed A4 report

- **Why:** Nicholas approved a design direction for the report PDF: a professional A4 business report, not the admin page exported.
- **What:** `lib/report-pdf.tsx` is rebuilt. Every page has a branded header (logo, name, slogan) and footer (generated date, prepared by, page number), the only decorated parts. Page 1 is the executive page: title, period, five KPI cards with their change on the period before, the charts two to a row (revenue over time, category donut with its total, channels, payment methods), the top products table and the summary. The tables behind the charts follow under "Detailed breakdown" (page 2 on the Overview). Text is 8 pt or larger. The other report tabs use the same layout with their own charts and tables.
- **Same data:** the PDF still only lays out the page's `ReportDoc`. Two fields were added to it in `lib/report.ts`: `days` (length of the period) and `preparedBy` (the signed-in staff member's name). Chart notes are printed with their tables.
- **New file:** `lib/report-pdf-icons.ts`, the drawing data of the Lucide icons the Reports page uses, because the PDF library can't use lucide-react's components.
- **Tests:** the reports smoke test downloads the PDF; a source test checks the PDF and DOCX read no sales themselves.
- **Tested:** local build against the live database: PDFs for all six tabs, 7, 30 and 90 days, today (no sales) and a channel filter, opened and read page by page; the Overview's figures compared with the page's text. Not tested: a real printer.
## 2026-12-22 — Claude — Invoices: CSV export

- **Why:** Nicholas asked for the CSV button from his invoice mockup.
- **What:** the invoice page (admin and customer) has a CSV button beside Print, DOCX and PDF. `invoiceCsv()` in `lib/invoices.ts` makes it from the page's own `InvoiceBundle`: one header line, one row per invoice line, the invoice's details and totals repeated on each row, stored numbers as numbers, no totals row. Words (document type, customer, statuses) come from `invoiceView()`. Made in the browser; file name `INV-…_Sparkle.csv`.
- **Rule:** AGENTS §10 rule 12 now names `invoiceCsv()`. The source test checks a known invoice's CSV row, and the smoke test checks the download on live.

## 2026-12-22 — Claude — Invoice preview drawer uses the shared invoice view

- **Why:** Nicholas asked for the Invoices list's preview drawer to use the same source as the invoice page, print, PDF and DOCX. It read the invoice row itself and showed a credit note's amounts with a minus sign, which the document doesn't.
- **What:** `app/admin/invoices/invoice-preview.tsx` now lays out `invoiceView()`. It gets the invoice's `InvoiceBundle` from a new staff-only server action, `previewInvoice()` (`app/admin/invoices/actions.ts`), which calls the same `loadInvoice()` as the invoice page. The drawer now also shows the issue date, payment status and payment details, and the document's own totals rows.
- **Rule:** AGENTS §10 rule 12 and its source test now name the drawer too.
- **Tested:** local build against the live database: the drawer for an invoice, a 21-line invoice and a credit note against each one's full page; Escape, Back and switching rows. tsc, lint and source tests pass.

## 2026-12-22 — Claude — Fix the new invoice smoke test

- **Why:** after the invoice change merged, the post-deploy run failed on its new test only: it clicked the first invoice link, which is the phone row's link and is hidden on a desktop. The site was fine.
- **What:** the test now reads that link's address and opens it. Passed against live before merging.

## 2026-12-22 — Claude — Invoices: one source for the page, print, PDF and DOCX

- **Why:** Nicholas asked for strict parity: the same invoice must show the same number, customer, order, date, items, quantities, prices, subtotal, VAT, total and payment / eTIMS status in every format, with nothing recalculated per format.
- **What:** `invoiceView()` in `lib/invoices.ts` turns the one `InvoiceBundle` into everything an invoice says, already written out as text. `components/invoice-document.tsx`, `lib/invoice-pdf.tsx` and the new `lib/invoice-docx.ts` only lay that out. Before, the page and the PDF each formatted and summed for themselves (they agreed, but nothing made them).
- **New:** a DOCX export, and a Print button that prints the invoice alone on A4 (`.invoice-print` in `app/globals.css`). The actions are now Print, DOCX, PDF; "View PDF" (open in a new tab to print) is replaced by Print.
- **Phone layout:** each line now also shows its discount and VAT title, so it carries the same fields as the table.
- **New rule:** AGENTS §10 rule 12. A source test checks that no format file reads the invoice or does arithmetic, and a smoke test downloads the PDF and DOCX.
- **Tested:** local build against the live database on five real documents (VAT-inclusive with delivery, VAT-exclusive, 21 lines with split payment, a credit note, and an order's invoice plus credit note on the customer page): every text on the desktop page is also in the PDF, the DOCX, print from desktop and print from a phone. Not tested: a real printer, Microsoft Word (opened with LibreOffice), an invoice already sent to eTIMS (none exists).
- **Not changed:** the Invoices list's preview drawer still reads the invoice row itself (it is a summary, not the document). No "Send to eTIMS" button: eTIMS stays pending.

## 2026-12-22 — Claude — Reports: Sales by category is a donut

- **Why:** Nicholas asked for the donut from his Reports mockup, which the revamp had drawn as bars.
- **What:** on the Overview, Sales by category is a donut with the product-sales total in the middle and a legend of each category's share and amount (`Donut` in `components/admin/charts.tsx`). The PDF draws the same donut above its category table. Print uses the page's. The section is marked `donut` in `lib/report.ts`, and the slice colours are `DONUT_COLOURS` in `lib/report-types.ts`, shared by the page and the PDF.
- **Unchanged:** the figures, the Products tab's category table, the DOCX (tables only) and the CSV. Sales by channel stays as bars, as in the mockup's desktop view.
- **Tested:** local build against the live database at 1440, 390 and 320 px (no sideways scroll, no page errors); PDF downloaded and opened. Shares match the category table (Hair 90.1%, Cosmetics 4.6%, Perfumes 3.1%, Skincare 2.1%, Accessories 0%). The reports smoke test now checks the donut.

## 2026-12-22 — Claude — Reports revamp: filters, report types and CSV / PDF / DOCX / print exports

- **Why:** Nicholas asked for Reports to work as a proper reporting area on phones and desktops, with exports of exactly what is on screen.
- **One source:** `lib/report.ts` (`loadReport()`, `reportDoc()`, `reportCsv()`) and `lib/report-types.ts`. The page, the print layout, the PDF (`lib/report-pdf.tsx`), the DOCX (`lib/report-docx.ts`) and the CSV route (`app/admin/reports/export/route.ts`) all use it with the same URL parameters.
- **Page:** date picker (the shared `PeriodPicker`, default last 30 days) and one Export menu in the header; filters for sales channel, payment method and payment status (a row on desktops, a bottom sheet on phones); tabs Overview, Sales, Products, Customers, Payments, Channels; five KPI cards with the change on the period before; a dashboard grid on desktops; compact rows on phones.
- **Data fix:** `loadSalesBetween()` did not leave out test orders. 14 non-cancelled test orders (KES 41, the real-money M-Pesa tests) were counted in Reports, the dashboard and suggestions. They are now excluded everywhere.
- **Removed duplication:** the dashboard's chart-bucket code moved to `trendBuckets()` (`lib/sales-data.ts`), shared with Reports. The old `?days=` parameter is gone; the dashboard's links pass its own dates.
- **Not built:** a location filter (one shop) and a separate Report Type dropdown (the tabs are the report type; a second control would repeat them). Filters apply as they are chosen, like every other admin filter, so there is no Apply button.
- **New dependency:** `docx` 9.19.0 (see `docs/PROJECT_STATE.md`).
- **New shared rule:** `AGENTS.md` section 10 rule 11 (sales figures and reports come from one place).
- **Tested:** local build against the live database. All six tabs at 1440, 390 and 320 px: no sideways scroll, no page errors. CSV, PDF and DOCX downloaded and opened (the DOCX through LibreOffice); print rendered to PDF. Last 90 days checked against SQL: 49 orders, KES 2,658,470.20, 314 units, 18 customers, the same on the page, CSV and PDF. KPI figures in the millions fit from 390 to 1920 px (at 320 px the average-order figure is still shortened). Not tested: printing on a real printer. New smoke tests: "admin reports: tabs, filters and one Export menu…" and "the report CSV is for staff only".

## 2026-12-22 — Claude — Preview drawers on the admin lists

- **Why:** Nicholas approved detail drawers after the admin-wide design pass, which had left them out because they change navigation.
- **What:** on desktops, a row (or its eye button) on Customers, Invoices, Recent Sales and Suspended Sales now opens a preview drawer beside the list, as Orders already did. The record is in the address (`?customer=`, `?invoice=`, `?sale=`, `?suspension=`); Back, Escape or the X closes it; the list is not fetched again and keeps its search, tab, page and scroll. Each drawer ends with a link to the full page. The full pages are unchanged, and phones and tablets still open them directly.
- **Shared piece:** `components/admin/preview.tsx` (`usePreview`, `PreviewSpace`, `PreviewRow`, `PreviewButton`, `usePreviewData`, `PreviewDrawer`, `PreviewFacts`), moved out of the Orders preview and made general. Orders and Recent Sales share one order drawer (`OrderPreview`, `sale` for the till's wording and link).
- **Suspended Sales:** the drawer has Resume, Extend and Release for an active sale (the same `SuspensionActions`), and reloads after one of them. The row hides its own copies while a drawer is open.
- **Also fixed:** with a drawer open at 1366 px the Orders table scrolled sideways by 111 px on live. Orders and Recent Sales now hide the columns the drawer already shows.
- **New shared rule:** added to `AGENTS.md` section 10 rule 10 (drawers are built from `components/admin/preview.tsx`).
- **Tested:** local build against the live database at 1366 px: open by row and by eye button, switch rows, Escape, Back, address, no list refetch, no sideways scroll, no page errors, on all five lists. Not tested: the drawer for an *active* suspended sale, because there is none on live and making one would hold real stock; its buttons are the component the list already uses. New smoke test "admin lists open a preview drawer beside the list on a desktop".

## 2026-12-22 — Claude — Reports was 43 px too wide on the smallest phones

- **Why:** after the admin-wide design pass (#171), the live smoke test "admin pages have no sideways scrolling on a phone" failed. At 320 px the Reports page's "Last 7 / 30 / 90 days" buttons, which that pass made non-wrapping, were wider than the screen. My local check covered 390 px for list pages but not 320 px.
- **Fix:** the period buttons are now the shared `ViewTabs` under the header, which scroll within their own row. The 320 px smoke test now covers every admin list page, not six.
- **Tested:** all 17 admin list pages on live at 320 px before the fix (only Reports failed); after the fix, a local build at 320 px, then the smoke tests on live after deploy (see the PR).

## 2026-12-22 — Claude — Admin-wide design pass: one system on every page

- **Why:** Nicholas asked for every admin page to follow the design and UX already on Dashboard, Orders, POS and Products, without sending pages one by one, and without changing routes, queries, permissions or business logic.
- **New shared rule:** `AGENTS.md` section 10 rule 10 (admin pages are built from the shared pieces).
- **Shared pieces:**
  - `PageHeader` (`components/ui.tsx`) now has the icon tile, the compact title and summary, a Back slot and a full-width primary action on phones.
  - `Stat` gains an icon and a link; `StatGrid` is new (`components/admin/charts.tsx`).
  - `ViewTabs`, `PhoneRows`, `PhoneRow` and `DESKTOP_TABLE` are new (`components/admin/rows.tsx`).
  - `CollapsibleCard` is new (`components/ui.tsx`).
  - The admin pager's current page is brand pink; the shop's pager is unchanged.
- **Pages changed:**
  - **Inventory:** header, cards, tabs with counts, phone rows; Recent stock movements closed by default.
  - **Customers:** header with the count, phone rows, and All / Retail / Wholesale tabs for the `?type=` filter the page already had but never showed.
  - **Wholesale:** header, cards, phone rows; each wholesale order row is one link.
  - **Payments:** the payments list is first; M-Pesa set-up (open only when keys are missing), the real-money test and the callback URLs are collapsed below it.
  - **Invoices:** header, tabs with the waiting count, phone rows.
  - **Recent Sales:** header, phone rows; the seven filters are closed until wanted and open when one is in use.
  - **Suspended Sales:** header, tabs, phone rows. On phones Resume and Cancel are on the sale's page; the desktop table keeps them in the row.
  - **Settings:** Announcement bar, Homepage banner and Price lists are collapsed; Work users is a list on phones. The Price lists subtitle no longer says payments are simulated.
  - **Promotions, Reports, Suggestions, Search, New Customer, Create Promotion:** the shared header and spacing; New Customer and Create Promotion gain a Back link.
- **Left unchanged:** Dashboard, Orders, POS and Products (already done), and the detail pages (order, customer, invoice, sale, suspended sale, product form, bulk photos), which had no sideways page scroll or errors at 320, 390 and 1366 px. The order and sale item tables still scroll inside their card at 320 px.
- **Tested:** tsc, lint, source tests; a local production build against the live database at 1366 and 390 px on 17 list pages and at 320/390/1366 px on 8 detail pages (no sideways page scroll, no page errors; phones went from 7 pages with a sideways table to 0). New smoke test "admin lists show compact rows on a phone, not a table that scrolls sideways".

## 2026-12-22 — Claude — Products CSV export shows real stock for hidden products

- **Why:** Nicholas asked for it. The export's Available column read the shop's stock (`get_variant_stock()`), which reports 0 for hidden products, so it disagreed with the Products page and Inventory.
- **Change:** `app/admin/products/export/route.ts` reads Available from Inventory's `loadStock()` (on hand minus reserved, summed per option, hidden products included). `loadProductList()` no longer reads the shop's stock, because nothing else used it.
- **Tested:** a local build against the live database. The hidden-products export (132 options, 126 with stock, 3,307 units) and the full export (3,734 options, 39,341 units) match SQL totals exactly, and a signed-out request gets 403. Also tsc, lint and source tests.

## 2026-12-22 — Claude — Products' Low Stock count matches the Inventory badge

- **Why:** Nicholas asked for the Products page's Low Stock count to match the Inventory badge. Products showed 0 low and 82 out, and the badge showed 21 (Inventory: 5 low, 16 out). Products counted whole products, called a product low only when every option was low, and counted the 74 hidden products as having no stock.
- **Change:** migration `20261222090000_product_stock_counts_match_inventory.sql` replaces `admin_product_search()`:
  - Stock is read as Inventory reads it.
  - The Low Stock card shows the badge's number, from the same `admin_stock_alert_counts()` (options low or out, with a "5 low · 16 out" note). Out of Stock shows the out-of-stock options.
  - The Low Stock and Out of Stock tabs list the products with such options. They show no count of their own, so no second number contradicts the card.
  - The rows' stock pill uses the same data, so hidden products show their real stock.
- **Tested:** the new function on the live database inside a block that rolled back: low 21, out 16, low filter 18 products, in-stock filter 1,745 (18 + 1,745 = 1,763). Also tsc, lint and source tests. Applied right after merge (see the PR).

## 2026-12-21 — Claude — Products page revamp: one Add Product action

- **Why:** Nicholas: products are the main entity and photos are part of a product, so a separate Add Photos button beside Add Product was a duplicate workflow. Also a cleaner, less tall Products page on phones and desktops (his mockup and spec).
- **Actions:** one primary action, **Add Product**. A product's photos are added in Add Product and changed in Edit Product (`PhotoManager` in `product-form.tsx`: several photos, choose the main one; unchanged). Bulk photos for many existing products moved under **More → Bulk add photos** (same page, `/admin/products/photos`, now titled "Bulk add photos"); Export CSV moved under More too. The row ⋯ menu gains "Edit product & photos".
- **Layout (`app/admin/products/page.tsx`, `toolbar.tsx`):** compact summary cards (2 across on phones, 4 on desktops), tabs All / Featured / Hidden / Low Stock / Out of Stock with counts (chips on phones; they keep the search, category, brand and sort), search + Filters (a bottom sheet on phones, a panel on wider screens; Sort is in the sheet on phones) + Sort. Phones and tablets get compact rows (photo, name, brand · category, price, stock, Featured/Hidden) that open Edit Product; desktops get a table with Product (photo, name, brand, options), Category, Stock, Retail, Wholesale, Status (Featured/Hidden) and Actions. No query, route, filter or permission changed; the "Variants / Options" column is now a line under the product name.
- **Tested:** tsc, lint, source tests; local production build at 1600/1366/390/320 (no sideways scroll, no page errors), More menu, Filters sheet and panel, tabs; new smoke test "admin products: one Add Product action…" runs on live after deploy.

## 2026-12-21 — Claude — Admin hydration error: the real cause and fix

- **Why:** the POS hydration error (React #418) was still there after the previous fix. It wasn't only the POS: on live, about 2–3 in 8 fresh loads of any admin page hit it (dashboard, Products, Settings, POS), and no storefront page did.
- **Correction:** the previous entry's cause (the 2 MB catalogue streaming before the page's HTML) was wrong. Moving the catalogue to `/admin/pos/catalog` stays, because it makes the till page 38 KB instead of 2 MB, but it didn't fix the error.
- **Cause, found by reproducing it locally:** a local production build behind a proxy that delays scripts by 150–400 ms (as a CDN does) gave the same rate. React's client file in `node_modules` was temporarily patched to log the element it was hydrating; that patch was reverted and never committed. Every failure was the shell's `<main>` being hydrated while React's position was already inside `<main>`. A page whose client-component script hadn't arrived yet suspended hydration with no Suspense boundary between it and the root, and React (19.2 canary, as bundled with Next 15.5) resumed at the wrong position. It then gave up and rebuilt the whole page in the browser.
- **Fix:** `components/admin/shell.tsx` wraps the page in `<Suspense>` inside `<main>`, so a page waiting for its script pauses on its own. With the same reproduction: 0 errors in 84 loads across seven admin pages, against about 1 in 7 before.
- **Tested:** tsc, lint, source tests; the full POS flow again; repeated fresh loads on live after deploy (see the PR).

## 2026-12-21 — Claude — POS hydration error fixed

- **Why:** Nicholas asked to fix the hydration error on the POS page (React #418, then `Cannot read properties of null (reading 'parentNode')` in `$RS`), seen on live in about half of fresh page loads.
- **Cause:** the page inlined the whole till catalogue (3,602 variants, the walk-in price sheet and customers) as page data: about 1.7 MB of a 2 MB document. Inside the admin loading boundary, that data streams *before* the page's own HTML, so the browser often started hydrating before the HTML arrived. React then rebuilt the page in the browser, and the late HTML had nowhere to go. My earlier guess (the clock) was wrong.
- **What:** the till's queries moved unchanged from `app/admin/pos/page.tsx` to `loadPosCatalog()` in `app/admin/pos/catalog-data.ts`, served as JSON by `app/admin/pos/catalog/route.ts` (staff only, `no-store`; 403 otherwise, like `products/export`). `PosTerminal` loads it once the page opens (a short "Opening the till…" state, with Try again if it fails), and again whenever the page re-renders, because the page passes a new `version`. So live stock and price updates and the refresh after a sale still work, and the till keeps working with what it has while a reload runs. The page document went from 2,060,199 to about 38,000 characters.
- **Tested:** tsc, lint, source tests. Local production build against the live database: the full till flow (cards, search + Enter, quantity, discount, payment step, More Filters, paging, phone sheet), the cart kept across Recent Sales and back, a re-render reloading the catalogue, and a signed-out request to the endpoint getting 403. The POS smoke test now also fails on any page error. Live: repeated fresh loads after deploy (see the PR).

## 2026-12-21 — Claude — POS revamp (cashier workspace on desktop and phones)

- **Why:** Nicholas asked for the POS to feel like a dedicated, compact cashier workspace on phones and laptops. UX/UI only.
- **What:**
  - **Desktop** (`app/admin/pos/terminal.tsx`, `product-finder.tsx`): the till now keeps the normal admin sidebar (it used to start as icons). Products on the left: title, Online/Live status and clock, New Sale / Recent Sales / Suspended Sales, search with a separate barcode button (F2), filters, section tabs, compact cards and paging. The Current Sale panel is always on the right: customer, items with photo, quantity and remove, subtotal, discount, total, then Discount, Customer and Suspend, and Clear plus **Proceed to Payment**, which shows the payment methods and Pay in the same panel (Cart goes back). It fits a 1366 × 768 screen with no page scroll.
  - **Filters:** all five in one row where the product area is wide enough; otherwise Category, Brand and **More Filters** (colour, size/length, stock), a bottom sheet on phones and a panel on wider screens.
  - **Cards:** photo, name, variant, price, a stock pill (In stock / Low stock / Out of stock / All in cart) and +; the whole card adds it. Out-of-stock cards are greyed out and can't be added. 2, 3, 4 or 6 across by the product area's width (container queries); 12 a page with paging. Filter results are paged instead of stopping at 60.
  - **Phones:** the bottom menu now shows on the POS too, with the cart bar just above it ("Cart is empty · Open Cart", or items, total and Checkout); the cart opens as a full-height sheet with the same panel.
  - **Fixes found on the way:**
    - Quick Picks, Fast-Moving and Recent took the top 12 sellers *before* leaving out products no longer on sale, so with the old demo best sellers hidden Quick Picks was empty on live. They now count only products on sale (`app/admin/pos/page.tsx`).
    - The till's clock rendered on the server and in the browser with different times, which caused a React hydration error on the live page. It now shows only in the browser.
  - **Unchanged:** routes, database, pricing and the wholesale rule (10+ of the same product), suspend (24 h hold, countdown, resume, release, expiry), payment and split payment, offline queue, live stock, barcode/SKU Enter, keyboard shortcuts F2–F7, receipts.
- **Tested:** tsc, lint, source tests. A local production build against the live database as the demo admin, at 1600, 1366 × 768, 390 and 320 px: adding by card and by search + Enter, quantity, F4 discount, Proceed to Payment and back, Clear, More Filters, paging (3,593 in-stock variants), the phone cart sheet and payment step, no sideways scroll and no page errors. No sale was completed or suspended (that would change live stock). New smoke test "POS: cards add to the current sale, payment is a step, and phones keep the bottom menu", which only builds and clears a cart.

## 2026-12-21 — Claude — Admin Orders revamp (phone list, desktop preview drawer)

- **Why:** Nicholas asked for a cleaner Orders page on phones and desktops, UX/UI only, with nothing regressed.
- **What:**
  - **Header** with Create Order (to the POS, as before) and **4 status cards** (All, New, In Progress, Completed) with counts for the current channel, dates and search. The cards are the status filter; the groups live in `app/admin/orders/tabs.ts`.
  - **Channel chips** (All, Online, POS, Wholesale), the **date picker** from the dashboard with an "All dates" choice (`PeriodPicker` now takes `period: null` and `allLabel`; `lib/period.ts` gains `readOptionalPeriod()`), **search** and **Filters** (`orders-filters.tsx`: status incl. Cancelled, channel and date range; a bottom sheet on phones, a panel on desktops) and Reset.
  - **Search** now also finds a customer phone (spaces, 0 or 254 prefix ignored) and an M-Pesa receipt code (`payments.provider_reference`), besides order number and name.
  - **Phones:** compact rows (number, date, customer, channel, amount, status, chevron) that open the order page; no table, no sideways scroll. Pager text shrinks to arrows on phones (shared `Pagination`).
  - **Desktops:** the list is near full width (shell max width 1920 px, like the dashboard). Columns Order #, Customer, Channel, Items, Amount, Status (+ payment), Date & Time, Actions. A row click or the eye button opens a right-hand **preview drawer** (`order-preview.tsx`) with status, customer, channel, items, payment method, amount, the items and View full order. It sets `?order=` with the History API, so the list keeps its filters, page and scroll and isn't reloaded; Back, X or Escape closes it.
  - **Not added:** a select-checkbox column (no bulk actions exist), Export and a payment-status filter (neither is supported today).
- **Tested:** tsc, lint, source tests; a local production build against the live database as the demo admin: search by phone/number/name/M-Pesa code, URL filters, the filter sheet, preview open/switch/Back/Escape with scroll kept and no list reload, no sideways scroll at 320/390 px and no table scroll at 1280 px. New smoke test "admin orders: compact rows and a filter sheet on a phone, a preview drawer on a desktop".
- **No changes to:** database, routes, roles, permissions or order logic.

## 2026-12-21 — Claude — Dashboard date picker

- **Why:** Nicholas asked for a date picker on the admin dashboard; the date range was only a label.
- **What:**
  - **Picker** (`components/admin/period-picker.tsx`), in the dashboard header:
    - presets Today, Yesterday, Last 7, 14, 30 and 90 days, This month and Last month;
    - a custom From–To range with Apply, which is disabled with a plain message when From is after To, To is in the future or the range is over a year;
    - it closes with an outside click or Escape.
  - **The choice is kept in the URL** (`?period=` or `?from=&to=`) with `router.replace`, as the admin list filters do. Refresh and links keep it.
  - **Parsing** (`lib/period.ts`): `readPeriod()` reads the URL in Nairobi calendar days; anything invalid falls back to the default, Last 14 days, which is the old view.
  - **What the period drives:**
    - Sales trend: by hour for a single day, by day up to 62 days and by week beyond, with the range, total and order count;
    - Best sellers;
    - the Reports links, which pass `days` for 7/30/90.
  - **Kept as they were:** the four figures on top are always "now" (today's sales against yesterday, open orders, customers, stock), and so are Recent orders and Low-stock.
  - **Loader:** `lib/sales-data.ts` gains `loadSalesBetween(since, until)`. It reads in pages through `fetchAll`, because a year can hold more than 1,000 orders, and `loadSales(days)` now uses it. A period within the last 30 days reuses the dashboard's existing 30-day read.
  - **Chart:** `BarChart` uses hairline gaps above 31 bars, so a year by week stays visible.
  - `useDismiss` moved from the shell to `components/use-dismiss.ts`, shared with the picker.
- **Tested:**
  - tsc, lint and source tests, plus a new source test, "the dashboard date picker reads only sensible periods from the URL".
  - A local production build against the live database, as the demo admin:
    - today by hour, a custom November range, and a year by week;
    - the validation message and the disabled Apply;
    - outside click and Escape;
    - the popup inside the screen at 320 and 390 px;
    - no page errors.
  - Clicking a preset locally didn't update the page. The existing Reports period links fail the same way on that local setup, and they work on production. The clicks are checked on production after deploy.
- **No changes to:** database, routes, roles or permissions.

## 2026-12-21 — Claude — Admin dashboard: compact grid on desktop and phones

- **Why:** Nicholas asked for a more compact, professional dashboard. On a phone it was a 3,667 px column of stacked cards, with a scrolling table. On desktop it was a long page.
- **What:**
  - `app/admin/page.tsx`, same queries, figures, links and routes. The layout follows his mockups:
    - **Header:** title with the date range at the right. The gradient banner and its art are gone (no unnecessary gradients); `public/brand/admin-dashboard-art.jpg` is deleted, as nothing uses it now.
    - **Figures:** 4 figures, 2 × 2 on phones and 4 in a row from 1280 px.
    - **Second row:**
      - Sales trend (chart 170 px, every other date);
      - Best sellers (top 3; top 5 from 1440 px);
      - Quick actions (2 × 2; a single column with chevrons from 1440 px; one brand style instead of four colours).
      - From 1440 px the three cards sit in one row; from 1024 px Sales trend is full width with the other two side by side.
    - **Third row:**
      - Recent orders: 5, as a table from 1280 px with Order, Customer, Channel, Amount, Status, Date and a chevron (the Items column is on the Orders page). Below that they are compact rows, each opening the order.
      - Low-stock items: the 4 most urgent, as a list with photo, name, variant and a status badge, linking to Inventory filtered to low stock.
      - From 1440 px the two cards sit side by side.
    - **Removed:** Sales by channel and Retail vs wholesale, which are both on Reports (no duplication).
    - The dashboard alone uses up to 1920 px of width; other admin pages keep 1440 px.
  - `components/admin/charts.tsx`:
    - `KpiCard` is compact on phones (a small icon in the corner) and no longer shows the decorative bar icon;
    - `BarChart` gains `sparseLabels`.
  - `components/admin/shell.tsx`: a phone bottom bar ("Quick menu": Dashboard, Orders with the new-orders badge, POS, Products, More). More opens the existing drawer and is highlighted on other pages. The bar is hidden on the POS till and Add/Edit Product, which keep their own bottom bars; `main` gets bottom padding above it.
  - `app/admin/loading.tsx`: the skeleton uses the 2 × 2 grid.
- **Tested:**
  - tsc, lint and source tests.
  - A local production build against the live database, signed in as the demo admin.
    - Widths: 320, 390, 1024, 1280, 1440, 1600 and 1920 px.
    - Nothing wider than the screen, and no table scrolling inside its card. More opens the drawer, the bar is hidden on Add Product, and More is highlighted on Payments. No page errors.
    - Page height: phone 3,667 → 1,970 px; 1600 px desktop 1,548 → 1,091 px.
  - New smoke test: "admin dashboard on a phone: 2 × 2 figures, bottom bar, More opens the full menu".
- **No changes to:** database, queries, routes, roles or permissions.

## 2026-12-21 — Claude — Admin sidebar polish (presentation only)

- **Why:** Nicholas asked for a cleaner, more compact admin sidebar without regressing anything. On a 1440×900 laptop, Invoices, Suggestions and Settings were below the fold. The active row was a heavy pink block with a shadow, and the phone drawer didn't show Settings.
- **What (`components/admin/shell.tsx`, `app/globals.css`):**
  - Same `SECTIONS` (Dashboard; Sell; Catalogue; Customers; Money; Settings), routes, badge logic, permissions, collapse and POS behaviour, and the same logo file.
  - Rows are now 36 px on desktop and 40 px in the phone drawer, with 18 px Lucide outline icons in muted ink and 14 px labels. Section labels are 11 px, spaced uppercase.
  - Active row: a light brand-pink tint with brand text, a brand icon and a 3 px pink bar on the left (`aria-current` unchanged). The icon rail keeps the bar and its badge dots.
  - Badges are fixed-height pills, right-aligned, with tabular numbers.
  - Support card is more compact (icon in a white circle).
  - Desktop sidebar is 240 px wide (was 256 px). The logo uses size `sm`, the same file at 48 px instead of 84 px, so the whole menu fits a 900 px-tall screen. At 1366×768 the list scrolls about 40 px, and the support card stays pinned.
  - Phone drawer: 272 px wide (max 85% of the screen); slides in (`drawer-in`) over a 30% dim (`fade-in`), both off with reduced motion. It closes with X, a tap outside or Escape, reopens at the scroll position it had, and leaves the page and its scroll untouched. The support card now sits at the end of the drawer's scroll.
- **Tested:**
  - tsc, lint and source tests.
  - A local render of the shell (a throwaway page, not committed) at 1440×900, 1366×768, collapsed, and 390×844. Checked: active highlight, both badges, X, outside tap and Escape closing the drawer, the page scroll kept (600 → 600), the drawer scroll restored, and no page errors.
  - The live-site smoke test "demo admin can sign in…" checks the menu after deploy.
- **No changes to:** database, backend, roles, routes, permissions or navigation behaviour.

## 2026-12-21 — Claude — The M-Pesa pop-up checks every second

- **Why.** Since #158 a verified Safaricom callback settles the order in the same request (SPK-1180: callback, transaction, payment
  and order all at 14:26:13.29 UTC). The only delay left on our side is the live pop-up, which read the order every 2 s, so a
  customer saw "Payment successful" up to 2 s after the order was paid.
- **Change.** `components/shop/mpesa-modal.tsx` now reads the order and its latest prompt every second (two small reads of the
  customer's own rows through RLS). The 25 s server check (`checkMpesaPayment`, at most every 15 s) and everything else are
  unchanged. Docs updated (`docs/mpesa.md`, PROJECT_STATE, the `checkMpesaPayment` comment).
- **What is left is not ours.** The ~17 s from prompt to payment is the customer entering the PIN plus Safaricom's processing.
  Safaricom's callback reached us about 1 s after its own TransactionDate.
- **Tested.** tsc, lint and source tests.

## 2026-12-21 — Claude — A verified M-Pesa callback settles the payment at once

- **Why:** Nicholas found in the live database that successful STK callbacks reached Sparkle quickly, but the route always called `payment_stk_result()` with `p_verified = false`. The order then waited 15–40 s for a separate STK Push Query.
- **What:**
  - The callback route checks a success callback itself (`callbackChecks()` in `lib/mpesa.ts`). The checks are:
    - the secret URL token (as before);
    - a source IP in Safaricom's published callback list (Vercel sets the IP headers);
    - a prompt we sent that is still `pending`, with the same CheckoutRequestID and MerchantRequestID;
    - the exact amount and phone we asked;
    - a well-formed receipt code not already in the ledger.
  - If every check passes, the route calls `payment_stk_result(…, p_verified => true)`. The database settles payment transaction, payment and order in that same request, through the unchanged order and amount checks, idempotency and `payment_settle()`.
  - Any failed check falls back to the STK Push Query in `after()`, as before. The failed checks are saved in the callback's audit row (`sparkle_checks`).
  - Migration `20261221160000_mpesa_settle_on_callback.sql`: `verified_by` gains `stk_callback`, so the ledger shows which path confirmed each payment.
  - The STK Push Query stays as the fallback, for missed or doubtful callbacks, prompts still pending in the checkout or Admin → Payments, and reconciliation.
  - **AGENTS.md §10 rule 9 is updated** to say this.
- **Tested:**
  - A rolled-back migration run on the live database covered: a verified callback pays at once (`verified_by stk_callback`, receipt stored on the payment, order paid); a repeated callback is a duplicate; a callback with a receipt code already used stays pending and the query decides (`stk_query`).
  - Unit checks cover each failed check.
  - tsc, lint and source tests pass.
  - Live: Nicholas's KES 1 test after the deploy (SPK-1180, receipt ULLBX7GNMN). The prompt was sent at 14:25:55.5 UTC, and Safaricom's
    TransactionDate was 14:26:12. Safaricom's callback arrived at 14:26:13.29 from 196.201.214.200 and passed every check
    (`sparkle_checks.failed = []`). In that same database transaction, the payment transaction became paid with `verified_by
    stk_callback`, and the payment, the order and its order event were also written. All share the timestamp 14:26:13.290705.
    No status query was needed. Before this change (SPK-1176), the callback at 13:38:52.7 waited for two queries, and the
    order was paid at 13:39:07.8: 15 s later.

## 2026-12-21 — Claude — M-Pesa result shows within seconds

- **Why:** Nicholas's first successful live tests (SPK-1169 KES 1 `ULLBX7G6XA`, SPK-1170 KES 10 `ULLBX7G6YK`) were paid in the database about 4 s after Safaricom's callback. The pop-up still took a long time to show it.
  - The pop-up polled through a server action every 4 s. Next.js runs a page's server actions one at a time, so polls queued behind slow Safaricom status queries.
  - The callback route also held its answer to Safaricom while it ran those queries (up to ~10 s). Safaricom then resent the callback twice (callbacks 17–19).
- **What:**
  - The live pop-up reads the order and its latest prompt straight from the database every 2 s, through RLS: a customer reads their own rows. The new `lib/mpesa-status.ts` (browser-safe) holds the wording and `mpesaState()`, shared with the server.
  - The pop-up only asks the server (`checkMpesaPayment`, which may query Safaricom) after 25 s without an answer, at most every 15 s. Polls never overlap (chained timeouts).
  - `checkMpesaPayment` no longer revalidates `/account` on every poll.
  - The STK callback route answers Safaricom at once and confirms with the status query in `after()`, up to 5 tries.
- **Tested:** tsc, lint and source tests. Nicholas's next KES 1 test is the live check.

## 2026-12-21 — Claude — Plain M-Pesa failure messages; first live test result

- **Why:** Nicholas's first KES 1 test showed Safaricom's raw text in the pop-up: "Wrong credentials No money was taken." This was unclear, unpunctuated, and wrong for customers to see.
- **What:**
  - A failed payment now shows plain words from `stkFailureMessage()` (`lib/mpesa.ts`): not enough balance, wrong PIN, another payment in progress, or "M-Pesa couldn't complete this payment right now…".
  - A request Safaricom refused outright shows `STK_NOT_SENT`.
  - Every message is a complete sentence. The pop-up no longer adds "No money was taken. Please try again." after every message, which had contradicted the unmatched-payment message ("please don't pay again").
  - Safaricom's own text stays for staff in Admin → Payments and in `payment_callbacks`.
  - The source test checks the wording.
- **Live test result:** see PROJECT_STATE known issues (M-Pesa). Daraja accepted all four requests and its callbacks reached us from Safaricom's servers with the right token. Each answer was `4999 Wrong credentials`, so no prompt reached the phone and no money moved. The orders stayed unpaid. The shortcode, Passkey and till pairing needs checking on Safaricom's side.
- **Tested:** tsc, lint and source tests.

## 2026-12-21 — Claude — Real M-Pesa through Safaricom Daraja (STK Push and C2B)

- **Why:** Nicholas has an approved production Daraja app ("Prod-KARRY BRANDING AND SUPPLIES", shortcode 1242786; Lipa na M-Pesa, C2B v2, Dynamic QR). He asked for real M-Pesa payments with a safe test flow, without changing the checkout or POS design, and with the database as the source of truth. This replaces the 2026-12-15 "keep Daraja pending" for Daraja only.
- **Audit first (what existed and is reused):**
  - `payments` (one row per payment, `provider_reference`) and `orders.payment_status`.
  - `place_order` creates the pending M-Pesa payment and reserves stock; dispatch deducts stock.
  - The tax invoice trigger fires on `payment_status`; `notify_customer`, `order_events` and `orders.is_test` are used as they are.
  - The checkout M-Pesa modal and its states are kept.
  - What was unsafe for real money: `pay_order`, a simulated success any customer could call for their own order, and `mpesa_reference()`, which invents codes.
- **What:**
  - Migration `20261221140000_mpesa_daraja.sql`:
    - `store_settings.mpesa_live` switch;
    - `payment_transactions` ledger (unique CheckoutRequestID and M-Pesa code);
    - `payment_callbacks` audit trail;
    - server-only recording functions; staff reconciliation; an admin KES 1/10 test order and the live switch;
    - `payment_settle` as the one "mark paid" path (`pay_order` uses it too);
    - `pay_order` and `mpesa_reference()` refused in live mode.

    Details are in `docs/PROJECT_STATE.md` (migration 57) and `docs/mpesa.md`.
  - `lib/mpesa.ts` (server-only Daraja client: OAuth, STK Push, STK Query, C2B v2 register) and `lib/supabase/service.ts` (service-role client, used only for this).
  - Callback routes `app/api/pay/stk/callback/[token]`, `app/api/pay/c2b/confirmation/[token]` and `app/api/pay/c2b/validation/[token]`. A wrong token gets 404. The middleware skips `/api/pay/`.
  - Checkout: in live mode the server sends the STK Push and the modal polls the server (`startMpesaPayment`, `checkMpesaPayment`). Card shows "Coming soon" in live mode. Demo mode is unchanged.
  - Admin → Payments (new, under Money):
    - set-up ticks (never the values), the Demo/Live switch and the KES 1/10 real-money test;
    - C2B URL registration;
    - the ledger with a "Needs matching" tab and Link to order / Mark settled.

    The admin bell counts unmatched payments, and the new-orders count leaves out test orders.
  - Checkout smoke test: in live mode it pays at the shop instead, so it never takes real money.
  - New source test: M-Pesa keys stay on the server.
  - AGENTS.md §10 gains **rule 9** (only Safaricom marks an M-Pesa payment paid; keys server-only).
- **Tested:**
  - A rolled-back run of the migration on the live database covered:
    - KES 1 test order → STK check (amount 1) → resend refused within 25 s;
    - success callback (pending until verified) → status query → order paid, payment reference = receipt;
    - duplicate callback changes nothing, and a C2B repeat of the same code is a duplicate;
    - unknown account number → unmatched; cancelled STK (1032) → cancelled, and the order stays unpaid;
    - C2B to `SPK1234` with the exact amount → paid; staff link of an unmatched payment → paid; linking to an already-paid order is refused;
    - live switch on, after which `mpesa_reference()` and `pay_order` are refused; test orders issue no invoices;
    - a customer can't call the server functions, create test orders or write or read others' payments.

    Nothing was left behind.
  - tsc, lint and source tests pass.
  - **Not tested:** a real Safaricom request. The keys are only in Vercel, so Nicholas's KES 1 test (`docs/mpesa.md`) is the first real end-to-end run.
- **Left for Nicholas:**
  - add the Vercel variables and run the KES 1 test;
  - confirm Paybill or till;
  - register the C2B URLs;
  - switch live.

  The till's own STK prompt stays simulated; in live mode cashiers type the customer's code.

## 2026-12-21 — Claude — Checkout test can't leave its order behind; hero extras off; test orders cancelled

- **Why:** two of the checkout smoke test's orders were left pending (SPK-1136 on 19 Dec, and SPK-1154 after #153's deploy). In #153's run, the admin's "Yes, Cancel Order" click went unanswered right after the deploy, and the test ran out of time before its clean-up could try again. CI's retry then passed, so nobody noticed.
- **What:** `tests/checkout.spec.ts` `cancelAsTest()` now retries: it reloads, stops if the order already shows "Test order", otherwise cancels again, for up to 75 s. The test timeout is 240 s, so the clean-up always has time.
- **Data (Nicholas, 2026-12-21):**
  - SPK-1136 and SPK-1154 were cancelled as test orders through `cancel_order(…, true)`. No order is left waiting.
  - The live hero banner's extras are switched off, as he asked: `show_logo` false, and no secondary button or trust line. These are the same settings as Settings → Hero.
- **Tested:** the checkout test passed against production, and its order was cancelled as a test order.

## 2026-12-21 — Claude — Storefront uses the full desktop width (approved reference)

- **Why:** Nicholas sent an approved storefront reference and asked for the storefront to use about 94–96% of a desktop screen, with the reference's structure, without changing the logo, the colours or any behaviour.
- **What:**
  - Width: the new `shop-container` utility (`app/globals.css`, 95% width on desktops, `px-4` on phones) replaces `max-w-7xl` in the shop layout, header, announcement bar and footer. The cart and order pages no longer narrow themselves. The page background is a soft blush (`bg-brand-50/60`).
  - Header (`components/shop/header.tsx`): one row with the logo; Home, Shop (the existing mega menu), Brands, Health & Wellness, Track Order and Help (`/faqs`); Sign in and Cart. Active links are pink with an underline. A desktop search bar with a pink Search button (`SearchSuggest` gains a `button` option) shows on every page but Home and Shop. Phone and tablet headers are unchanged.
  - Home (`app/(shop)/page.tsx`): on desktops a category list (9 real categories with icons from the new shared `components/shop/category-icons.tsx`, also used by the Shop page) sits beside the search bar and hero. Below is a four-item trust strip: Fast Delivery (from `deliveryPromise()`), Secure Payments, Trusted Store and Easy Returns, each linking to its page; it replaces the old two-item strip at the bottom. Shop by Category, New Arrivals and Popular Now have pink title bars with white "View all" pills (still no arrows), and the category tiles fit one row on desktops.
  - Hero: shorter on desktops (beside the list), and the headline wraps to two lines so it stays clear of the model's face. Its content still comes from `hero_banners`.
  - Product grids: 5 per row on desktops (10 per page or section), 3 per row and 9 on phones and tablets, chosen by `cardsPerPage()` (`lib/cards.ts`, user agent). Nicholas chose this when asked.
  - AGENTS.md §10 gains rule 8 (storefront width and card counts).
- **Tested:**
  - Locally against the live database, at 1710, 1440 and 1280px and on an iPhone 13: home, Shop, a category's page 2, cart, a product page and FAQs. None scrolls sideways, there are no error pages, and there are 10 cards on desktop and 9 on a phone.
  - The storefront site tests pass against the local build. The sign-in tests can't run locally, and CI runs them after the deploy.
  - tsc, lint and source tests pass. Tests are updated for 10 cards on a computer and 9 on a phone.
- **Not changed:** the logo, colours, routes, search, cart, sign-in, delivery rules and WhatsApp number. Popular Now currently has one product because there is little sales data yet; that's data, not layout.

## 2026-12-21 — Claude — Reset demo removed

- **Why:** found while removing loyalty points: Settings → Reset demo ran `reset_demo()` → `demo_seed()`, which deletes every product, order and customer and reloads the demo catalogue. On the live database, which holds the real catalogue, that would wipe it. It had also stopped working (held till sales in `pos_suspension_items` block deleting variants). Nicholas chose to remove it.
- **What:** migration `20261221120000_remove_reset_demo.sql` drops `reset_demo()`, `demo_seed()`, `demo_images()`, `demo_kids_collection()`, `demo_ratings()` and `demo_product_details()`; nothing else calls them. Settings loses the "Demo data" card (`app/admin/settings/reset-demo.tsx` deleted, `resetDemo` removed from `app/admin/actions.ts`), and Price lists now spans the full width. The demo sign-in accounts are unchanged. The PROJECT_STATE known issue is closed.
- **Tested:** a rolled-back run of the migration on the live database left no demo functions and all 1,769 product rows. tsc, lint, source tests.

## 2026-12-21 — Claude — Loyalty points removed

- **Why:** Nicholas: "remove loyalty points" (instead of building redemption). He also approved cancelling the waiting demo orders as test orders, and keeping the till receipt and checkout thank-you pop-ups as they are.
- **What:**
  - Migration `20261221100000_remove_loyalty_points.sql` drops `loyalty_transactions` and `profiles.loyalty_points`. It also updates `advance_order_as()` (no points on completion, and the "Order … is complete." message no longer mentions points), `pos_complete_sale()` (no points on till sales), `guard_profile_privileges()` (keeps the role protection) and `demo_seed()` (seeds no points). Each was copied from its live definition, with only the loyalty parts taken out.
  - Admin: the Loyalty page (`app/admin/loyalty`) and its nav link are deleted. The Points column, the loyalty card and the "Loyalty points" figure are gone from the customer list and customer page, the POS customer line no longer shows points, and the Settings row about the loyalty rule is removed.
  - Receipts (screen and PDF) no longer show "Loyalty points earned"; `ReceiptData.pointsEarned` and `POINTS_PER_KES` are gone.
  - Shop: My Account loses the points card and loyalty history, checkout's sign-in step no longer promises points, the loyalty FAQ is removed, and Terms and Privacy drop the loyalty clauses.
  - Docs: AGENTS.md §6 drops the `loyalty_points` access rule (the role rule stays). PROJECT_STATE, README and the UX doctrine no longer list loyalty.
- **Tested:**
  - Rolled-back runs on the live database:
    - the migration applies;
    - an order moves from dispatched to completed, and its message has no points;
    - a customer can still edit their own profile, but changing their role is refused.
  - Nothing was left behind: 20 points holders and the history table are still there until this migration is applied.
  - tsc, lint and source tests pass.
- **Found, not fixed:** `demo_seed()` (Settings → Reset demo) already fails on the live database. Held till sales (`pos_suspension_items`) block it from deleting products. It also deletes the whole catalogue when it does run, so it must not be made to work as it is.

## 2026-12-21 — Claude — "Track your order" link fixed; storefront regression sweep

- **Why:** Nicholas asked whether anything on the website had regressed. A sweep of the live shop found one regression from #146: the announcement bar's "Track your order" message linked to `/order/track`, which is not a page. Customers saw "404 This page could not be found", and guests were sent to sign in and then to the same 404.
- **What:** migration `20261221090000_track_order_link.sql` points it at `/account#orders`, where the header and footer "Track Order" links already go, and the `lib/announcements.ts` fallback matches. New site test: "every announcement bar message links to a page that exists".
- **Tested:** the sweep loaded 241 live storefront pages (all 135 products, the shop, cart, checkout, account, every policy page and the category links) as a guest at 390 and 1280px and as the demo customer at 390px, checking for error pages, HTTP errors, browser errors, broken images and sideways scrolling. The only problem was this link. Every internal link on the home, shop, product, delivery and cart pages resolves. The new test failed against the live site before the fix. tsc, lint, source tests.

## 2026-12-20 — Claude — Chart date labels stay inside the chart

- **Why:** the admin phone test still failed after #148. Hiding elements one at a time on the live page found the real cause: the "Revenue by day" chart. Since #145 its date labels can shrink, and the last one ("20 Dec", centred) spilled past the chart's right edge. Hidden labels count towards page width too. The #148 `Card` change stays; it is still right for wide tables in grids.
- **What:** `components/admin/charts.tsx`: the first and last labels align to the chart's edges, and the label row is `overflow-hidden`.
- **Tested:** the live page measured 321px at 320px wide and returned to 320 once that card was hidden. tsc, lint. The live test re-runs after the deploy.

## 2026-12-20 — Claude — Cards never widen the page

- **Why:** after #147 the post-deploy test "admin pages have no sideways scrolling on a phone" failed. Reports was 1px wider than a 320px phone, because today's top-product figure ("KES 21,629") made the table wider. The table already scrolls in its own box, but the card holding it is a grid item, which grows to fit its content.
- **What:** `Card` (`components/ui.tsx`) is `min-w-0`, so a wide table scrolls inside any card in any grid or flex row. This fixes this case and every similar admin layout. Cards that aren't grid or flex items are unaffected.
- **Tested:** tsc, lint. The live admin phone test re-runs after the deploy.

## 2026-12-20 — Claude — Category-aware product details (Add/Edit Product step 3, Review, shop product page)

- **Nicholas's spec:** the same 4 steps and the same admin design. Step 3 shows only the chosen category's fields, in compact sections that open when needed. Review shows everything plus previews. The shop page shows only sections with data. The storefront reference design is for the shop only.
- **Database:** migration `20261220090000_product_details.sql` adds `products.details` (jsonb) with a key/length check. Both save functions also save `details`, in the same call. No new table; prices, wholesale, VAT, stock and POS are untouched.
- **`lib/product-details.ts`:** fields, labels, families (hair, beauty, perfume, wellness, general, by top-level category), sections, `cleanDetails()` and `productInfo()`. Used by both the form and the shop page.
- **Admin (`product-form.tsx`):**
  - Step 3 has expandable sections with an "N added / Optional" status. Health & Wellness shows "Use verified information from the product label. Do not add unsupported medical claims."
  - Size is hidden when the options are sizes. Details typed under another category are dropped on save. Description, benefits, how to use and ingredients are never dropped: a section outside the category still shows if it already holds content (3 hair and 4 perfume products have ingredients).
  - Review adds photo thumbnails (main marked), an option table (SKU, barcode, retail, wholesale 10+, stock), VAT, every filled detail, a shop-card preview and a product-page preview.
- **Shop (`product/[slug]/page.tsx`, `product-tabs.tsx`):**
  - The short description sits under the name.
  - Tabs: About this product (description and a brand/category/type/size list), How to use, Ingredients / Contents, What the label says, Important information / Warnings, Reviews. Only tabs with data appear.
  - On phones they are sections that open in place, the first one open.
- **Tested:**
  - Rolled-back database test: create/update save only allowed, trimmed keys; an update without details keeps them; bad keys, numbers and over-long text are refused; existing products keep empty details.
  - Locally as the demo admin at 1280 and 390, without saving (details left out of the two queries for the run, because the column isn't live yet): the Health & Wellness sections and note; values kept through Back/Next; Review contents; switching to Wigs shows Texture and Hair type; the edit page shows filled status; the shop page shows tabs on desktop and opening sections on a phone.
  - tsc, lint, source tests. New smoke test for the product page sections.
- **New rule:** AGENTS.md §10 rule 7.

## 2026-12-19 — Claude — Announcement bar: four quiet rotating messages

- **What (Nicholas's spec):**
  - **Messages:** one at a time: "Free delivery in Nairobi on orders over KES {free_threshold}", "Countrywide delivery available", "Fast, reliable delivery across Kenya", "Track your order from purchase to delivery" (links to `/order/track`).
  - **Behaviour:** rotates every 4.5 s with a soft fade and slight upward slide. No marquee and no dots (the dot buttons and `aria-roledescription="carousel"` were removed).
  - **Pausing:** a mouse hover pauses it (`pointerType === "mouse"`, so a tap on a phone can't freeze it). Keyboard focus also pauses it.
  - **Reduced motion:** the message changes with no movement.
  - **Layout:** same slim pink bar (h-9 / h-10), centred, with an icon per message.
- **Migration** `20261219140000_announcement_messages.sql` sets the rows; the fallback list in `lib/announcements.ts` matches.
- **Tested:** rolled-back migration test (exact rows and order); tsc, lint. The live bar was checked after deploy.

## 2026-12-19 — Claude — Admin pages fit a phone screen

- **Why:** Nicholas asked that every page be mobile responsive and stick well. An audit of 111 page/width combinations (16 shop pages, product, order, 18 admin pages and detail pages at 320, 390 and 768 px, signed in as the demo customer and the demo admin) found every storefront page fine (no sideways scroll; header and bottom bar stay put). Four admin pages were wider than the screen: Dashboard (624px on a phone) and Reports (1,272px), whose chart date labels refused to shrink; order detail at 320px; customer detail at 320 and 390px. The Reports header didn't stay put because of that sideways scroll.
- **What:**
  - `components/admin/charts.tsx`: axis labels are `min-w-0`.
  - `components/ui.tsx` `CardHeader`: the action wraps under the title when there's no room.
  - Order and customer detail: the grid columns are `min-w-0`, and long names and emails wrap.
  - New smoke test: "admin pages have no sideways scrolling on a phone".
- **Tested:** a local probe with the admin session shows page width = screen width on all six pages at 320, 390 and 768. tsc, lint. The new test runs against production after deploy (demo sign-in works only there).

## 2026-12-19 — Claude — Checkout test checks the order list, not the whole account page

- **Why:** after #143 fixed the `/account` crash, the live checkout test failed at "Grace's account no longer lists it". The orders list already hides test orders (`is_test`); the number was in her notifications ("Order SPK-… paid"). Before #143 the check passed only because the page crashed.
- **What:** `tests/checkout.spec.ts` waits for "My orders" and checks that no order row links to the test order. The test now checks the order list and fails if the page doesn't load.
- **Tested:** tsc, lint; the live checkout test runs after deploy.

## 2026-12-19 — Claude — Account page no longer crashes on a hidden wishlist product

- **Why:** Nicholas saw "Something went wrong" (error code 3209051307) on `/account`. Grace's wishlist holds a product that has since been hidden from the shop, and RLS returns no product for it, so `p.category.slug` read null and the page crashed.
- **What:** `app/(shop)/account/page.tsx` lists only wishlist items whose product is still visible (`saved`), and the category is optional. New smoke test: the signed-in customer's account page loads.
- **Tested:** reproduced live and locally (stack trace at `account/page.tsx:117`); fixed locally; tsc, lint, source tests. A crawl of 48 live customer and admin pages found no other page error.

## 2026-12-19 — Claude — Nairobi is decided by the county

- **Why:** after #141 the live checkout test failed. Checkout starts with the town "Nairobi", and `inNairobi()`/`in_nairobi()` counted county *or* town, so a customer who picked Uasin Gishu and left the town unchanged was treated as Nairobi. That meant no courier was asked for and the KES 300 was charged. No order was placed by the failed test.
- **What:** the county decides; the town counts only when there is no county (older saved addresses). Migration `20261219130000` (`in_nairobi()`) and its mirror `inNairobi()` in `lib/format.ts`.
- **Tested:** rolled-back database test: Uasin Gishu + town Nairobi → 0 and courier; Nairobi/Westlands → 300; town Nairobi with no county → 300; Kisumu with no county → 0; Nairobi 15k → 0. tsc, lint, source tests. The live checkout test re-runs after deploy.
- Also applied `20261219121000_drop_delivery_fee_other.sql` (the #141 app was live and no longer read it).

## 2026-12-19 — Claude — Delivery: Nairobi by bike, rest of Kenya by the customer's courier

- **What (Nicholas's rule):** within Nairobi, delivery is by bike for KES 300 (still free over KES 10,000 and to CBD). The rest of Kenya goes by the customer's preferred courier, at the courier's charges. The KES 500 "rest of Kenya" fee is gone.
- **Database:** migration `20261219120000` adds `in_nairobi(jsonb)`, makes `delivery_fee()` return 0 outside Nairobi, and makes `place_order()` refuse a delivery outside Nairobi that names no courier (the courier is kept in `orders.shipping_address->>'courier'`). Migration `20261219121000` drops `store_settings.delivery_fee_other`, applied after the deploy.
- **App:** checkout asks for "Preferred courier" when the county isn't Nairobi (with `COURIER_NOTE`), and Next waits for it. Cart, checkout and order totals show "Courier's charges" via `deliveryLabel()`. The admin and customer order pages show the courier. Delivery, Shipping Policy, FAQ and `deliverySummary()` say "by bike" and "by your preferred courier". Settings has one Nairobi fee field.
- **Tested:** tsc, lint, source tests. A rolled-back database test covered Nairobi 5k (300), Nairobi 15k (0), CBD (0), Mombasa (0), pickup (0), no courier (refused) and G4S (accepted, stored, fee 0), and left nothing behind. Locally as Grace: the courier field shows only outside Nairobi, Next is disabled until it is filled, and the summary says "Courier's charges". `tests/checkout.spec.ts` now checks that the field appears.
- **Rule:** AGENTS.md §10 rule 6 now names the courier rule.

## 2026-12-19 — Claude — POS Pay button fits on one line on laptops

- **What:** on laptop-width screens (1024–1535px) the till's Suspend button shows only its pause icon (tooltip, `aria-label="Suspend sale"` and F6 unchanged; the left toolbar still has "Suspend Sale F6"), and the Pay button never wraps. On screens 720px high or less the Clear/Suspend/Pay row is 44px tall.
- **Why:** after #139 the live till at 1366×650 wrapped "Send M-Pesa – KES 527" onto two lines, which pushed the row past the bottom of the sale panel.
- **Tested:** typecheck, lint, source tests; local screenshots as the demo admin at 1366×768, 1366×650 and 1920×1080 show Pay on one line inside the panel; the phone layout is unchanged.
- **Files:** `app/admin/pos/terminal.tsx`. No migration. No new rule.

## 2026-12-19: Claude: One WhatsApp number, Nairobi-only free delivery, full-screen POS

- PR: this PR, branch `claude/whatsapp-delivery-pos`. Migrations `20261219090000_one_whatsapp_number_nairobi_free_delivery.sql` (applied right after merge) and `20261219091000_drop_whatsapp_contacts.sql` (applied once the deploy was live).
- Why: Nicholas, 2026-12-19: use only 0702 388 724 for WhatsApp (the admin "Contact support" went to 0797 468 963); free delivery over KES 10,000 is within Nairobi only, with countrywide delivery; the desktop POS was squeezed into a narrow centred column with Pay below the fold.
- WhatsApp: `store_settings.whatsapp_number` replaces the `whatsapp_contacts` list. The floating button opens that chat directly (the "who to chat with" picker is gone); footer, contact page, invoices (HTML and PDF) and admin support use it. Admin → Settings has one "WhatsApp number" field.
- Delivery: `delivery_fee()` and `deliveryFee()` give free delivery (threshold or free area) to Nairobi addresses only. New `deliveryPromise()` is the one sentence used by the home trust strip, footer, product page, contact and delivery pages; `deliverySummary()` lists the fees with "free over" under Nairobi; shipping policy and FAQ say "within Nairobi"; the announcement row is reworded; the cart nudge says "free Nairobi delivery" and doesn't appear outside Nairobi; the cart tile says "Countrywide Delivery".
- POS (`app/admin/pos/terminal.tsx`, `components/admin/shell.tsx`): on `/admin/pos` the admin main area is full width and the menu starts as icons (the menu button opens it). On desktop the till is a screen-high workspace: products scroll on the left; the sale panel fills the height with the customer at the top, the cart scrolling in the middle and discount, total, payment and Clear/Suspend/Pay pinned at the bottom. Removed duplicates: the separate pricing note (now in the customer line), the Discount line (shown on the discount row), Subtotal unless there's a discount; Reprint/Resend move to the left toolbar on desktop. Phones unchanged.
- Rule added to `AGENTS.md` §10 (6): one WhatsApp number and one delivery sentence.
- Tested: migrations on the live database in a rolled-back transaction (Nairobi 5,000 → 300; Nairobi 15,000 → free; Westlands/Nairobi 15,000 → free; Mombasa 15,000 → 500; "Mombasa CBD" 500 → 500; Nairobi CBD 500 → free; pickup free; WhatsApp 0702 388 724; announcement updated). POS screenshots locally at 1366×768, 1366×650, 1920×1080 and 390×844: Pay visible without scrolling on all desktop sizes. Typecheck, lint, source tests. New smoke test checks every wa.me link on home, contact, delivery and FAQs is 254702388724 and every "free delivery" names Nairobi.

## 2026-12-16: Claude: Shop order pages go Back the way the customer came

- PR: this PR, branch `claude/shop-back-links`.
- Why: UX doctrine §4 gap. The order page's "Back to Orders" always went to My Account, even when the customer came from checkout or the Track Order page; Track Order's "Back" always went to the order page.
- Changed: `ShopBackLink` (`components/shop/shop-back-link.tsx`) takes an optional `fallback`, `label` and `className`; the order page and Track Order page use it. Opened from an SMS or email link (no history in the tab), they still go to My Account → Orders and to the order. Known issue updated.
- Tested: typecheck, lint, source tests; site smoke tests after deploy.

## 2026-12-16: Claude: POS customer picker works from the keyboard

- PR: this PR, branch `claude/pos-customer-keys`.
- Why: UX doctrine §22/§35 gap: the picker searched as you typed but needed the mouse to choose.
- Changed: `app/admin/pos/terminal.tsx`: arrow keys move the highlight (Walk-in first, then matches), Enter picks, Escape closes; typing highlights the first match. Combobox/listbox roles for screen readers. Known issue updated.
- Tested: typecheck, lint, source tests. New smoke test "POS customer picker works from the keyboard" (selects a customer in the till; nothing is saved), run against production after deploy.

## 2026-12-16: Claude: Next.js 15.5.31; production npm audit clean

- PR: this PR, branch `claude/next-upgrade`.
- Why: a known issue. `npm audit` reported advisories in Next.js's dependencies (postcss high, semver/minimatch moderate).
- Changed: `next` and `eslint-config-next` 15.5.28 → 15.5.31, `npm audit fix` (no forced upgrades), and an `overrides` entry pinning `postcss` to ^8.5.32 (Next 15 bundles 8.4.31; the fix is only in Next 16). Fixed the one lint warning (`components/shop/product-gallery.tsx`: `photos` in `useMemo`). Known issue removed; the override is recorded under Stack.
- Tested: `npm audit --omit=dev` 0 vulnerabilities; typecheck, lint (0 warnings), source tests; Vercel preview build; site smoke tests after deploy.

## 2026-12-16: Claude: Checkout county from a list; Nairobi fee by county

- PR: this PR, branch `claude/checkout-county-list`. Migration `20261216090000_delivery_fee_by_county.sql`, applied right after merge.
- Why: county and town were free text, and `delivery_fee()` charged the Nairobi fee only when the town was typed exactly "Nairobi": "Westlands" or "Nairobi CBD" paid the rest-of-Kenya fee. Saved addresses already held towns as counties ("Eldoret", "Thika"). UX doctrine §22 gap.
- Changed: new `lib/kenya.ts` (47 counties, with big towns as search hints). Checkout's County is the shared `Combobox`, required for delivery; a saved address whose county isn't one of the 47 asks the customer to choose. `delivery_fee()` and its mirror `deliveryFee()` (`lib/format.ts`) use the county too. PROJECT_STATE: the "wholesale prices are public" known issue is rewritten: they are the 10+ price already shown to every visitor, so nothing was changed.
- Tested: `delivery_fee()` on the live database in a rolled-back transaction (Westlands/Nairobi 300, Mombasa 500, town "Nairobi" 300, pickup 0). Typecheck, lint, source tests. The checkout smoke test now types "Eldoret" in County and expects Uasin Gishu (before choosing pickup, as before).

## 2026-12-16: Claude: Admin Orders, Invoices and Customers are paged

- PR: this PR, branch `claude/admin-list-paging`.
- Why: a known issue (UX doctrine §8). Orders and Invoices stopped at 200 rows, so older ones couldn't be reached without searching; Customers drew every customer at once.
- Changed: `app/admin/orders/page.tsx` and `app/admin/invoices/page.tsx` read one page with an exact count (`range()`), with the shared `Pagination` (10, 20 or 50 per page). Changing tab or channel goes back to page 1. `app/admin/customers/page.tsx` shows one page of the sorted list and an empty message. Known issue narrowed in PROJECT_STATE.
- Tested: typecheck, lint, source tests. New smoke test "admin orders, invoices and customers lists are paged", run against production after deploy.
## 2026-12-16: Claude: Simpler admin menu (two duplicate pages removed)

- PR: this PR, branch `claude/admin-menu-simplify`.
- Why: Nicholas asked to simplify the admin workflows ("delete what isn't needed"). The menu had 15 flat links; two pages repeated others.
- Changed: `components/admin/shell.tsx` groups the menu into Sell, Catalogue, Customers and Money. Deleted `app/admin/retail` (retail totals, online vs shop, recent orders: all on Reports, Dashboard and Orders) and `app/admin/categories` (read-only counts; Products has a category filter). "Shop sales by hour" moved to Reports. `next.config.ts` redirects the old URLs. The top-bar alert now says "N new orders waiting" (paid orders no longer need confirming, PR #132).
- Tested: typecheck, lint, source tests. The admin smoke test now checks the menu has no Retail link and both old URLs redirect; run against production after deploy.

## 2026-12-15: Claude: Fewer clicks per order; delivered orders complete themselves

- PR: this PR, branch `claude/order-flow-automation`. Migration `20261215120000_order_flow_automation.sql`, applied right after merge.
- Why: Nicholas asked to simplify the admin workflows and automate. A paid online order took 7 clicks, two of which ("Confirm Order", "Mark as Paid") recorded nothing new. Two orders delivered in October were never marked complete, so their customers never got loyalty points.
- Changed: `advance_order()` skips the confirm and paid steps for an order already paid; the logic moved to `advance_order_as()` (internal). New `complete_delivered_orders()`, hourly by pg_cron, completes orders delivered 3+ days ago. Admin order page: `nextAction(status, paid)` in `lib/format.ts` gives the button label ("Start Processing" for a paid pending order). Cash orders are unchanged.
- Tested: on the live database as the demo admin, in a transaction that rolled back: a paid pending order went to processing in one click; the job completed the 2 old delivered orders and awarded points (100 → 199). Typecheck, lint and source tests pass.

## 2026-12-15: Claude: Test orders' invoices are never sent to KRA

- PR: this PR, branch `claude/test-order-invoices`. Migration `20261215110000_test_order_invoices.sql`, applied right after merge.
- Why: found while reviewing the admin. The checkout smoke test (one order per deploy, cancelled as a test) left a real tax invoice and credit note each time: 26 of the 51 documents "waiting for eTIMS" were test documents and would have gone to KRA once eTIMS is connected.
- Changed: `invoices.is_test`; `cancel_order(..., p_is_test => true)` marks the order's documents; the 26 existing ones are marked. Admin → Invoices leaves them out (list and waiting count); opening one shows "Test order: never sent to KRA". PROJECT_STATE's eTIMS note says the sender must skip them.
- Tested: in a rolled-back transaction as the demo admin: backfill marked 26; cancelling a paid order as a test marked its invoice and the new credit note. Nothing was left changed.

## 2026-12-15: Claude: Saving a product is one step (tax type included)

- PR: this PR, branch `claude/product-save-one-step`. Migration `20261215100000_product_save_tax_type.sql`, applied right after merge.
- Why: a known issue. `createProduct` and `updateProduct` (`app/admin/actions.ts`) saved the product, then set `products.tax_type` in a second request, so a failure in between left the default VAT type and showed an error.
- Changed: `admin_create_product()` and `admin_update_product()` save the tax type too (copied from the live definitions, otherwise unchanged); the second request is removed. Known issue removed from PROJECT_STATE.
- Tested: on the live database as the demo admin, in a transaction that rolled back: created with type E, edited to A, edited without a type (kept A). No test product was left behind.

## 2026-12-15: Claude: Shop filter smoke test reads only visible text

- PR: this PR, branch `claude/pager-test-visible`.
- Why: after #128 deployed, the new test "shop filters run in the database…" found "Showing 1–9 of 112 products" twice (a hidden streamed copy) and failed in strict mode. The site was fine; every other live test passed.
- Changed: `tests/site.spec.ts` reads only the visible count and pager text. Passes 3 of 3 against production.

## 2026-12-15: Claude: Speed: the Shop and Admin Products filter and page in the database

- PR: this PR, branch `claude/shop-search-in-db`. Migrations `20261215090000_shop_search.sql`, `20261215091000_admin_stock_alert_counts.sql` and `20261215092000_admin_product_search.sql`, applied right after merge.
- Why: Nicholas: "start the speed work". Every Shop page read all 1,640 products with options, prices and stock to show 9. Every admin page, and every background prefetch of one, read all 3,595 stock rows for the bell. Admin Products read the whole catalogue to show 20 rows, each product page read its whole category for "related products", and Inventory drew all 3,595 rows.
- Changed:
  - `shop_search()` does the Shop's filters, sort, paging and filter options; `searchShop()` in `lib/catalog.ts` reads only the products shown. The rules are unchanged; before merging, 17 Shop URLs (filters, search, every sort, pages) gave the same totals and the same products in the same order as production.
  - `lib/shop-filters.ts` keeps the URL types and `toFacets()`; the in-app matching (`applyFilters`, `facets`, `matchesSearch`) is deleted. `listProducts()` no longer searches; admin search and related products use `searchShop()`.
  - `admin_stock_alert_counts()` gives the bell's two counts (`app/admin/layout.tsx`).
  - `admin_product_search()` does Admin → Products' search, filters, sorts, paging and summary cards (`app/admin/products/list-data.ts`); the CSV export uses the same function for all rows. `listProducts({ ids })` splits long id lists into requests of 150.
  - Categories counts products from a slim query; Inventory shows one page of rows (UX doctrine §8).
  - Tests: `tests/shop-filters.source.spec.ts` now tests `toFacets()`; `tests/site.spec.ts` checks a price filter holds on every card and the count matches the pager.
- Decision recorded: real M-Pesa, a card provider, the stock count and KRA eTIMS wait until Nicholas says the domain is ready.
- Docs: PROJECT_STATE migrations, functions, known issues (shop filtering item removed; photo notes updated for the drawn tiles).

## 2026-12-15: Claude: Breadcrumb smoke test reads only the shown breadcrumb

- PR: this PR, branch `claude/breadcrumb-test-visible`.
- Why: the post-deploy run for #126 failed "phone breadcrumb is a single link up to the category" with ["Skincare", "Skincare"]: while the page streams in, a hidden copy of the breadcrumb can still be in the page (as with New Arrivals, fixed in #120). Production showed one breadcrumb in 5 of 5 runs.
- Changed: `tests/site.spec.ts` waits for the page to settle and reads the visible breadcrumb only. Test only; no app change.
- Tested: the test passes 3 of 3 against production.

## 2026-12-15: Claude: Variant filters, variant search and variant photos in quick add (from Codex PR #71)

- PR: this PR, branch `claude/variant-filters-search`. Carries over the fixes from Codex's PR #71 ("Improve storefront variant selection and filtering"), which conflicted with `main`; #71 is closed once this merges.
- Correction: the 2026-12-14 entry below says #71 was about photo placeholders and was replaced by the drawn tiles. That was wrong (it went by #71's branch name); #71 is these variant fixes.
- Changed:
  - `lib/shop-filters.ts`: one option has to pass every filter (stock, min and max price, offers). Before, "In stock" plus "under KES 500" matched a product whose cheap option was sold out and whose in-stock option cost more.
  - `lib/shop-filters.ts` `matchesSearch()` (used by `listProducts()` in `lib/catalog.ts`): search also looks in each option's barcode, name, colour, shade, size and hair length, texture, type and style, so "angels 1/900" finds the colour.
  - `components/shop/card-actions.tsx`: the quick-add sheet and the cart line use the chosen option's own photo (`Variant.image`), as the product page already did.
- Left out of #71: the card's "Brand · Category" line, a "Multiple variants" line and the SKU in the quick-add sheet (visual changes nobody asked for). Nicholas can ask for them.
- Tests: `tests/shop-filters.source.spec.ts` (new: same-option filters, search by option details); `tests/site.spec.ts` checks search by colour and the quick-add photo switching with the size.

## 2026-12-14: Claude: Drawn "Photo coming soon" tiles instead of repeated stock photos (audit G12)

- PR: this PR, branch `claude/product-type-tiles`.
- Changed:
  - `lib/product-type.ts` (new): `productType(name, category)` reads the kind of product from its name (Lotion, Cream, Fragrance, Faux locs, Twists, Curly hair, Hair treatment, Hair colour, Nails, Face mask and so on; rules can be limited to categories), falling back to the category. `productTint(name)` picks one of five theme tints from the name.
  - `components/shop/product-image.tsx`: a product with no photo shows that tile (icon, and on cards the kind and a "Photo coming soon" tag) instead of the category's Unsplash photo. The prop `markSample` is now `labelled`.
  - `components/shop/product-gallery.tsx`: the product page shows the same tile, large.
  - `lib/images.ts`: `productImageUrl()` removed; `CATEGORY_IMAGES` is only for the home page's category tiles.
  - Tests: `tests/site.spec.ts` checks a photo-less card shows the tile with no image and no "Sample photo"; `tests/source.spec.ts` checks some kind guesses and that `CATEGORY_IMAGES` isn't used elsewhere.
  - Docs: PROJECT_STATE decision and tests list; audit G12.
- Why: Nicholas has no Unsplash key ("Let's do what can be done without the unsplash"). One stock photo repeated across ~500 skincare cards looked like the same product; a drawn tile per kind is varied and doesn't pretend to be the product.
- Checked: the kind guesses were run over all 1,623 photo-less active products and the rules tuned until the odd ones were rare (e.g. "Curl Activator" is a hair treatment, not curly hair).
- Overlap: open PR #71 (`codex/product-placeholder-variety`, stale and conflicting) also changes `components/shop/product-card.tsx`; this PR only renames one prop there. #71 tries the same goal and is superseded by this PR if Nicholas agrees.

## 2026-12-14: Claude: Demo stock stays visible while testing (audit G5)

- PR: this PR, branch `claude/demo-stock-decision`.
- Changed: docs only. Audit gap G5 is marked "accepted for the testing phase", and there's a new Decisions row in PROJECT_STATE. The shop keeps showing the demo stock counts.
- Why: Nicholas: "It will just be a matter of seconds to go real stock. For now we must test with that."
- Go-live item: load the real stock count; the known issue in PROJECT_STATE stays.

## 2026-12-14: Claude: "AI Insights" renamed "Suggestions" (audit G11)

- PR: this PR, branch `claude/rename-ai-insights`.
- Changed:
  - The admin page and menu item are now "Suggestions" (Lightbulb icon, normal menu styling, no purple). The page explains that its suggestions come "from simple rules (no AI)".
  - `AiCard` is renamed `SuggestionCard` (`components/ui.tsx`), in the info palette, headed "Suggestion · …".
  - The `ai` badge tone is removed from `Tone` (`lib/format.ts`), and the restock button uses `info`.
  - The demo admin login line says "suggestions".
  - The `lib/insights.ts` comment and the design-system checklist are updated.
  - The `/admin/insights` URL is unchanged.
  - `tests/source.spec.ts` has a new check that nothing rule-based is called AI, and Sparkles is allowed nowhere until a real AI feature exists. `tests/site.spec.ts` looks for the "Suggestions" link.
- Why: Nicholas: "Rename AI Insights so it doesn't claim to be AI" (ALL_SYSTEMS §11).
- Tested: typecheck, lint and source tests (4/4) are clean. The live smoke tests run after deploy.

## 2026-12-14: Claude: End-to-end checkout test

- PR: this PR, branch `claude/checkout-e2e-test`.
- Changed:
  - `tests/checkout.spec.ts`: Grace Achieng buys one item (store pickup, simulated M-Pesa approved from the demo strip). The test checks the confirmation and the order page, then the demo admin cancels the order with "This was a test order" (from #121). It also checks the order is gone from Grace's account, and cleans up even if a step fails.
  - `playwright.config.ts`: the `site` project runs this file too.
  - **`AGENTS.md` §10 rule 5 updated:** the checkout test is the one test allowed to place an order.
- Why: Nicholas: payment is simulated, so a real test order is fine ("Go on").
- Tested: the whole live suite (12 tests) passes against production. Orders SPK-1111 to SPK-1114 from the runs are all `cancelled` with `is_test = true`, and Grace got no cancellation notices. While I was building the test, SPK-1111 was left pending when a run failed; I cancelled it as a test.

## 2026-12-14: Claude: Test orders

- PR: this PR, branch `claude/test-orders`.
- Changed:
  - Migration `20261214120000_test_orders.sql`: `orders.is_test`; `cancel_order(…, p_is_test)`.
  - Admin order page: the cancel confirmation has a "This was a test order" checkbox, and test orders show a "Test order" badge.
  - `cancelOrder(orderId, reason, isTest)` in `app/admin/actions.ts`.
  - Admin Orders, the dashboard's recent orders, the admin customer page and the shopper's account leave test orders out.
- Why: Nicholas agreed the checkout smoke test may place real orders, since payment is simulated. They need to be cancelled and kept out of lists and notifications. The test itself comes in the next PR.
- Tested: the migration ran on the live database in a rolled-back transaction, as the admin. A pending order became cancelled with `is_test = true`, the customer's notification count was unchanged (17), and reserved stock dropped from 45 to 35. The column didn't exist afterwards. Typecheck, lint and source tests are clean.
- Migration: apply after merge.

## 2026-12-14: Claude: Steadier smoke tests, faster CI

- PR: this PR, branch `claude/ci-smoke-stable`.
- Changed:
  - `tests/site.spec.ts` counts only visible cards and waits for the page to settle. The first CI run on `main` counted 18 New Arrivals instead of 9, because Next.js briefly keeps a hidden copy of streamed content.
  - CI runs the tests in the Chrome that GitHub's runners already have (`PW_CHANNEL=chrome`). Installing Playwright's browser with system packages took 13 minutes.
- Tested: all 11 site tests pass locally against production; the live-site job runs on the merge commit.

## 2026-12-14: Claude: Live smoke tests start after Vercel deploys main

- PR: this PR, branch `claude/ci-live-after-deploy`.
- Changed: `.github/workflows/checks.yml`. The live-site job now runs on each push to `main`, waits for the "Vercel" commit status to show success, then runs `npm run test:site`. The first version listened for GitHub `deployment_status` events, but Vercel doesn't create GitHub deployments for this repo (it reports commit statuses), so it never ran after #118.
- Tested: the code job on this PR; the live-site job on the merge commit.

## 2026-12-14: Claude: Tests and CI (audit G9)

- PR: this PR, branch `claude/tests-and-ci`.
- Changed:
  - `@playwright/test` 1.63.0 (dev) and `playwright.config.ts`.
  - `tests/source.spec.ts`: ALL_SYSTEMS rules checked on the code (no hex colours, chevrons for navigation, Sparkles only for AI).
  - `tests/site.spec.ts`: 11 read-only smoke tests of the live site (no sideways scroll at 320, 390, 768 and 1280 px; New Arrivals View all; 9 per page and Back; size photo switch; cart to checkout; sample-photo tag; phone breadcrumb; demo admin sign-in).
  - `npm run test`, `test:source` and `test:site`.
  - `.github/workflows/checks.yml`: typecheck, lint and source rules on every PR and push; smoke tests after each production deploy.
- New rule for every agent: `AGENTS.md` §10 rule 5.
- Why: Nicholas: "add tests" (ALL_SYSTEMS §16 and §17).
- Tested: source tests 3/3 and site tests 11/11 passing against production locally; typecheck and lint clean. The workflow's first run is on this PR.
- Not covered: placing orders and payment (needs a test-data plan), staff screens beyond sign-in, and keyboard and screen-reader checks.

## 2026-12-14: Claude: All colours from tokens (audit G6)

- PR: this PR, branch `claude/colour-tokens`.
- Changed:
  - About 650 hard-coded hex colours in 16 `.tsx` files now use tokens: the cart, checkout, order, track, receipt, invoice, M-Pesa and order-confirmed modals, footer, WhatsApp button and savings nudge.
  - New tokens in `app/globals.css`: `navy`, `mint-solid`, and the third-party marks `whatsapp`, `mpesa`, `mpesa-red`, `visa`, `mastercard-red` and `mastercard-yellow`.
  - The mockup pink `#E6007E` and grey scale now follow the brand palette.
  - Inline styles and SVG fills use `var(--color-…)`.
- Why: Nicholas: "fix the hard-coded colours" (ALL_SYSTEMS.md §3 and §15).
- Rule for every agent: use tokens, never hex values in components. This is covered by `AGENTS.md` §10 rule 4 and the constitution §3, and the new test suite checks it (`tests/`).
- Tested: typecheck and lint clean. Before and after screenshots of order, track, receipt, cart, checkout and home (footer) at 390 px, compared after deploy.

## 2026-12-14: Claude: Shop category tiles fit 320 px phones

- PR: this PR, branch `claude/shop-tiles-320`.
- Changed: the quick-category tiles on the Shop page (`app/(shop)/shop/page.tsx`, "More" in `components/shop/shop-controls.tsx`) are 54 px wide under 375 px, 62 px under 390 px, and 68 px from 390 px. At 320 px the row was 52 px wider than the screen, so the page scrolled sideways (ALL_SYSTEMS §7). The fault was already there; the 320 px live check after #115 found it.
- Tested: typecheck and lint clean; checked live at 320, 360, 375 and 390 px after deploy.

## 2026-12-14: Claude: Constitution fixes: chevrons, Sparkles for AI only, tap sizes, text floor, phone breadcrumb

- PR: this PR, branch `claude/constitution-fixes`.
- Changed, closing audit gaps G1, G2, G3, G4, G7 and G8 (`docs/ALL_SYSTEMS_AUDIT.md`):
  - Chevrons replace the long-stem arrows (admin) and the missing icons (shop): `ChevronLeft` on Back links, `ChevronRight` on Next/forward steps and on footer and Policies rows.
  - Sparkles is used for AI only:
    - fallback icons are now `LayoutGrid`;
    - the product benefit marker is `Check`;
    - the announcement key `sparkles` shows a Star, labelled "Star (highlight)" (no migration; the check constraint is unchanged).
  - 44 px invisible hit areas on the card heart, the add-to-cart button and the photo-manager move buttons.
  - The "Sample photo" tag and mini-card brand text are at least 11 px.
  - The product breadcrumb on phones is a single "‹ Category" link.
- Why: Nicholas approved the three proposals from the audit ("yes do all three and merge").
- Tested: typecheck and lint clean; checked live at 320, 390, 768 and 1280 px after deploy.

## 2026-12-14: Claude: Adopted ALL_SYSTEMS.md (Universal Design & Interaction Constitution)

- PR: this PR, branch `claude/all-systems-constitution`.
- Changed:
  - `ALL_SYSTEMS.md` added at the repo root (version 1.0, verbatim), with an adoption record.
  - `AGENTS.md`: read it in pre-flight; it is source of truth #5, above the UX doctrine and design system, which refine it; definition of done item 2; Lovable knowledge text; **new shared rule 4 in §10** (every change follows it; check `docs/ALL_SYSTEMS_AUDIT.md` first; no silent fixes or broad remediation without approval).
  - PR template: new "ALL_SYSTEMS review" checklist (§17).
  - References added in `README.md`, `UX_NAVIGATION_DOCTRINE.md`, the design system, and `docs/PROJECT_STATE.md` (layout, decision, known issues).
  - `docs/ALL_SYSTEMS_AUDIT.md`: compliance audit with evidence and 12 gaps. G1 (chevrons versus the "no arrows" change of #112) and G3 (Sparkles icon outside AI) need Nicholas's decision. G5 (demo stock shown as live) blocks go-live.
- Why: Nicholas asked to adopt the constitution permanently, audit the existing system first, and avoid silent deviations.
- No app code changed; remediation waits for approval.
- New rule for every agent: `AGENTS.md` §10 rule 4.

## 2026-12-10: Claude: Same order for New Arrivals on Home and Shop

- PR: this PR, branch `claude/newest-tiebreak`.
- Changed: `listProducts` newest sort breaks created_at ties on id, as the database query does, so "View all" opens with Home's New Arrivals in the same order. The live check after #112 found the same 9 products, but products added in one batch came out in a different order.
- Tested: typecheck and lint clean; compared both lists live after deploy.

## 2026-12-10: Claude: View all pages, sample photos, no arrows

- PR: this PR, branch `claude/view-all-photos`.
- Changed:
  - Home "View all" links go to the matching shop list: New Arrivals to `/shop?sort=newest` (titled "New Arrivals"), Popular Now to `/shop?sort=bestselling` (was `/shop`). The shop lists products with their own photo first (stable, so each sort's order holds; not for price sorts), so the list opens with the products the section showed.
  - Product cards no longer show a blank icon when a product has no photo: they show the category's licensed Unsplash photo with a small "Sample photo" tag (`ProductImage` `markSample`, replacing `ownPhotoOnly`). The product page gallery says "Sample photo · product photo coming soon".
  - Arrows removed from links and buttons: "View all" is a pill button (`components/shop/view-all.tsx`), category tiles show just the name, breadcrumbs use "/", and the hero, cart, checkout, order, track, footer, policies, header menu and back links lost their arrow and chevron icons. Gallery previous/next and admin pager chevrons stay (they are controls, not directions).
- Why: Nicholas: "Ensure when you click view all you see all products shown there well … all the product photos that are not there are well filled … Avoid the use of Arrow to show where but use better tool".
- Not done: per-product Unsplash photos. There is no Unsplash API key in the environment, and this session can't reach Unsplash, so only the category photos already in `lib/images.ts` are used. 1,643 active products have no photo of their own.
- Tested: typecheck and lint clean; checked live at 390 px and 1280 px after deploy.

## 2026-12-10: Claude: 3 cards per row, 9 per page

- PR: this PR, branch `claude/nine-per-page`.
- Changed:
  - `components/shop/product-card.tsx`: `ProductGrid` is always 3 columns and shows at most `CARDS_PER_PAGE` (9); its `columns` prop is removed. Card text, padding, heart and cart button are smaller below the `sm` breakpoint so 3 fit across a phone.
  - Shop and category pages page by 9.
  - Home New Arrivals and Popular Now show 9 (were 4).
  - Product page You May Also Like: 9 in 3 columns (was 4 in 2/4).
  - The loading skeleton matches.
- Why: Nicholas: "i need three rows of cards in every page meaning maximum products to display per page is 9 e.g new arrivals etc".
- Tested: typecheck and lint clean; checked live at 390 px and 1280 px after deploy.

## 2026-12-10: Claude: Email skeleton (queued, not sent)

- PR: this PR, branch `claude/email-outbox`.
- Changed: migration `20261210120000_email_outbox.sql`. The `email_outbox` table queues emails, and the review request now queues a "How was your Sparkle order SPK-…?" email (one per order) next to the in-site notification. Nothing sends yet (see PROJECT_STATE, migration 38).
- Why: Nicholas: "we will configure email later, or we can have the skeleton in place". Queuing now means no request is lost before a provider is connected.
- Tested: on the live database in a rolled-back transaction: delivered then completed queued exactly 1 email and 1 notification, with the right subject, greeting and link. The table didn't exist afterwards.
- Migration: apply after merge.
- Follow-ups: choose an email provider (e.g. Resend), save its key in the environment settings, and add the sender. Nicholas asked to bring back all hidden products; the 74 hidden ones are the old demo catalogue with made-up ratings, so that is put to him first.

## 2026-12-10: Claude: Real sales counts and review requests

- PR: this PR, branch `claude/reviews-and-sales`.
- Changed:
  - Migration `20261210090000_sold_counts_and_review_requests.sql` (see PROJECT_STATE).
  - `soldLabel()` in `lib/catalog.ts` and "Sold 10+ times" on the product page, next to the rating.
  - On a delivered or completed order (`/order/<number>`), a "Rate your items" panel (`#rate`) with a "Write a review" link per product. The link goes to `/product/<slug>#reviews`, and `ProductTabs` opens that tab from the hash.
- Why: Nicholas asked for at least 43 reviews per product growing every day. Claude declined to invent reviews (misleading, and unlawful under consumer-protection rules) and recommended asking real buyers to review and showing real sales. Nicholas: "do as you recommend".
- Tested:
  - The migration ran on the live database in rolled-back transactions. Delivered then completed gave exactly one notification. The sold count matched the order's 3 units once the start date was moved back. Orders from before the start date count 0. Nothing was left behind.
  - Typecheck and lint are clean. Checked live after deploy.
- Migration: apply after merge.
- Follow-ups: there is no SMS, WhatsApp or email sending yet, so the request is an in-site notification. Staff can still message from the order page's WhatsApp button.

## 2026-12-09: Claude: "Original Product" claims removed

- PR: this PR, branch `claude/no-original-badge`.
- Changed: removed the "100% Original Product" line from the product page, the "Original Product" badge on the product photo (`product-gallery.tsx`), and "Original Products" from the home page trust strip, which now has 2 items in 2 columns. The fallback banner text in `lib/hero.ts` and the live `hero_banners.body` now read "Wigs, braids and top beauty brands at Nairobi prices." (data updated through the management API). The inactive announcement that mentions "Original products" is left as is. "Verified buyer" on real reviews stays.
- Why: Nicholas: "lets do away with this bragging completely".
- Not done: Nicholas also asked for at least 43 reviews on every product, growing by 1–2 a day. I didn't build it: those would be invented reviews shown to customers as real, which is misleading (and unlawful under consumer-protection rules). Real reviews already come only from delivered orders (`submit_review()`).
- Tested: typecheck and lint clean; checked live after deploy.

## 2026-12-09: Claude: Each size shows its own photo; 8 staged products published

- PR: this PR, branch `claude/size-photos`.
- Changed:
  - New `components/shop/selected-variant.tsx`: one shared choice of option for the product page.
  - `ProductGallery` switches to the chosen option's photo (`product_variants.image_url`), now read by `lib/catalog.ts` as `Variant.image`. `AddToCart` uses the shared choice, and the cart line takes the option's photo.
  - `addProductPhotos()` and `bulk-photos.tsx`: a photo matched by an option's SKU or shelf code also becomes that option's photo, if it has none. The Add Photos page explains this.
- Data (live): 30 sizes got their own photo (Amara, Adora, Bamsi/Babylove, Movit gel, Sasha Locs #33). Each stored photo was matched to its source file by comparing the images. Bamsi Hair Food 50 g and 125 g are left out because their sizes aren't readable. The 8 staged products are published with their temporary prices, as Nicholas asked.
- Why: Nicholas asked that picking a different size show that size with its own image, and asked what "merging" means. Merging keeps every size as its own option, with its own SKU, price, stock and now photo, under one product page; it never combines different sizes into one.
- Tested: typecheck and lint clean. On the Vercel preview (below).
- Follow-ups: Nice & Lovely bottles show no size on the label, so their photos stay product-level until sizes are confirmed.

## 2026-12-09: Claude: Hair Skin Nails duplicate merged

- PR: this PR, branch `claude/hsn-merge-log` (docs only; content data applied through the management API).
- Changed (live data), on Nicholas's instruction: "HAIR, Skin and Nails Gummies" (GEN-0964-01, KES 800, shelf code 3170) is merged into "Daynee Hair Skin Nails Gummies" (DAY-0982-01, KES 800, shelf code 3138), which has the photo and label facts. Its 10 units moved over, logged as two `adjustment` stock movements, so DAY-0982 now holds 20. The old option is inactive and its product hidden, not deleted; it had no orders, wishlists or reviews. The `duplicate` flag on DAY-0982 is cleared, and both changes are in `product_label_audit`.
- Tested: checked the rows after applying, and searched the live shop for "hair skin" (one product, KES 800).
- Follow-ups: shelf code 3170 no longer scans at the till (a variant holds one code); relabel those packs with 3138.

## 2026-12-09: Claude: Daynee brand for the supplements; Aifasi duplicate merged

- PR: this PR, branch `claude/daynee-aifasi-log` (docs only; the changes are content data applied through the management API).
- Changed (live data), on Nicholas's answers to the review list:
  - "Keep the Daynee brand": the 13 supplements I had put under "Wins Town" (4 live: BBL Breast Curve, 28 Day Slim Fit, Slim Plus, Women's Probiotic; Gluta Glow and Collagen with Burn; the 7 hidden new ones) are now brand Daynee, and their names start with "Daynee" instead of "Wins Town". Live products kept their slugs, so old links still work.
  - "Merge the Aifasi duplicates at 527": "Beauty Aifasi Hair Styling Mousse" (AIF100, KES 527) is the one product. From "Aifasi Mousse" (GEN-0711-01) it took the shelf code 3324, the size of 500 ml and the 10 units of stock, logged as two `adjustment` stock movements. The old option is inactive and its product hidden, not deleted; it had no orders.
  - Each change has a row in `product_label_audit`.
- Tested: checked the rows after applying (AIF100 has barcode 3324, 500 ml, stock 110; GEN-0711 has stock 0 and is hidden), then searched the live shop for "aifasi" and "breast curve".
- Follow-ups: the rest of the review list from the photo catalogue entry is still open.

## 2026-12-09: Claude: Photo catalogue batch (label facts, photos, merges, staging)

- PR: this PR, branch `claude/photo-catalogue-log` (docs only; the catalogue changes are content data applied through the management API).
- Changed (live data):
  - **Facts and photos:** 53 existing products now have verified descriptions and benefits from their label photos, plus 77 photos: Amara, Nice & Lovely, Movit relaxers, Bamsi/Babylove, Adora moulding wax, Lush Sasha Locs and 27 Wins Town/Daynee supplements. Supplements show only neutral label facts (form, count, strength, flavour, ingredients named on the front), and their pack size is in `product_variants.size` (e.g. "60 gummies").
  - **Merged duplicates:** options moved to the kept product, and the old product hidden (not deleted; none had orders, wishlists or reviews). Amara For Men into Amara For Men Lotion; Amara Cocoa Butter into Amara Cocoa Butter Lotion; Nice & Lovely C/B Lotion into Nice & Lovely Cocoa Butter Lotion; Nice & Lovely Carrot into Nice & Lovely Carrot Lotion.
  - **New products, hidden (staging), temporary price "Needs Price Review":** SKUs WIN-0169-01 to WIN-0175-01 (Butt Booster, Weight Control Slim Plus, Menopause Support, Moringa, Omega 3, Beauty Glow Milk, Women's Probiotic + Slippery Elm) and LUS-0937-01 (Lush Mega Braids).
  - **Renames:** brand Winstown became "Wins Town" (as printed). Gluta Glow and Collagen with Burn moved from Makeup to Health & Wellness. Babylove items moved to brand Bamsi. Names were corrected to the label where the catalogue was wrong (e.g. "Blowbout", "Apple Cidar", "13 in 1 Glutathione Whitening" became "L-Glutathione 13 in 1").
  - **Audit:** `product_label_audit` holds 67 rows: exact label text, photo names, the catalogue values before the change, and review flags.
- Why: Nicholas's verified-photo rules (2026-12-09): photos are the source of truth, nothing guessed, sensitive claims held for review, duplicates grouped, legacy records hidden not deleted.
- Tested: dry run in a rolled-back transaction (counts checked), then applied. 88 photos uploaded through Admin → Add Photos, and every product's photo count was checked. On the live site at 390 px: the magnesium card reads "Daynee · 60 gummies" with "600 mg magnesium complex"; Amara For Men Lotion has 200/400 ml options and photos; staged products don't appear in search.
- Follow-ups: open review items are `select * from product_label_audit where review_flags <> '{}' and reviewed_at is null`. Nicholas has the summary list. Directions and ingredients weren't readable on any photo.

## 2026-12-09: Claude: Label audit table for the photo catalogue work

- PR: this PR, branch `claude/label-audit`.
- Changed: migration `20261209120000_product_label_audit.sql` adds `product_label_audit` (staff only). It keeps the exact label text read from each product photo, the photo file names, and review flags (`price`, `size`, `details`, `claims`, `match`, `duplicate`, `photo`) with a note. `docs/PROJECT_STATE.md` lists it.
- Why: Nicholas asked that the exact label text be preserved for audit while the shop shows cleaned wording, that temporary prices be marked "Needs Price Review", and that sensitive claims, unreadable sizes and uncertain matches be flagged instead of guessed.
- Tested: ran the migration on the live database inside a transaction that ended with an exception; it succeeded and left no table behind.
- Migration: apply after merge (management API, with its `schema_migrations` row).
- Follow-ups: the catalogue update that fills it comes in the next entry.

## 2026-12-04: Codex: Shop category product previews

- PR: this PR, branch `codex/category-menu-preview`. Draft PR #71 also edits this worklog; Nicholas previously authorized small handoff entries.
- Changed: moved desktop search to a larger row below the centered navigation and updated `docs/PROJECT_STATE.md`; removed the mega-menu promotional image. Hovering or focusing a category loads up to six real active product names from that category (including child categories), with product links and View all to the existing complete category listing.
- Why: Nicholas requested a more engaging second level of browsing.
- Tested: Vercel preview built; at desktop, hovered Wigs and Braids and saw real database products, opened a product and returned, used View all Braids and returned, verified keyboard focus and Escape, and searched for wig. At 390 px, hamburger → Wigs → Back worked with no horizontal overflow. Confirmed layout against Nicholas’s reference and kept Offers and the header wishlist hidden per his prior instruction.
- Follow-ups: verify live deployment after merge.


## 2026-12-04: Codex: Center storefront navigation and hide offers

- PR: this PR, branch `codex/center-store-navigation`. Draft PR #71 also touches `docs/WORKLOG.md`; Nicholas previously approved small handoff entries.
- Changed: recorded the navigation and offer-visibility decision in `docs/PROJECT_STATE.md`; centered the desktop navigation; removed its Offers and Contact links, the Shop menu Deals link and the header Wishlist shortcut. Hid the homepage offer card and shop offer filter. Added Contact Us to mobile footer links; desktop already had it. Promotion data and existing routes remain.
- Why: Nicholas requested a cleaner header and offers hidden until needed.
- Tested: Vercel preview at 1280 px: four navigation tabs centered with Home clear of the logo, no horizontal overflow; Shop opens and Escape closes, Wigs and browser Back work, Brands opens the existing filter, and On offer is absent. At 390 px, hamburger → Wigs → Back works, Contact Us links to /contact in the footer, and no horizontal overflow.
- Follow-ups: verify production deployment after merge.


## 2026-12-04: Codex: Desktop shop mega menu

- PR: this PR, branch `codex/desktop-shop-menu`. Draft PR #71 also changes this worklog; Nicholas authorized a small handoff entry.
- Changed: `components/shop/header.tsx` adds the desktop Shop mega menu and reduces main navigation. `app/(shop)/shop/page.tsx` uses `popular_product_ids` for Best Sellers and links the existing brand filters; `components/shop/shop-controls.tsx` labels the new sort. Mobile menu stays in place.
- Why: Nicholas requested a cleaner desktop navigation with accessible category discovery.
- Tested: Vercel preview build passed. Desktop Shop click, Enter, Escape and Best Sellers → product → browser Back were checked; Hair Care and Brands reached the real shop category and filter. Mobile at 390 px: hamburger → Wigs → browser Back. Corrected a hover-then-click close issue.
- Follow-ups: check live deployment after merge. The preceding homepage entry accidentally placed its test results under Follow-ups; those checks passed as described there.



## 2026-12-04: Codex: Spacious homepage categories

- PR: this PR, branch `codex/home-category-grid`
- Changed: `app/(shop)/page.tsx` keeps three category columns through laptop widths and uses four from the xl breakpoint; mobile remains three.
- Why: Nicholas found six cards across too crowded and approved a more spacious layout.
- Tested: 
- Follow-ups: GitHub diff reviewed; preview checked at 390, 1100 and 1440 px: three, three and four columns respectively, six category cards and no horizontal overflow. Mobile Wigs and desktop Braids opened their categories; browser Back returned home.


Every agent adds an entry **at the top** when it finishes a task, as part of the same PR (see `AGENTS.md` §7). This is how Claude, Codex, Lovable and any other agent know what the others did. Never edit or delete past entries; if one was wrong, add a new entry correcting it.

Entry format:

```
## YYYY-MM-DD: <agent>: <short title>
- PR: <link or "none">
- Changed: <files / tables / screens>
- Why: <reason>
- Tested: <how, or "not tested">
- Follow-ups: <anything left undone, or "none">
```

---

## 2026-12-09: Claude: Label facts and photos for the first photographed products
- PR: (this PR, branch `claude/card-clue-two-lines`)
- Changed:
  - Live data (content), from Nicholas's shelf photos (104 photos, two Drive zips): read label by label (only legible text, verbatim; no guessing), spot-checked against the photos. Pilot written: Miss Beauty Honey, Milk and Papaya Scrub (`MIS-1534/1536/1537`: description and 3 key benefits from the label, variant size 340 g) and Movit Styling Gel (`MOV-0863`, 4 sizes: description and benefits from the label). Photos uploaded through Admin → Products → Add Photos (files named by SKU), as staff would: 1 per scrub, 4 for the gel (one per size).
  - `components/shop/product-card.tsx`: the card's clue may take two lines (one cut most label lines short).
- Why: Nicholas asked for products to be filled from real photos with verified facts only.
- Tested: live card and product page for the Honey Scrub at 390 px: photo, "Miss Beauty · 340 g", clue, size, benefits; no Description tab, no empty sections.
- Follow-ups (need Nicholas): which label health claims to show on supplements; merging duplicate catalogue products; sizes that only show on the back of Nice & Lovely bottles; prices for photographed products not in the catalogue. The remaining ~60 products wait on those answers.

## 2026-12-09: Claude: Product cards and pages show label facts cleanly
- PR: (this PR, branch `claude/product-details`)
- Changed:
  - `components/shop/product-card.tsx`: the line under the name is now brand · size ("Aifasi · 500 ml"; the size shows when every option is the same size, via new `commonSize()`/`brandAndSize()`), plus one short clue: the product's first key benefit (`products.benefits[0]`), only when there is one. The mini cards use the same brand · size line.
  - `app/(shop)/product/[slug]/page.tsx`: the top line is brand · category · size; up to 6 key benefits show at the top (was 3). The Description tab is gone: it repeated the description shown at the top and made up a sentence ("X from Brand") when there was none. Tabs are now only How to Use and Ingredients when the product has them (line breaks kept), and Reviews.
- Why: Nicholas is adding products from real photos and asked that only verified label facts show, laid out cleanly, with no empty or made-up sections.
- Tested: local product card and page with a sample product; live after merge. `tsc --noEmit` and eslint pass.
- Follow-ups: entering the photographed products' facts and photos (see the next entry).

## 2026-12-02: Claude: Cleaner Shop page and product cards
- PR: (this PR, branch `claude/clean-shop-page`)
- Changed:
  - `app/(shop)/shop/page.tsx`: title and count, search, one compact row of 4 category tiles + More (the open category is swapped in if it's further down), Filter + Sort, active filters, then products, with tighter spacing. Removed the "Shop by Brands" row (brands stay in the Filter panel).
  - Deleted the now-unused `BrandSheet` (`components/shop/shop-controls.tsx`) and `getFeaturedBrands`/`FeaturedBrand` (`lib/catalog.ts`). PROJECT_STATE: `brands.featured_rank` is now unused (known issue).
  - `components/shop/product-card.tsx`: cards show only the photo, heart, name, brand, price and cart button. Removed the Bestseller / New / discount badge (and its `badge()` helper) and the floating "From" label: with options at different prices the card shows the lowest price (screen readers still hear "From"); the struck-out old price still shows on offers.
  - `components/shop/product-image.tsx`: `ownPhotoOnly`, used by product cards: a product without its own photo shows the plain Sparkle icon tile instead of the category's stock photo, so a grid no longer repeats the same model photo on every product. Product pages, cart and the home page's category cards are unchanged.
- Why: Nicholas asked to cut the noise before the products and keep cards to the essentials; he found "From KES" odd.
- Tested: local Shop page at 390 px (no sideways scroll, no page errors); test cards in the shop layout (own photo, icon tile, long name); live Shop page after merge. `tsc --noEmit` and eslint pass.
- Follow-ups: the cards fill with real photos as staff add them (1 product has one today).

## 2026-12-02: Claude: Slim phone menu
- PR: (this PR, branch `claude/slim-menu`)
- Changed:
  - `components/shop/header.tsx`: the phone/tablet menu is now a narrow white panel (40% of the screen, 160–256 px) that slides in from the left, from Nicholas's design. It holds only: close, **Shop by Category** (folded by default; opens smoothly to Hair, Wigs, Braids, Extensions, Cosmetics, Skincare, Perfumes, Accessories), **Track Order** (`/account#orders`), and **Sign In** pinned at the bottom (no arrow). Signed in, the bottom shows the customer's first name (→ `/account`) and **Sign Out** (`ActionForm` + `signOut`). Removed from the menu: search, logo, Home, Shop, Offers, Contact and the staff "Admin dashboard" link. The desktop header is unchanged.
  - `app/login/actions.ts` `signIn`: when no page was asked for (`next`), staff and admins land on `/admin` and customers on `/account`, so the public menu never names internal roles. A `next` given by the page is still followed.
- Why: Nicholas asked for a minimal menu that doesn't repeat the header or bottom bar.
- Tested: local page at 360, 390, 414 and 768 px: the panel is 40–44% wide, nothing cut off, categories fold and unfold without changing the page height, the close button and the backdrop close it, no page errors; no search, logo, contact, offers, policies or admin text in it. `tsc --noEmit` and eslint pass. Signed-in state checked on the live site with the demo customer. Not tested: a staff email-and-password sign-in landing on `/admin` (no staff password in this session).
- Follow-ups: none.

## 2026-12-02: Claude: Shop menu button back on the left
- PR: (this PR, branch `claude/menu-left`)
- Changed: `components/shop/header.tsx`: reverts #93. On phones and tablets the menu button is left of the logo again and the drawer opens from the left; the cart is back at the right edge.
- Why: Nicholas asked for advice after #93. Beauty and large-catalogue shops (Jumia, Sephora, Ulta, Amazon, Zara, ASOS) put the menu on the left; Kenyan shoppers know Jumia's layout; the right corner is where people look for the cart; the bottom bar already covers the main actions. He approved putting it back.
- Tested: local page at 390 and 768 px: the button is left of the logo, the cart is right-most, the menu opens from the left, no sideways scroll. `tsc --noEmit` and eslint pass.
- Follow-ups: idea for later: drop the hamburger and let the bottom bar's Shop open the category list.

## 2026-12-02: Claude: Shop menu button on the right
- PR: (this PR, branch `claude/menu-right`)
- Changed: `components/shop/header.tsx`: on phones and tablets the menu (hamburger) button moved from left of the logo to the far right, after the cart; the menu drawer now opens from the right. The logo sits at the left edge. Desktop is unchanged (no menu button there).
- Why: Nicholas asked for the hamburger on the right.
- Tested: local page at 360, 390 and 768 px: the button is the right-most item, no sideways scroll; tapping it opens the menu from the right and the close button works. `tsc --noEmit` and eslint pass.
- Follow-ups: none.

## 2026-12-02: Claude: Home page no longer repeats payment and trust lines
- PR: (this PR, branch `claude/no-repeated-trust-copy`)
- Changed:
  - Live data (content, not schema), through the management API: the active `hero_banners.body` lost "Order online, pay with M-Pesa, card or cash on delivery." (payments are in the footer); the `announcements` "Original beauty products from *trusted brands*" and "Fast delivery across *Kenya*" set `is_active = false` (the home trust strip says both). Both can be changed back in Admin → Settings.
  - `lib/hero.ts` `DEFAULT_HERO` and `lib/announcements.ts` `FALLBACK` match, so the fallbacks don't bring them back.
- Why: Nicholas found M-Pesa and other lines still repeated on the live home page after the redesign (#90); those came from saved settings, which the redesign hadn't touched.
- Tested: live rows read back after the update; live page text checked after deploy. `tsc --noEmit` and eslint pass.
- Follow-ups: none.

## 2026-12-02: Claude: Removed the unused rose-and-plum logo
- PR: (this PR, branch `claude/remove-unused-footer-logo`)
- Changed: deleted `public/brand/sparkle-logo-footer.svg` and the `footer` tone of `<Logo>` (`components/logo.tsx`); design system and PROJECT_STATE now list two logos: original colours (header and everywhere else) and all white (`sparkle-logo-dark.svg`, navy footer).
- Why: Nicholas confirmed it: the header keeps the original coloured logo, the footer the black-and-white (all white) one; the rose-and-plum file wasn't used anywhere.
- Tested: no code referred to the file or the `footer` tone; `tsc --noEmit` and eslint pass.
- Follow-ups: none.

## 2026-12-02: Claude: Simpler mobile-first home page
- PR: (this PR, branch `claude/mobile-homepage`)
- Changed:
  - `app/(shop)/page.tsx` rewritten to Nicholas's flow: Hero → Shop by Category → New Arrivals → Current Offer → Popular Now → a small trust strip (Original Products · Fast Kenya Delivery · Secure Checkout) → footer. Removed: the benefits strip (delivery, payments, WhatsApp, loyalty), Featured, the two promo-code cards and Special Offers. Contact, payment and address details are now only in the footer.
  - Shop by Category: 6 cards (Wigs, Braids, Cosmetics, Skincare, Perfumes, Accessories), 3 across on phones, 6 on desktop. Each uses a real product photo from that category (or a child category) when one exists, else the category picture.
  - New Arrivals and Popular Now: 4 products each, with View All; only products with their own photo; hidden when there are none. Popular Now skips products already in New Arrivals. Cards are the existing `ProductCard` (one card per product, "From" price for variants, wishlist, quick add).
  - Current Offer: one promotion that is active, has started and hasn't ended (`ends_at` null or later); the one ending soonest. An expired offer drops off by itself.
  - `components/shop/hero.tsx`: removed the `locationNote` line (the footer has the address).
  - `lib/catalog.ts`: `listProducts` filters `withPhoto` and `ids`.
  - Migration 35 `20261202120000_popular_products.sql`: `popular_product_ids()`, best sellers by units sold (ids only; visitors can't read orders).
  - PROJECT_STATE: migration list, function table, the product-photos known issue.
- Why: Nicholas asked for a cleaner, less repetitive mobile home page with real photos, no stale offers and 4–6 products per section.
- Tested:
  - `popular_product_ids` on the live database in a rolled-back block: returns ranked ids, anon can call it, limits are capped; nothing left behind.
  - Local page (no database) at 360, 390 and 1440 px: no sideways scroll, no page errors, category names not cut off, WhatsApp button clear of the bottom bar. `tsc --noEmit` and eslint pass.
  - Product sections with live data: checked on the live site after merge.
- Follow-ups: only 1 of ~1,690 products has its own photo, so New Arrivals and Popular Now stay hidden until staff add photos (Admin → Products → Add Photos).

## 2026-12-02: Claude: Paste a page link and the product photo is found
- PR: (this PR, branch `claude/photo-from-page`)
- Changed:
  - New `lib/page-photo.ts` (`findPagePhoto`, `unwrapLink`, `photoFromHtml`): unwraps links that carry another address (Google ads' `adurl`, Google Images' `imgurl`, and `url`/`u`/`dest`-style parameters); a wrapped direct picture is used as is; otherwise fetches the page and takes its main photo from `og:image` / `twitter:image` / `image_src` / JSON-LD `image`. Safety: https only (http is upgraded), every redirect hop must resolve to a public address (loopback, private, link-local and cloud-metadata addresses refused), 8 s timeout, 2 MB read limit. Bot-check answers (403/429/503, "verifying…") are reported as blocked.
  - `app/admin/actions.ts`: `findPagePhoto(link)` server action, staff only (`getProfile()`), with plain messages for blocked / no photo / unreachable / invalid.
  - `components/admin/photo-manager.tsx`: a pasted link that doesn't load as a picture is looked up through `findPagePhoto` (via `safeAction`); the found photo is checked to load, then added. Placeholder: "Or paste a photo or page link (or a copied photo)".
  - PROJECT_STATE: the Product photos known issue.
- Why: Nicholas asked that a link "carrying" an image be understood even when it isn't a photo address, e.g. a Google ad link to a WowAngel wig page.
- Tested:
  - `findPagePhoto` run directly against real links: Nicholas's Google ad link → the WowAngel wig photo (`wowangel.com/cdn/shop/files/…body-wave-9088984.jpg`, 900×900 JPEG, 200 image/jpeg); a Wikipedia and a GitHub page → their preview photos; a Google Images link → its picture without fetching; a direct photo → itself; `localhost`, `127.0.0.1`, `169.254.169.254`, `10.0.0.1` and "hello" → refused.
  - Photo box on a local page: pasting a page link calls the server and shows its answer (locally "Only staff can add product photos.", as there is no staff session); no page errors. `tsc --noEmit` and eslint pass.
  - Earlier today the same WowAngel page refused a request sent as a generic browser; this one, sent as "SparkleBeautyPhotoFinder", was allowed. Sites can change that.
- Follow-ups: check on the live site as staff after merge.

## 2026-12-02: Claude: Receipts print as a till-roll slip
- PR: (this PR, branch `claude/receipt-print-size`)
- Changed:
  - New `components/receipt-print-size.tsx` (`ReceiptPrintSize`, inside `ReceiptDocument`): just before printing, from the Print button or the browser's own menu, it measures the slip at 80 mm wide and sets `@page receipt` to 80 mm × that length, margin 0.
  - `app/globals.css`: when a receipt is on the page, printing takes everything else out of the layout (not just hidden, so no blank pages follow) and strips the receipt's containers of padding and positioning, so the slip starts at the top-left; the fallback page is 80 × 297 mm, margin 0 (was 3 mm).
  - `components/receipt-actions.tsx`: Print prints the receipt on the page (`window.print()`) instead of the receipt PDF; Chrome scaled that PDF to fill a Letter/A4 page. PDF and Share PDF are unchanged (they were already receipt-sized).
- Why: Nicholas printed a receipt and it came out as a small receipt on a Letter page (phone "Save as PDF") or stretched across it (computer); he wants it the size of a real receipt.
- Tested: a temporary page (deleted afterwards) with a sample receipt inside the shop layout and padded containers, printed by Chrome to PDF after `beforeprint` with the page's own CSS size: **1 page, 80 × 245 mm**, only the receipt on it, at its real size. `tsc --noEmit` and eslint pass.
  - Not changeable from a website: Android's "Save as PDF" only offers sheet sizes (Letter, A4…), so on a phone the PDF / Share PDF buttons give the receipt-sized file; a receipt printer's own app or driver gets the receipt size.
- Follow-ups: none.

## 2026-12-02: Claude: Phone-friendly photo tips
- PR: (this PR, branch `claude/phone-photo-tips`)
- Changed: `components/admin/photo-manager.tsx` texts only. When a pasted link isn't a photo, the message now gives the phone way first (long-press the photo, "Download image" / "Save to Photos", then Add product photos and pick it) and the computer way second (right-click → "Copy image address"). The upload area says "Tap to choose from your gallery or camera, or drag photos here".
- Why: Nicholas: on a phone, long-press doesn't offer "Copy image address" and there is no right-click. Saving the photo and uploading it works on every phone and keeps Sparkle's own copy.
- Tested: `tsc --noEmit` and eslint pass; text-only change.
- Follow-ups: none.

## 2026-12-02: Claude: Standing rule: merge your own PR when it's green
- PR: (this PR, branch `claude/standing-merge-rule`)
- Changed: `AGENTS.md` §5 and the Decisions table in PROJECT_STATE: an agent merges its own PR without asking once its checks pass and it has no conflicts, then checks the live deploy. Decisions that are Nicholas's (business rules, design choices, deleting things) are still asked first; migrations still follow §6.
- **New shared rule** (in §5, the git workflow section, where merging is described).
- Why: Nicholas: "please always merge, so that you don't keep asking. We burn tokens."
- Tested: docs only.
- Follow-ups: none.

## 2026-12-02: Claude: Phone footer from Nicholas's mobile design; Policies page
- PR: (this PR, branch `claude/mobile-footer`)
- Changed:
  - `components/shop/footer.tsx`: phones (below `md`) get Nicholas's mobile design: a navy wave at the top; the all-white logo, a divider and "Beauty for a / **brighter you.**"; the WhatsApp number with a pink WhatsApp icon, the address (without the landmark), hours and plain white social icons; **Quick Links** with chevrons (Shop, Track Order → `/account#orders`, Delivery, Returns, Policies); **We Accept** as plain marks (M-PESA, VISA, Mastercard, Cash) divided by thin lines; a pink-to-violet curved line and ©. Tablets and desktops keep the compact layout from #83/#84 unchanged.
  - New `app/(shop)/policies/page.tsx` ("Policies & Help"): there was no single policies page for the "Policies" link, so it lists every help and policy page (Delivery, Shipping, Returns, FAQs, Terms, Privacy, Cookies) plus Contact Us. It reuses the list from `components/shop/policy-page.tsx`, now exported as `POLICY_PAGES`; `PolicyPage` takes `menu={false}` there so the side menu doesn't repeat the same list. No new policy text.
- Why: Nicholas sent a mobile footer design to use on phones.
- Tested (local dev server, fallback shop settings; Playwright at 390px and 1440px): the phone footer matches the design (logo row, contact, quick links, payment marks, curved line), no sideways scroll, nothing behind the floating WhatsApp button; `/policies` lists 8 pages without the side menu, and `/terms` still has its menu; desktop footer unchanged (321px, no Quick Links). No page errors; `tsc --noEmit` and eslint pass.
  - Not tested on the live site yet.
- Follow-ups: none.

## 2026-12-02: Claude: Footer logo all white
- PR: (this PR, branch `claude/footer-logo-white`)
- Changed: `public/brand/sparkle-logo-dark.svg` now fills all three logo paths white (it kept the icon's pink and blue with a white wordmark). Same paths, layout and proportions. The comment in `components/logo.tsx`, the logo rule in `design/Sparkle_Beauty_Cosmetics_Design_System.md` and the footer-logo note in PROJECT_STATE say so.
- Why: Nicholas asked for a black-and-white logo in the footer; black wouldn't show on the navy, so he chose all white from three options (all white, white and grey, black on a white tile).
- Tested: the file has three paths, all `#FFFFFF`; checked in the browser (see PR). `tsc --noEmit` and eslint pass.
- Follow-ups: `public/brand/sparkle-logo-footer.svg` is still unused (Nicholas to say whether to keep it).

## 2026-12-02: Claude: Simple navy footer
- PR: (this PR, branch `claude/footer-redesign`)
- Changed:
  - `components/shop/footer.tsx` rewritten. Nicholas first sent a navy footer design, then asked to cut it to what is a must ("Elon Musk's algorithm", first principles). A footer has three jobs: who we are and how to reach us, the help and legal pages, and how to pay. What's left, on navy `#0F1738` (the receipts'/checkout's navy) with a pink top border:
    - the logo (dark version) and "Beauty for a **brighter you.**";
    - the WhatsApp number as a button, the address with landmark, opening hours, and the social icons (from `store_settings`);
    - one wrapped line of links: Delivery, Returns & Refunds, FAQs, Contact Us, Shipping Policy, Terms, Privacy, Cookies (all existing pages);
    - © and the M-Pesa, Visa, Mastercard and Cash badges.
  - Deleted: the Shop column (the header menu and shop page have the categories), "Track Your Order" (the bottom bar's Orders), the duplicate "Return & Refund Policy" link (same page as Returns & Refunds), column headings and mobile accordions, the decorative waves and line drawings, and a Back to top button (tried while building this, not kept: scrolling up is easy on a phone, and it clashed with the floating WhatsApp button).
  - New `public/brand/sparkle-logo-dark.svg` and `<Logo tone="dark" />`: the original logo paths with only the wordmark filled white; the icon keeps its pink and blue, and the stacked layout and proportions are unchanged. **The design system allowed only the rose/plum footer version;** Nicholas's design (his instruction outranks it) needs a white wordmark on navy, so `design/Sparkle_Beauty_Cosmetics_Design_System.md` now lists this as a second approved exception. His mockup puts the wordmark beside the icon; that would change the logo's proportions, so the original stacked layout is kept.
  - PROJECT_STATE: the footer logo note.
- Why: Nicholas sent the navy footer design, then asked for it as simple as possible, especially on phones.
- Tested (local dev server with fallback shop settings; Playwright): 1440px and 390px with no sideways scroll and no page errors; footer height 321px on desktop and 573px on a phone (including the 80px kept clear for the bottom bar), down from about 1,700px on a phone with the old sections open; the payment badges and social icons are clear of the floating WhatsApp button on both. `tsc --noEmit` and eslint pass.
  - Not tested on the live site yet (it shows the real `store_settings`: e.g. TikTok and YouTube icons appear only when set).
- Follow-ups: `public/brand/sparkle-logo-footer.svg` is no longer used anywhere; Nicholas to say whether to keep it.

## 2026-12-02: Claude: Pasted photo links show at once; paste photos; 10-photo count
- PR: (this PR, branch `claude/photo-link-preview`)
- Changed: `components/admin/photo-manager.tsx` (Add/Edit Product photos):
  - **pasting a link adds it straight away** once it loads as a picture (it was added only after pressing Add, without checking it). While it loads the box shows "Checking photo…". Enter, leaving the box, or Add also add a typed link;
  - **several links pasted at once** (one per line or space-separated) fill the free slots;
  - **pasting a copied picture or screenshot** into the box uploads it like a chosen file;
  - a link that doesn't open as a picture (e.g. a web page) is not added; it stays in the box with "On the website, long-press or right-click the photo, choose Copy image address…". Non-https links, duplicates and links over the limit get their own message;
  - the count shows "3 of 10 photos"; at 10 the add area hides and says "That's the most: 10 photos. Remove one to add another.";
  - an upload that fails for lack of connection says "Couldn't upload: check your internet connection and try again." instead of "Failed to fetch".
  - PROJECT_STATE: the Product photos known issue mentions pasting, and that a pasted link depends on the other website keeping the photo.
- Why: Nicholas: a pasted photo link must show the image before continuing, up to 10 images, and be flexible.
- Tested (local dev server, temporary page with the photo box, deleted afterwards; Playwright at 390px; site photos from `public/products/kids/` as links): one pasted link added with no Add press; three pasted at once added; `/login` (a web page) refused and kept in the box with the tip; an `http://` link refused; typed + Enter added (no form submit); typed + leaving the box added; a duplicate refused; six more links with four free slots: 10 photos, "2 links weren't added", the add area hidden; after removing one, a pasted picture started an upload (it failed only because this test has no real storage). No page errors; `tsc --noEmit` and eslint pass.
  - Not tested: links to other websites (outside sites aren't reachable from this test), and a real upload to storage.

## 2026-12-01: Claude: Checkout sends its reference, so a resent checkout returns the same order
- PR: (this PR, branch `claude/checkout-client-ref`)
- Changed:
  - `app/(shop)/checkout/wizard.tsx`: before placing the order, checkout makes a reference (`newClientRef()`) and keeps it in the checkout state with what it was made for (items, contact, delivery, payment method, promo code). A retry with the same details reuses it, so `place_order()` returns the order it already placed; changing any detail makes a new reference (a new checkout). Finishing checkout clears it with the rest of the checkout state.
  - `lib/checkout-state.ts`: `orderRef` and `orderRefFor`.
  - `app/(shop)/actions.ts`: `placeOrder()` sends `p_client_ref`.
  - New `lib/client-ref.ts`: `newClientRef()`, moved from `app/admin/pos/offline-queue.ts` so the till and the shop share it (the till's import is updated).
  - PROJECT_STATE: the duplicate-order item is removed from Known issues; `client-ref.ts` is listed under `lib/`.
  - PROJECT_STATE (Database) and `AGENTS.md` §6: how agents reach the live database from cloud sessions (access token on the environment + management API), and how to apply a migration that way so the history matches `supabase db push`.
- Why: Nicholas asked to fix the remaining Known issues. Needs migration `20261201190000_place_order_client_ref.sql` (its own PR) **applied to the live database first**: without it, `place_order` has no `p_client_ref` and checkout would fail. **Applied on 2026-12-02** (see below), before this PR was merged.
- Migration applied to the live database (2026-12-02), through the Supabase management API with Nicholas's access token (`supabase db push` needs a direct database connection, which this cloud environment can't make):
  - checked first: the live history had all 33 earlier migrations and only `20261201190000` missing;
  - tested inside a block ending in an exception (all rolled back): Grace's first call placed SPK-1105 (KES 120); the same call again returned SPK-1105 (same order, one order with that reference); the old five-argument call placed SPK-1106; reserved went 0 → 3 (2 once + 1); another customer using the reference got "Invalid checkout reference."; afterwards `place_order` still had five arguments, no test orders existed, still 33 migrations. Order numbers SPK-1105 and SPK-1106 were used by the test and are skipped (sequences don't roll back);
  - then applied in one transaction together with its row in `supabase_migrations.schema_migrations` (version `20261201190000`, name `place_order_client_ref`), so the history matches the repository; `place_order` now takes `p_client_ref`, and only authenticated (plus postgres and service_role) can execute it.
- Tested: `tsc --noEmit` and `eslint .` pass. The database side was tested on a local PostgreSQL (see the migration's entry). Not tested end to end: placing an order through the website needs the live database, so check one checkout after both are live.
- Follow-ups: none.

## 2026-12-01: Claude: Sign-in, sign-out and preferences can't crash or lose typing
- PR: (this PR, branch `claude/safe-sign-in-forms`)
- Changed:
  - New `components/action-form.tsx`: `ActionForm`, a `<form>` that posts to a server action through `safeAction()` and `keepValues()`, shows an error under the form, and gives `SubmitButton` its spinner (`SubmitButton` reads `useActionFormPending()` as well as `useFormStatus()`).
  - The last nine `<form action={serverAction}>` forms use it: the login page (three demo buttons and email sign-in), checkout's "Continue as Grace Achieng (demo)", Sign Out on My Account and on the order page, Sign out in the admin menu, and My Account's "Mark all read" and Profile & communication.
  - `lib/safe-action.ts`: `safeAction()` calls Next.js's `unstable_rethrow()` first. An action that calls `redirect()` rejects with Next.js's own `NEXT_REDIRECT` signal when called this way; without this, sign-in navigated **and** showed "Couldn't reach the server". Now it just navigates.
  - **Shared rule updated (`AGENTS.md` §10, rule 2):** a form that only posts to a server action uses `<ActionForm action={...}>`.
  - PROJECT_STATE: the sign-in/out item is removed from Known issues; `action-form.tsx` is listed under components.
- Why: Nicholas asked to fix the remaining Known issues after #78.
- Tested (local dev server; Playwright at 390px):
  - demo "Sparkle Admin" with no `DEMO_PASSWORD`: the action redirects to `/login?error=demo` and the page shows "Demo sign-in isn't configured", with no "Couldn't reach" message (this is how the redirect bug was found and checked fixed);
  - email sign-in with the request aborted: "Couldn't reach the server" under the form, the email still filled in, the button usable again;
  - email sign-in that fails normally: redirects to `/login?error=credentials&next=/account`;
  - no page errors; `tsc --noEmit` and `eslint .` pass.
  - Not tested in a browser: sign-out and the My Account forms (they need a signed-in account, which needs the database). They use the same `ActionForm`.
- Follow-ups: none.

## 2026-12-01: Claude: One order per checkout (database)
- PR: (this PR, branch `claude/place-order-client-ref`)
- Changed:
  - Migration `20261201190000_place_order_client_ref.sql`: `place_order()` gets `p_client_ref text default null`. If this customer already has an order with that reference, it returns it (same `order_id`, `order_number`, `total_amount`) and changes nothing; a reference used by another customer is refused with "Invalid checkout reference."; over 64 characters is refused. New orders store it in `orders.client_ref` (column and unique index from `20261031180000`, used by the till's offline sales). The rest of the body is the `20261101120000` version unchanged, apart from dropping a stale "adds VAT on top" comment. The old five-argument function is dropped and the new one keeps its grants (signed-in users; not anon).
  - PROJECT_STATE: Database heading, migration 34, the `place_order` row in the function table.
- Why: Nicholas asked to fix the remaining Known issue: if the connection drops after the order is placed but before the reply arrives, pressing Pay again placed a second order. The app change that sends the reference is a separate PR, to merge **only after this migration is applied**, because the live database must have the new parameter first. This migration is safe to apply before that: the app's current call (no reference) still works.
- Tested on a local PostgreSQL 16 (the live database isn't reachable from this session): all 34 migrations applied in order on stand-ins for Supabase's `auth`, `storage` and `realtime` schemas, plus the retail/wholesale tiers and Main Store that predate tracked migrations. Signed in as Grace Achieng (`set role authenticated` + `request.jwt.claim.sub`):
  - first call with a reference placed SPK-1031 (KES 37,000) and reserved 2;
  - the same call again returned SPK-1031; still one order with that reference and reserved still 2;
  - the five-argument call without a reference placed SPK-1032;
  - another customer using Grace's reference: "Invalid checkout reference."; anon: permission denied;
  - only one `place_order` remains.
  - Not tested on the live database: apply with `supabase db push --linked` after merge, then check that checkout still places an order.
- Follow-ups: apply the migration after merge; then merge the checkout PR that sends the reference.

## 2026-12-01: Claude: Error pages, so a crash never shows a blank screen
- PR: (this PR, branch `claude/error-pages`)
- Changed:
  - New `components/error-screen.tsx`: "Something went wrong · This page couldn't load. Please try again.", a **Try again** button, a way home, and the error code when Next.js gives one. It logs the error to the browser console.
  - New error pages that use it:
    - `app/admin/error.tsx`: an admin page crashed; shown inside the admin frame, with "Go to the dashboard";
    - `app/(shop)/error.tsx`: a shop page crashed; shown with the shop header and footer, with "Back to the shop";
    - `app/error.tsx`: any other page, or the shop/admin frame itself; full page with the logo;
    - `app/global-error.tsx`: the root layout crashed; full page with its own `<html>`, font and styles.
  - **Try again reloads the page** instead of calling Next.js's `reset()`. Tested on Next.js 15.5: after a server-side failure, `router.refresh()` + `reset()` fetched a working page but the error screen stayed (the boundary redraws from the failed data and only clears on navigation). A reload fetches fresh data and also loads the newest site after a deploy. Long forms keep unsaved work in the browser (`AGENTS.md` §10), so nothing typed there is lost.
  - PROJECT_STATE: the "no error pages" item is removed from Known issues; `error-screen.tsx` is listed under components.
- Why: Nicholas asked for error pages so there is never a blank screen.
- Tested (local dev server, temporary pages that crash on purpose, deleted afterwards; Playwright at 390px):
  - a shop page failing on the server shows the message inside the shop frame (header and footer present) with Try again and "Back to the shop"; **Try again recovered it** when the second load worked;
  - a shop page crashing in the browser after a button press (as in Nicholas's original crash) shows the message, not "Application error";
  - a page outside the shop and admin shows the full page with the logo and "Go to the shop"; no sideways scroll;
  - `tsc --noEmit` and eslint pass.
  - Not tested in a browser: `app/admin/error.tsx` (admin pages need a signed-in staff account, which needs the database) and `app/global-error.tsx` (Next.js only uses it in production builds). Both use the same screen.
- Follow-ups: none new; the remaining items are in Known issues (sign-in/out forms, a possible second order when checkout's reply is lost).

## 2026-12-01: Claude: Shared rules so every agent stays on the same page
- PR: (this PR, branch `claude/agent-sync-rules`)
- Changed: `AGENTS.md` (doctrine), `docs/PROJECT_STATE.md` (Decisions, Known issues).
  - §1 Pre-flight: read **every** WORKLOG entry since your own last one (not just the top one); merge the latest `main` before resuming an earlier branch; `gh api …/pulls` as the way to list open PRs where `gh pr` isn't available; read the shared code rules.
  - §5: when an agent does edit files another agent's open PR changes, it names that PR and the files in its PR and WORKLOG entry.
  - §7: a new rule every agent must follow goes into §10 in the same PR (definition of done, new item 7).
  - §9: Lovable's Knowledge text now names section 10 and "every WORKLOG entry since your last one". **Nicholas: paste the updated text into Lovable's Knowledge settings.**
  - **New §10 Shared code rules:** 1) browser calls to server actions go through `safeAction()`; 2) forms submit with `onSubmit={keepValues(...)}`, not `<form action>`; 3) long forms keep unsaved work in the browser (as Add/Edit Product does).
- **New shared rules:** all three in §10 above. Codex: your draft PR #71 (`codex/product-placeholder-variety`) predates #72–#76; merge `main` and read the entries from 2026-12-01 before continuing. #76 made one-line `safeAction` changes in `components/shop/card-actions.tsx` and `components/shop/add-to-cart.tsx`, on different lines from yours.
- Why: Nicholas asked that Claude, Codex and any other agent are always on the same page. The rule from #76 was only in Known issues and the WORKLOG, where another agent could miss it; `AGENTS.md` is read in full on every prompt by every agent (Claude via `CLAUDE.md`, Codex automatically, Lovable via its Knowledge text).
- Tested: docs only; re-read the changed sections of `AGENTS.md` for numbering and cross-references.
- Follow-ups: none.

## 2026-12-01: Claude: No form crashes or loses typing when saving fails
- PR: (this PR, branch `claude/safe-form-saves`)
- Changed:
  - New `lib/safe-action.ts`:
    - `safeAction(call)` returns `{ ok: false, error: "Couldn't reach the server…" }` when a server action request never completes, instead of throwing;
    - `keepValues(handler)` is an onSubmit that passes the form's `FormData` without React's form-action reset.
  - Every browser call to a server action now uses `safeAction` (22 files):
    - the 14 listed in Known issues: order actions, New Customer, Online access, KRA PIN, Special prices (add, and remove, whose result was ignored before and now shows an error), store settings, Reset demo, announcements, work users (save and activate), homepage banner, New Promotion, Change password, the Inventory restock button, and the wishlist heart on product cards;
    - seven more that had the same gap: checkout (placing the order and card payment), the cart's promo code, the M-Pesa prompt's demo approval, reviews, the wishlist button on the product page, the till's suspended-sale Extend/Release, and Add Photos;
    - Add/Edit Product now uses `safeAction` instead of its own try/catch (one way to do it).
  - The ten forms that used `<form action>` (New Customer, New Promotion, Online access, KRA PIN, Special prices, store settings, Reset demo, work users, homepage banner, Change password) now use `onSubmit={keepValues(...)}`: React cleared their typed fields after every submit, even when saving failed (checked with a test page). Forms that should clear on success still do: they close, change page, or reset themselves.
  - PROJECT_STATE: the Known issues entry now describes the rule and what is still open; `lib/safe-action.ts` is listed under `lib/`.
- Why: Nicholas asked to fix the other forms the same way as Add Product (#73).
- Tested:
  - a test page confirmed that `<form action>` cleared a typed email after a failed save;
  - a temporary uncommitted page with stand-in data (deleted afterwards) rendered New Customer, New Promotion, Online access, KRA PIN, Special prices, Change password, order actions, the restock button and the review form. With every save request aborted (Playwright, 390px), each showed "Couldn't reach the server…", kept what was typed (name, promo code, email, PIN, new password, note, review text), had no page errors, and the page stayed up;
  - `tsc --noEmit` and `eslint .` pass.
  - Not tested in a browser: checkout, the M-Pesa prompt, the cart promo code, wishlist hearts, settings forms, suspended-sale actions, Add Photos and successful saves (they need the database). They use the same one-line wrap, checked by the typechecker.
- Follow-ups:
  - the items still open in Known issues: `error.tsx` pages, the sign-in/out forms, and a possible second order when checkout's reply is lost;
  - Codex's draft PR #71 also edits `components/shop/card-actions.tsx` and `components/shop/add-to-cart.tsx`; the change here is one line in each (the wishlist call).

## 2026-12-01: Claude: "View in shop" after saving a product
- PR: (this PR, branch `claude/view-in-shop-link`)
- Changed: `app/admin/products/product-form.tsx`:
  - the green "Product added" / "Saved" banner has a **View in shop** link to `/product/<slug>`, in the same tab so the phone's Back button returns to the product in admin; it shows only while the product is visible in the shop;
  - the Review step's "View in shop" link also opens in the same tab now (it opened a new tab), so both work the same way;
  - when editing, step headings read "Product", "Price and stock", "Details", "Review" instead of "What are you adding?" and the other Add Product questions (new `heading` on each step; the Review summary uses it too).
- Why: Nicholas added his first product with the new journey ("Beauty Aifasi Hair Styling Mousse"; the green banner showed) and asked for a link from there to see it on the site and come back.
- Tested (local dev server, temporary uncommitted page with stand-in data, deleted afterwards; Playwright at 390px): the banner shows "View in shop" linking to `/product/temple-curl` with no new tab; tapping it opens the product page, browser Back returns to the edit page with no "leave without saving" prompt; a hidden product shows no link; the edit heading reads "Product". `tsc --noEmit` and eslint pass.
- Follow-ups: none.

## 2026-12-01: Claude: Add Product as a guided journey with Back and Next
- PR: (this PR, branch `claude/guided-add-product`)
- Changed: `app/admin/products/product-form.tsx` (render rewritten; saving, validation rules, the browser copy of unsaved work and the failed-save handling are unchanged in behaviour).
  - **Four steps instead of four tabs:** 1 Product (name, category, brand, photos) → 2 Price & stock → 3 Details (optional: description, texture/hair type for hair, benefits, how to use, ingredients) → 4 Review (summary with "Change" per step, shop preview, Feature on the homepage, Visible in the shop when editing) and Save.
  - A four-part progress bar that fits a phone (no sideways scrolling), and a Back / Next bar fixed to the bottom of the screen. Next checks only that step's fields; Save checks everything and opens the step that needs attention. The step is kept in `?step=` (replaced, so browser Back leaves the page).
  - **Price & stock** asks "Does it come in different colours, lengths or sizes?": "No, one item" shows retail price and stock; "Yes" shows the option type as chips and each option as a card (no wide tables). One "Wholesale price is the same as retail" box works for one item and for all options, and hides the wholesale fields while ticked.
  - **Less to read:** SKU, barcode and the low-stock alert are under "More settings" on each item (opened automatically if one needs attention); VAT is folded under "VAT: B · VAT 16%". Shorter labels and messages ("Enter the product name", "Choose or type the colour").
  - **Editing** opens with all steps available, and Save Changes is on every step.
  - After a reload the form reopens where it was, with the brought-back details, so one press of Save Product finishes.
  - Validation keys renamed to the steps (`product.*`, `price.*`). The old `?tab=` links aren't used anywhere.
- Why: Nicholas, on his phone: the tab row scrolled sideways, and he wants one simple journey with next steps and much less confusing information, so a non-expert can add products.
- Tested (local dev server, a temporary uncommitted page with stand-in data, deleted afterwards; Playwright at 390px and 1440px):
  - Next on an empty step 1 stays and shows "Enter the product name" and "Choose a category";
  - full journey: name, category, Same as retail, retail 1200, stock 8 → Details → Review shows "Glow Serum · Skin Care · KES 1,200 · Same as retail · 8" with Back | Save Product;
  - Change → Yes, it has options → Add another option: two option cards, Same as retail still ticked; Next with empty options stays with "Choose or type the colour" messages;
  - editing: all four steps open, bottom bar Next | Save Changes; Price shows Same as retail ticked (195 = 195) and "In stock 36 · Adjust in Inventory";
  - failed save (request aborted) → message; refresh → reopens on Review with all values and "brought back" notice; Start over returns to step 1 empty;
  - no page wider than the screen at any step, no browser errors; `tsc --noEmit` and eslint pass.
  - Not tested: saving to the real database (unreachable from this session). The save path is the same as #73.
- Follow-ups: Nicholas to try the Vercel preview on his phone before merging.

## 2026-12-01: Claude: Product details are never lost, and a clear "Product added"
- PR: (this PR, branch `claude/save-error-handling`)
- Changed:
  - `app/admin/products/product-form.tsx`:
    - `save()` catches a save request that throws, keeps every value, and shows "Couldn't reach the server, so this may not have been saved…" by the Save button;
    - **unsaved work is kept in the browser** (`localStorage`, key `sparkle-product-draft:<product id | new>`) on every change. After a crash, a dropped connection or a reload, the form brings it back with "Your unsaved details from … were brought back. Check them and press Save Product", plus **Start over**. Saving, Discard, or confirming "Leave without saving" removes the copy. A copy for an existing product is used only if the product hasn't changed since; otherwise it is dropped;
    - nothing saves to the database by itself after a reload: one press of Save finishes, so a request that did reach the server before the crash can't create a duplicate;
    - after Add Product, the edit page shows a green "Product added. It's now in the shop, POS and inventory." banner (the `created` prop) instead of the small badge, and removes `?created=1` from the address so a reload doesn't repeat it.
  - `app/admin/products/[id]/edit/page.tsx`: passes `created` instead of the badge.
  - Known issues in PROJECT_STATE now list the other forms with the same weakness.
- Why: Nicholas asked that details are never lost when that error page appears, and that after a refresh the product saves with a clear success message. He pressed Save Product on his phone right after #72 went live and got a white "Application error: a client-side exception" screen. The product wasn't created (it isn't among the newest products). A server action that never completes throws in the browser, and with nothing catching it the whole page crashed and the details were lost. The likely triggers were a page opened before the 12:23 UTC deploy, or a dropped mobile connection. I couldn't tell which: submitting a test on the live site was blocked from this session, correctly.
- Tested:
  - on the live site, as the demo admin, read-only: Add Product and an existing product's edit page (also with `?created=1`) load with no console errors, so the crash happened during the save request;
  - locally, with the save request aborted in Playwright (375px): **before**, the same white "Application error" screen and the form gone; **after**, the message shows, the name and prices are still there, and the page stays usable;
  - locally, browser copy of unsaved work (375px):
    - a failed save, then refresh: name, category, retail 900, wholesale 900, Same as retail and opening stock 7 all came back, with the notice;
    - Start over emptied the form, and a refresh stayed empty; Discard left no copy behind;
    - editing an existing product: the copy came back with "press Save Changes", and was dropped when the product had changed since;
    - "Product added" showed once, `?created=1` was removed, and a refresh didn't show it again;
  - `tsc --noEmit` and eslint pass.
  - Not tested: a successful save to the database (the stand-in database address hangs in this sandbox). That code path is unchanged apart from sitting inside the try and clearing the browser copy.
- Follow-ups: the same fix for the other forms (see Known issues); Nicholas to retry adding a product after this deploys, from a freshly loaded page.

## 2026-12-01: Claude: Add a single-item product from one screen
- PR: (this PR, branch `claude/simple-add-product`)
- Changed: `app/admin/products/product-form.tsx` only.
  - For a product with no options, Basic Details now has a **Price & Stock** card: retail price, wholesale price with a **Same as retail** box, opening stock (or "In stock" with "Adjust in Inventory" when editing) and reorder level, plus an "Add options" link to Options & Variants.
  - The Pricing & Stock tab is hidden for such products and comes back as soon as options are chosen, with the values kept. A `?tab=pricing` link to a single-item product opens Basic Details.
  - Validation messages for a single item's price and stock point to Basic Details, so Save no longer jumps to a tab the user hasn't seen.
  - "Same as retail" copies the retail price into wholesale and keeps it in step; it starts ticked when editing a product whose two prices are equal. Discard resets it.
  - No schema change: `admin_create_product()` / `admin_update_product()` already accept wholesale equal to retail.
- Why: Nicholas wants a non-expert to add a product herself. Before, a simple product needed two tabs, and pressing Save on the first tab jumped to Pricing with errors. He also asked for AI-written captions; that is deferred (see PROJECT_STATE, Decisions, 2026-12-01). No placeholder was built, to avoid dead code.
- Tested (local dev server with a temporary, uncommitted page rendering the form with stand-in data, because Supabase is blocked from this session; the page was deleted afterwards):
  - at 1440px and 375px: tabs show Basic Details, Options & Variants and Product Page; Save on an empty form stays on Basic Details and shows name, category, retail and wholesale messages by their fields;
  - Same as retail: wholesale shows 1200, is disabled, and follows retail to 1500;
  - Add options → Colour: the Pricing & Stock tab appears, with retail 1500 kept;
  - edit with `?tab=pricing`: Basic Details opens, Same as retail is ticked (195 = 195), In stock 36 with the Adjust link; wholesale 300 above retail 195 shows "Wholesale price cannot exceed retail price" at once;
  - edge case: tick Same as retail, add a colour option, set wholesale 800 in the options table, go back to No options: the box shows unticked and wholesale 800 is editable (the box follows the real prices);
  - page width 1440px at 1440px wide (no sideways scroll);
  - no browser console errors; `tsc --noEmit` and eslint pass.
  - Not tested: saving to the real database and seeing the product in the shop, since Supabase can't be reached from this session. The save path itself is unchanged. Next.js's dev overlay showed "1 Issue" once on the first cold load; repeating the same steps didn't reproduce it, and the console and server log had no errors.
- Follow-ups:
  - AI captions, once Nicholas approves the Claude API and adds the key.
  - Check a real add and edit on the live admin after merge.
  - The two-step save (Known issues).

## 2026-11-12: Claude: Bulk product photos and category pictures
- PR: (this PR, branch `claude/bulk-product-photos`)
- Changed:
  - New page `/admin/products/photos`, linked as "Add Photos" on Products:
    - drop many photos at once; each is matched by file name (shelf-label code / barcode, SKU or product code, with `-2`, `-3` for extra photos) and previewed before upload;
    - unmatched files are listed with a rename hint;
    - uploads go to the `product-images` bucket (resized to 1,600 px) and attach through the new `addProductPhotos` action, which accepts only our bucket, removes duplicates and keeps at most 10 photos.
  - `/admin/products/photos/missing`: CSV shot list of products without photos and the file name to use.
  - Category pictures for Nails, Makeup, Personal Care and Health & Wellness (Unsplash licence, no other brands visible), plus icon fallbacks.
  - `shrink()` exported from the photo manager and reused.
- Why: Nicholas asked for a good photo on every product. Scraping other sites' photos was not done: copyright, downloads from unvetted sites, and wrong-item risk for local hair lines with no reliable photo online.
- Tested:
  - browser: `2155.jpg` matched "Angels Kali Curls · 1/27" by barcode, and `NOPE-9999.jpg` was rejected with a hint;
  - the upload stored the file and attached it; it showed on the live product page;
  - test photo removed afterwards (storage object deleted, product back to 0 photos);
  - tsc and eslint pass.
- Follow-ups: Sparkle staff photograph products and upload them.

## 2026-11-12: Claude: Every Excel product shown
- PR: (this PR, branch `claude/show-all-excel-products`)
- Changed:
  - `ultimatepos-proposal.mjs`: `MANUAL_CATEGORIES` gives the 40 products no rule matched a hand-chosen category. It is applied after codes are assigned, so no code changes, and each is flagged "Category chosen by hand: confirm". `CATEGORY_SLUG` and `productSlug` moved there.
  - `ultimatepos-import.mjs` no longer hides anything.
  - New `ultimatepos-sync.mjs` brings imported products' category and visibility in line with the rules. It matches products by code and refuses to run unless all are found. It was run after merge.
- Why: Nicholas asked for all Excel products to be shown.
- Tested:
  - dry run on the live database: all 1,686 found, 46 to change (40 without a category, 6 hidden), and afterwards 1,686 visible;
  - review regenerated: 3,595 of 3,595 rows have a category, 109 Blockers;
  - eslint passes.
- Follow-ups:
  - staff confirm the 40 hand-chosen categories;
  - compliance decision on the 6 likely prescription or injectable items.

## 2026-11-12: Claude: Fixes found with the real catalogue
- PR: (this PR, branch `claude/fix-1000-row-cap`)
- Changed:
  - **1,000-row cap.** The shop showed "1000 products" instead of 1,640: Supabase returns at most 1,000 rows per request.
    - New `lib/supabase/fetch-all.ts` (`fetchAll` reads in pages with a stable order; `chunks` splits long id lists).
    - Now used by `listProducts` (home page sections with a limit are limited in the database), `getStock` (500 ids per request), search suggestions, `variant_tax_rates` (till, suspended sales), `pos_price_sheet`, admin low-stock counts, `loadStock` and the product form's option values.
  - **"New" badge** shows only for products added after the catalogue was loaded (2026-11-12 01:41 UTC). Every imported product was showing "New".
  - **Till barcodes.** Barcodes are now loaded with the catalogue (`Variant.barcode`), searched at the till, and an exact barcode followed by Enter (a scanner) adds the item. Before, the till never had barcodes, so the old POS codes on shelf labels didn't scan.
- Why: found while checking the real products in the browser.
- Tested:
  - shop shows 1,640 products; wigs 16; no "New" badges;
  - variant picker and cart: KES 1,500 wig + KES 300 delivery = KES 1,800, "Includes VAT (16%): KES 248.28";
  - till: name search shows real items, 10 available; old code 2155 + Enter adds "Angels Kali Curls 1/27" at KES 500;
  - test cart items removed;
  - tsc and eslint pass.
- Follow-ups: move shop filtering and paging into the database (performance).

## 2026-11-11: Claude: Real Sparkle products imported (demo stock)
- PR: (this PR, branch `claude/real-products-import`)
- Changed:
  - `scripts/migration/ultimatepos-proposal.mjs` holds the cleaning, grouping and warning rules, split out of the review script with identical output.
  - `ultimatepos-import.mjs` writes a dry-run SQL file and an apply SQL file into the git-ignored `products/`.
  - Home page: "Featured Products" shows only when products are featured (the real catalogue has none yet).
  - Review workbook text: VAT is settled.
- The data import (run after merge, not a migration, since it is data):
  - 1,686 products (1,680 visible) and 3,595 variants with retail prices, copied unchanged because they include VAT;
  - old POS SKU as the barcode on 3,576 variants;
  - **demo stock of 10 per variant**;
  - new categories (Nails, Makeup, Personal Care, Health & Wellness) and new brands;
  - the 74 demo products hidden;
  - featured brands: Garnier, Nivea, Vaseline, Dark & Lovely;
  - 8 non-product rows skipped.
- Why: Nicholas asked to use the real products instead of the demo ones, to start experiencing them.
- Tested:
  - dry run on the live database (rolled back): every count and total equalled the script's expectation, with selling prices KES 1,432,693.24 and costs KES 1,179,002.45;
  - eslint and tsc pass;
  - after the import: see the PR.
- Follow-ups:
  - real stock count;
  - images and descriptions;
  - wholesale prices;
  - staff review of the workbook's flags;
  - an admin control for featured brands.

## 2026-11-11: Claude: Prices include VAT
- PR: (this PR, branch `claude/vat-inclusive-pricing`)
- Changed:
  - Migration `20261111120000_vat_inclusive_prices.sql`: VAT is worked out from inside prices, with an `orders`/`invoices.prices_include_vat` flag for history.
  - `lib/tax.ts` uses the same rule.
  - Cart, checkout and the till show the total plus a muted "Includes VAT" line.
  - Receipts (screen and PDF), tax invoices (screen and PDF), and the shop, admin and till order pages label VAT by each order's flag.
  - The till's receipt line amounts no longer add VAT.
  - Product form, Settings and Terms wording updated.
- Why: Nicholas confirmed that today's shelf prices are VAT-inclusive (2026-11-11), so the 2026-10-31 VAT-exclusive rule would have charged customers 16% more.
- Tested:
  - live database, rolled-back batch running the real `apply_order_tax` and invoice trigger on a test order of 2 × KES 600 + KES 300 delivery:
    - total 1,500.00; VAT 206.90 (165.52 on the items, 41.38 on delivery);
    - invoice marked inclusive, with taxable 1,034.48 and line total 1,200;
    - existing orders flagged false; nothing left behind;
  - `orderTax()` gives the same figures, including a mixed-rate order with a discount (total 2,449, VAT 230.12);
  - tsc and eslint pass.
- Follow-ups: apply the migration straight after merge. Until then, pages that read `prices_include_vat` fail.

## 2026-11-11: Claude: Product migration review workbook (no import)
- PR: (this PR, branch `claude/product-migration-review`)
- Changed:
  - `scripts/migration/ultimatepos-review.mjs` and `xlsx.mjs` (with a README) build a review workbook from the UltimatePOS export. Its sheets:
    - Read me;
    - Review (all rows);
    - Proposed products;
    - Needs attention;
    - Non-product rows;
    - Brands;
    - Categories;
    - the untouched Original export.
  - `products/` is git-ignored, and `fflate` is declared as a dev dependency.
  - No database changes, no import, no price changes, no stock and no images.
- Why: Nicholas asked for a human-reviewable migration workbook before any production import.
- Result for `products-export-2026-11-08.xlsx`:
  - 3,603 rows → 1,686 proposed products, 507 of them with variants (2,416 rows);
  - grouping confidence: 458 High, 38 Medium, 11 Low;
  - rows by worst severity: Blocker 153, Check 836, Info 1,075, OK 1,539;
  - brand identified for 3,149 of 3,595 products, and a category for 3,550.
- Tested:
  - the script checks that every row, name, SKU, cost and selling price is preserved;
  - opened in Excel: no repair prompt, 3,603 rows, and selling (KES 1,434,325.24) and cost (KES 1,179,734.45) totals equal the original;
  - groupings and categories spot-checked by hand;
  - eslint and tsc pass.
  - A first run had a bug: the selling-price column was matched to "Selling Price Tax Type". It was caught in Excel, fixed, and is now guarded by the price check.
- Follow-ups: Sparkle answers the open decisions and reviews the workbook. The next stage is a staging import.

## 2026-11-03: Claude: CRON_SECRET set in Vercel; keep-alive switched on
- PR: (this PR, branch `claude/keep-alive-enabled`)
- Changed:
  - `CRON_SECRET` was added in Vercel → sparklebeauty → Environment Variables. It is a Secret type, for Production only, with a note pointing to `docs/supabase-keep-alive.md`.
  - Claude filled in the name, note, type and environment. Nicholas generated and pasted the value, so it was never typed by an agent or shown in chat.
  - This entry's merge triggers the production deploy that picks up the variable. Vercel's own "Redeploy" button asks for an emailed re-authentication code, which is left to Nicholas.
- Why: the daily `/api/health` check (PR #63) refuses every call until the secret exists.
- Tested: see the PR. After the deploy, production returns 401 for calls without the secret (it was 503 "not set" before), and the cron job is listed in Vercel.
- Follow-ups: none.

## 2026-11-03: Claude: Supabase keep-alive health check
- PR: (this PR, branch `claude/supabase-keep-alive`)
- Changed:
  - Migration `20261108090000_health_ping.sql` adds `public.ping()`.
  - `app/api/health/route.ts`:
    - GET only, checked against `CRON_SECRET` with `timingSafeEqual`;
    - one `rpc("ping")` with the anon key and no retries;
    - one JSON log line per event (started, ok, failed, unauthorized, not_configured).
  - `vercel.json` cron `0 3 * * *`.
  - `middleware.ts` skips `/api/health`.
  - `CRON_SECRET` added to `.env.example`.
  - A README section, and the portable guide `docs/supabase-keep-alive.md`, which has all the code inline so Nicholas can reuse it in other Supabase projects.
- Why: keep the free-tier project from pausing during development and demos, without fake data or load.
- Tested:
  - locally: no header → 401, wrong secret → 401, POST → 405, right secret → 503 before the migration (the log shows "Could not find the function public.ping"), and the log lines contain no secrets;
  - the migration in a rolled-back batch, calling `ping()` as the anon role;
  - lint and typecheck.
  - After merge: production returns 401 without the secret. The 200 run needs `CRON_SECRET` set in Vercel.
- Follow-ups: Nicholas adds `CRON_SECRET` in Vercel (Production) and redeploys.

## 2026-11-03: Claude: ESLint and database performance checks
- PR: (this PR, branch `claude/eslint-db-checks`)
- Changed:
  - Added ESLint 9 with the Next.js config (`eslint.config.mjs`, `npm run lint`). It reported 9 issues, now fixed:
    - 2 unescaped apostrophes;
    - 4 unused imports;
    - `aria-invalid` on the Combobox button, replaced with `aria-describedby` pointing at the error;
    - the anonymous default export in `postcss.config.mjs`;
    - an intentional rest-sibling omit (rule set to `ignoreRestSiblings`).
  - Ran the database performance checks in SQL: unindexed foreign keys, RLS init-plan, multiple permissive policies and duplicate indexes. The one finding was `announcements.updated_by`, now indexed by migration `20261107120000_announcements_updated_by_index.sql`.
- Why: Nicholas asked for both checks to be added.
- Tested:
  - `eslint . --max-warnings 0` and `tsc --noEmit` pass;
  - the migration in a rolled-back batch;
  - lock file: no existing package version changed, and 292 dev packages were added.
- Follow-ups: the 2 production `npm audit` advisories in Next.js's dependencies wait for a Next.js upgrade.

## 2026-11-03: Claude: Rotating announcement bar and a clearer header logo
- PR: (this PR, branch `claude/announcement-bar`)
- Changed:
  - `components/shop/announcement-bar.tsx` replaces the static "Free delivery … · Pay with M-Pesa, card or cash on delivery" strip:
    - one message at a time, changing every 4.5 s with a soft fade and a 6 px rise;
    - it pauses on hover or focus and while the tab is hidden;
    - dots let the customer pick a message (desktop);
    - with `prefers-reduced-motion`, messages change without movement;
    - 40 px tall on desktop and 36 px on phones, always one line, using the shorter phone wording.
  - Messages are data (migration `20261107090000_announcements.sql`, `lib/announcements.ts`), edited in Admin → Settings (`announcements-form.tsx`, `saveAnnouncements`). Seeded with:
    - free delivery over {free_threshold}, linking to /delivery;
    - original products from trusted brands;
    - fast delivery across Kenya, linking to /delivery;
    - track your order, linking to /account#orders.
  - Payment wording moved out of the top bar. Checkout now says "Secure checkout · M-Pesa · Card · Cash on delivery"; the footer already shows "We accept".
  - Header logo: the same full-colour file as the footer, drawn larger (64 px on phones, 84 px on desktop; was 56 / 76). The header padding is trimmed so the phone header stays 81 px. The admin sidebar logo uses the same size.
- Why: Nicholas asked for a trust-first, calm announcement bar, and for the header logo to look as clear as the footer one.
- Tested in the browser:
  - 1366 px and 375 px: the messages rotate, each phone message fits on one line, no overflow;
  - pause on hover, the dots, the links;
  - the checkout line;
  - the migration in a rolled-back batch (seed rows, and the icon check rejects unknown icons).
  - Not tested in the browser: the reduced-motion path (it can't be emulated in the test browser). It is covered by CSS `motion-reduce` and a `matchMedia` check.
- Follow-ups: none.

## 2026-11-03: Claude: Mobile-first Shop page
- PR: (this PR, branch `claude/mobile-shop-page`)
- Changed:
  - `app/(shop)/shop/page.tsx` is a product-discovery workspace with no hero. In order:
    - "All Products" and the live count;
    - a large search;
    - quick category tiles that scroll sideways, plus More (a sheet);
    - Shop by Brands (featured brands plus See All, a searchable sheet);
    - Filter and Sort;
    - products, 2 columns on phones, 3 on tablet, 4 on wide desktop;
    - pages of 20.
  - Filters:
    - `lib/shop-filters.ts` filters by category, brand, colour/shade, length, size, price, in stock and on offer;
    - filter values come from the products and depend on each other (doctrine §24, §25);
    - `components/shop/shop-controls.tsx` shows the filter panel in a bottom sheet below `lg` and in a sidebar on desktop; long lists use the shared Combobox;
    - active filters show as chips with Clear all, and everything is in the URL.
  - New shared `components/sheet.tsx`: a bottom sheet on phones and a right-hand drawer from `md`.
  - Product cards (`components/shop/product-card.tsx`, used site-wide):
    - white, with a discount, Bestseller or New badge, the heart, name, brand, pink price with the old price, and a cart button;
    - a product with options opens a variant picker sheet instead of guessing a SKU; with Shop filters set, it preselects the matching option.
  - `components/search-suggest.tsx`:
    - the shop index adds brands and SKUs and lists only active products;
    - `live` mode filters the grid as you type;
    - Escape no longer clears the box.
  - Header: a search icon on phones. The bottom bar shows a cart count badge and highlights Shop.
  - `Pagination` gains `anchor`, so shop page links jump to the grid.
  - Removed `components/shop/sort-select.tsx`, replaced by `SortMenu`.
  - Migration `20261106090000_brands_featured_rank.sql`.
- Why: Nicholas asked for a modern mobile Shop page that reaches products straight away.
- Tested in the browser:
  - 375, 390, 430, 768, 1024 and 1440 px: no horizontal overflow; 2, 2, 2, 3, 3 (sidebar) and 3 columns, the last now 4 from 1280 px;
  - live search ("wig" → 10 products, no Enter) and SKU search;
  - dependent filters (Wigs offers only wig colours and lengths);
  - quick taps on colour then length keep both;
  - chips;
  - the variant picker adds the exact variant;
  - search → filter → page 2 → scroll → product → Back restores sort, filters, page and scroll (1300 px);
  - the migration in a rolled-back batch.
- Follow-ups:
  - an admin control for featured brands;
  - move catalogue filtering into the database when it grows.

## 2026-11-03: Claude: Storefront footer revamp and policy pages
- PR: (this PR, branch `claude/footer-revamp`)
- Changed:
  - `components/shop/footer.tsx` replaces the inline footer in `app/(shop)/layout.tsx`:
    - a white-to-pink gradient with light waves and line-art cosmetics bottom-left;
    - the full-colour logo (`tone="brand"`), the tagline, and icon-only social links;
    - five columns on desktop (Brand, Shop, Customer Care, Policies, Get in Touch), three on tablet, accordions on mobile;
    - one WhatsApp action (the main WhatsApp contact, shown as +254), instead of every phone number;
    - a bottom bar with the copyright and "We accept": M-PESA, Visa, Mastercard and Cash, the methods checkout offers.
  - New pages, sharing `components/shop/policy-page.tsx`:
    - `/delivery`, `/shipping-policy`, `/returns`, `/terms`, `/privacy`, `/cookies` and `/faqs`;
    - the shared layout has the updated date, a help and policies menu, and a `ToConfirm` tag for terms Sparkle hasn't confirmed;
    - fees, free-delivery rules, the address and hours come from `store_settings`.
  - `components/shop/shop-back-link.tsx`: `ShopTrail` (in the shop layout) and `ShopBackLink`. Back returns to the shop page the customer came from, or home.
  - Migration `20261105120000_social_tiktok_youtube.sql` adds `store_settings.tiktok_url` and `youtube_url`, with Settings fields and https:// validation.
  - The WhatsApp logo moved to `components/shop/social-icons.tsx` so the footer and the chat button share it.
- Why: Nicholas asked for a softer, more complete footer with working policy links.
- Tested:
  - typecheck;
  - in the browser at 1366 px, 779 px and 375 px: every footer link, the mobile accordions, and no horizontal scroll;
  - all seven pages and the perfumes and accessories categories return 200;
  - Back from `/terms` returns to `/shop?category=perfumes`.
- Follow-ups:
  - Sparkle to confirm the tagged policy terms;
  - add the TikTok and YouTube links in Settings.

## 2026-11-04: Claude: Two-part product options and barcodes
- PR: (this PR, branch `claude/combo-options-barcode`)
- Changed:
  - Migration `20261105090000_product_combo_options_barcode.sql` redefines `admin_update_product()` and `admin_create_product()`:
    - option types `colour_length` and `colour_size`: rows carry `option` (the colour) and `option2` (the length or size), and the variant name is "Colour · Length";
    - an optional `barcode` per variant, checked as unique;
    - **fix:** editing no longer clears the attributes the option type doesn't use. Before, saving a seeded wig by length wiped its colour; 41 variants have both a colour and a length.
  - `app/admin/products/product-form.tsx`:
    - "Colour + Length" and "Colour + Size" option types, each row with a searchable Colour and Length/Size, using catalogue values or new ones;
    - a Barcode column with validation (4–32 letters or digits);
    - Pricing shows the SKU and barcode;
    - the preview and labels show "Colour · Length".
  - Edit page: loads barcodes and recognises two-part options (name = "colour · length").
  - `ProductInput` gains `option2` and `barcode`.
- Why: Nicholas asked for Colour + Length combinations and barcodes, after the product workspace PR.
- Tested:
  - **Migration, on the live database in one batch that rolled back** (checked afterwards: no test products left):
    - a Colour + Length product saved its variants as "Brown · 18"" (color Brown, length 18", barcode ZZTEST0001) and "Black · 22"";
    - saving Body Wave Lace Front Wig by length kept "Natural Black" on all 3 variants;
    - a duplicate barcode was refused.
  - **Form, in the local preview:** Colour + Length shows Colour and Length columns, with lengths from the catalogue (10"–24"). Body Wave's edit page loads its barcodes. `tsc --noEmit` passes.
  - **Not tested yet:** saving from the form with the new types (it needs the migration applied after merge).
- Follow-ups: apply the migration after merge.

## 2026-11-04: Claude: Products list redesign
- PR: (this PR, branch `claude/products-list`)
- Changed:
  - `app/admin/products/page.tsx`, rebuilt to Nicholas's design:
    - the header with icon, count and KES note, and Add Product;
    - **summary cards** (Total, Low Stock, Out of Stock, Featured) that open the list with that filter. Each card's note is real (e.g. "20 added in the last 30 days"); no trend lines are invented, because there's no stock history to draw them from;
    - **search** by name, brand, category or SKU;
    - a **Filter** panel opened in place: Category, Brand/Supplier, Stock and Shop (featured / hidden / visible), all searchable comboboxes, with removable chips and Clear all;
    - **Sort**: featured first, name, price both ways, lowest stock, newest;
    - **Export CSV**: one row per SKU, using the same filters;
    - a table with photo, name, brand, Featured and Hidden, category, options, retail and wholesale ranges, available stock, status, and Edit plus a ⋯ menu (View in shop, Stock in Inventory);
    - **pagination**, 20 per page.
  - `app/admin/products/list-data.ts`: shared filtering and sorting for the page and the export. `app/admin/products/toolbar.tsx`: the toolbar and row menu. `app/admin/products/export/route.ts`: the CSV (staff only).
  - `components/admin/list-controls.tsx`: `FilterCombobox` (URL-bound searchable filter) and `UrlFilterChips`.
- Why: Nicholas asked for the Products page to look like his design.
- Tested in the local preview, signed in as admin:
  - 74 products, "Showing 1–20 of 74".
  - The Low Stock card gave 5 products and a chip; Export with that filter returned a CSV of those 5, one row per SKU.
  - Category "wig" + Enter gave 8 Wigs and a chip, and reset to page 1.
  - The ⋯ menu works.
  - Page 2 → product → Back returned to `?page=2`.
  - 375 px: no sideways scroll.
  - `tsc --noEmit` passes.
- Follow-ups: move the filtering into the database when the catalogue grows (Known issues).

## 2026-11-04: Claude: Add / Edit Product as a tabbed workspace
- PR: (this PR, branch `claude/product-form-workspace`)
- Changed:
  - `app/admin/products/product-form.tsx`, rewritten (same data, same save functions):
    - **Header:** breadcrumb (Products › Add Product) and title. The Discard and Save Product actions and the tabs are pinned on desktop. It shows "Unsaved changes", an error banner, and a red dot on any tab that needs attention.
    - **Tabs:** Basic Details · Options & Variants · Pricing & Stock · Product Page. They switch instantly (local state, mirrored in `?tab=` by `history.replaceState`) and keep every value.
    - **Basic Details:** name, Category and Brand/Supplier as searchable comboboxes (brand accepts a new name), description, hair texture/type for hair, VAT, Featured and Visible. Product Media sits on the right.
    - **Options & Variants:** an option-type selector; a compact table with each option as a searchable combobox of values already in the catalogue (new ones allowed), SKU and status; Hide/Show and Remove; search when there are more than 8.
    - **Pricing & Stock:** one table with retail, wholesale, opening stock (or stock with Adjust), reorder level, SKU and status, using narrow numeric inputs. The 10+ wholesale rule is explained.
    - **Product Page:** benefits, how to use, ingredients, Featured, and the shop address (slug, read-only).
    - **Quick Preview**, on Basic Details and Product Page: main photo, name, brand, option, price and stock, with a choice of which option to preview.
    - **Validation** sits by each field (name, category, option, retail, wholesale ≤ retail, non-negative stock and reorder level). Save opens the first tab with a problem. Wholesale above retail shows as soon as it's typed.
    - **Unsaved work:** leaving with unsaved changes asks first (both the browser and in-app links). Discard asks, then reverts (edit) or goes back to Products (add).
  - `components/admin/photo-manager.tsx`: a drag-and-drop zone, "Make main" (star) on each photo, and a compact layout.
  - `components/combobox.tsx`: `allowCustom` ("Use “…”"), an `error` message, `hideLabel` and `variant="form"` (form-sized).
  - `app/admin/products/form-data.ts`: option values already in use (colours, shades, sizes, lengths).
  - The new and edit pages pass these through; the header moved into the form.
- Why: Nicholas asked for the Add Product page as a modern tabbed workspace instead of one long form.
- Not done: these need the database save functions (`admin_create_product` / `admin_update_product`) to accept more:
  - Colour + Length together (they take one option type per product);
  - a barcode per variant;
  - "Product Highlights" (no such field exists).
  These are follow-ups.
- Tested in the local preview, signed in as admin:
  - Add Product: typed a name → Options (Length, 2 options) → Pricing (1000 / 1500) → Basic. The tab switch took about 50 ms and the name was kept. "Wholesale price cannot exceed retail price" showed live.
  - Save opened Basic Details with "Category is required" and marked 3 tabs.
  - Clicking the Products breadcrumb asked "Leave without saving?", and Stay kept the work.
  - Edit Ballerina loaded name, category, brand, 2 photos and stock 16; Save Changes succeeded.
  - 375 px: no sideways scroll; the tabs scroll.
  - Found and fixed: tab switches took about 1 s (they re-fetched the page); the Pricing table scrolled sideways.
  - `tsc --noEmit` passes. I didn't create a new product in the live demo data.
- Follow-ups: Colour + Length combinations and barcodes in the save functions (migration); a test of creating a product.

## 2026-11-04: Claude: POS revamp to doctrine §22–§38 (variant-first, searchable filters)
- PR: (this PR, branch `claude/pos-variant-first`)
- Changed:
  - `components/combobox.tsx` (new, shared):
    - `Combobox`: opening it focuses the search; results narrow with every key, word-start matches first; arrow keys, Enter, Escape (focus returns) and Tab work; clear button; "No … matches" empty state; listbox ARIA; it opens towards the side with room, so it never runs off a phone screen.
    - `FilterChips` with Clear all.
  - `components/product-result-row.tsx` (new, shared): `ProductResultRow` (image, name — variant, category · brand, SKU, price, compact stock), plus `variantText()` and `stockText()`.
  - `app/admin/pos/product-finder.tsx`, rewritten:
    - filters are comboboxes with chips, and search, filters and tab are kept for the tab;
    - search is one row per exact variant within the active filters: arrow keys plus Enter adds, an exact SKU or barcode adds at once, Escape closes, focus returns to search after adding, and the empty state offers Clear filters / Try another search;
    - cards are variant-first: price and stock text at top, then name, variant, SKU, the wholesale break and one Add, white with a subtle border;
    - the product-level variant picker is removed, because results are already exact SKUs.
  - `app/admin/products/product-form.tsx`: Category is the shared combobox (sub-categories show their parent as a hint), with a "Choose a category" check on save.
- Why: Nicholas asked to build the POS changes from doctrine rules 22–38.
- Tested in the local preview, signed in as admin:
  - Category + "hair" showed Hair, Hair Pieces and Hair Care; "wig" + Enter picked Wigs; Color then offered only the 4 wig colours; Escape closed and returned focus; a Wigs chip appeared (22 matches).
  - "body wa" gave 6 variant rows with SKU, price and stock; Down ×4 + Enter added Honey Blonde 18" and cleared the search.
  - "best laa" showed the empty state with both actions.
  - POS → Recent Sales → Back kept the Wigs filter, chip and cart.
  - At 375 px there's no sideways scroll; the right-column dropdowns open leftward (found and fixed while testing).
  - Product form: "braid" + Enter chose Braids.
  - `tsc --noEmit` passes.
- Follow-ups (Known issues): the POS customer picker (no arrow keys yet), database search for large datasets, checkout town/county.

## 2026-11-04: Claude: Doctrine rules 22–38 (search, selection, filters, POS cards)
- PR: (this PR, branch `claude/doctrine-search-rules`)
- Changed:
  - `UX_NAVIGATION_DOCTRINE.md`: added Nicholas's rules 22–38 in three groups (search, selection and filters; POS product presentation; building blocks) and the final system rule ("search before scroll…"). The contents and section headings are grouped to match.
  - Enforcement now also covers dropdowns, comboboxes and product cards. Three more agent "don'ts". Review questions 12–15 added.
  - `.github/pull_request_template.md`: four matching checklist items.
  - `docs/PROJECT_STATE.md`: a decision row, and the Known issues audit extended with where the system falls short of the new rules. The main gaps:
    - there's no shared combobox, so long lists are still plain selects;
    - the POS filters have no chips and reset when you leave the POS;
    - POS search shows one row per product rather than per exact variant, and cards lack the SKU and compact stock text;
    - there's no empty state when search finds nothing;
    - search runs in the browser (deliberate for the offline POS);
    - checkout town and county are free text.
- Why: Nicholas made these rules mandatory system-wide.
- Tested: documentation only. I read the files back and checked the anchors and links.
- Follow-ups: rule 29 asks to revamp the POS cards. That's code, so it's a separate PR, together with the shared combobox (§35) that the POS filters will use first.

## 2026-11-04: Claude: UX Navigation Doctrine
- PR: (this PR, branch `claude/ux-navigation-doctrine`)
- Changed:
  - `UX_NAVIGATION_DOCTRINE.md` (new, repo root): Nicholas's doctrine, in full. It covers the 21 rules, enforcement, the developer/agent requirement, the PR review questions and the definition of done.
  - `.github/pull_request_template.md` (new): the PR sections from AGENTS.md §5 plus the UX Doctrine review checklist (11 questions, any "No" explained).
  - `AGENTS.md`:
    - pre-flight now reads the doctrine for UX work;
    - it's source of truth #5 (after PROJECT_STATE, before the design system), and mockups lose to it;
    - PR descriptions include the UX review;
    - definition of done includes doctrine compliance with the full chain tested on desktop and mobile;
    - the Lovable knowledge text includes it.
  - `docs/PROJECT_STATE.md`: decision row; repository layout; a Known issues audit of where the system doesn't comply yet (no paging on several admin lists, no drawers or master–detail, the receipt and thank-you dialogs, hardcoded Back links).
- Why: Nicholas asked for one doctrine that every change and PR is checked against.
- Tested: documentation only; links and section anchors checked by reading the files. No code changed.
- Follow-ups: work through the Known issues audit area by area. Before converting POS sale details from a page to a drawer, ask Nicholas: he asked for a page in PR #52, before the doctrine.

## 2026-11-04: Claude: POS lists and details as pages, not popups
- PR: (this PR, branch `claude/pos-pages`)
- Rule (Nicholas): pages for information, small dialogs only for confirmations.
- New pages inside the admin shell:
  - `/admin/pos/sales`: Recent Sales. Search covers order, customer and payment reference. Filters: date from/to, payment method, walk-in/registered customer, channel, min/max amount. Paged in the database (10/20/50, default 20), showing e.g. "Showing 1–20 of 30 sales".
  - `/admin/pos/sales/[number]`: Sale details. Customer, cashier, items, discount, VAT, payments and references, with Print Receipt, View Invoice and Order record.
  - `/admin/pos/suspended`: Active (soonest expiry first) and History tabs, search, the columns asked for, a live countdown, Resume / Extend / Release / View, and paging.
  - `/admin/pos/suspended/[reference]`: items held, customer, note and history, plus the actions.
- Small dialogs only for Extend (new expiry shown first) and Release, in `app/admin/pos/suspension-actions.tsx`. The POS's Recent Sales and Suspended Sales popups are removed (`suspended-sales.tsx` deleted).
- Back:
  - `components/admin/back-link.tsx`: `NavTrail` in the admin shell records this tab's pages. `BackLink` reads "← Back to <previous page>" and uses browser history, so search, filters, page and scroll return as they were. Opened directly, it goes to the page's parent.
  - Used on the new pages and on order, receipt, invoice and customer details.
- POS cart: kept in sessionStorage (`sparkle-pos-cart-v1`) across pages: lines, customer, discount and the resumed suspension. Resume from the Suspended Sales page opens `/admin/pos?resume=<id>`.
- Shared: `components/admin/list-controls.tsx` (FilterSelect, FilterInput, Pagination) and `lib/pagination.ts`. `LiveSearch` now resets `?page` when the search changes.
- Not added: Refund/Return on the sale page, because there's no refund function for completed sales.
- Tested in the local preview, signed in as admin:
  - POS (with 1 item in the cart) → Recent Sales → page 2 → sale SPK-1022 → Back landed on `?page=2`.
  - Search "SPK-1099" → sale → invoice ("Back to Sale SPK-1099") → Back → Back to the POS, with the cart intact.
  - Suspend → Suspended Sales page (Active (1), countdown) → Resume restored the cart with the "Resumed SUS-001004" note.
  - Detail page → Release dialog → Released.
  - Found and fixed two bugs: search kept the old page number; the cart was overwritten as empty on return.
  - `tsc --noEmit` passes.
- Earlier PR #51, now confirmed: after its migration was applied, suspend, extend, resume and pay (SPK-1099), automatic expiry by pg_cron, and release were all checked on the live database, with stock correct throughout.
- Follow-ups: none.

## 2026-11-04: Claude: POS refinement, suspended sales and search-first
- PR: (this PR, branch `claude/pos-suspended-sales`)
- **Suspended sales**, in the database. Migration `20261104120000_pos_suspended_sales.sql`:
  - tables `pos_suspensions` (`SUS-001001`…), `pos_suspension_items` and `pos_suspension_events`; staff read them, and changes go only through functions;
  - `pos_suspend_sale()` holds stock in `inventory_levels.reserved`, the same hold as online orders, so Available drops on the website and every till at once;
  - `pos_extend_suspension()` moves the expiry (within 7 days);
  - `pos_release_suspension()` returns the stock;
  - `pos_complete_suspended_sale()` releases the hold and records the sale through `pos_complete_sale()` in one transaction, so stock is deducted once;
  - `expire_pos_suspensions()` runs every minute through pg_cron (scheduled in the migration; if pg_cron isn't available the migration still applies), and on every till list as a backup;
  - every suspend, extend, release, expiry and completion is logged in events, and the list broadcasts on the admin topic.
- POS changes for suspensions:
  - Suspend (F6) with an optional note. The browser-only "Park" feature is removed.
  - A Suspended Sales (n) button and panel (`app/admin/pos/suspended-sales.tsx`): reference, customer, phone, items, total, note and a countdown (grey, amber under 6 h, red under 1 h).
  - Resume restores the cart, customer and discount; the stock stays held until payment. Extend offers +30 min to +24 h or a custom Nairobi time, showing the new expiry first. Release asks to confirm.
  - Paying a resumed sale goes through `pos_complete_suspended_sale`.
- **Search-first product area**, in `app/admin/pos/product-finder.tsx`:
  - The full catalogue no longer shows by default; instead there are tabs for Quick Picks (best sellers, 90 days), Recent Products (this cashier's sales), Fast-Moving (7 days) and Low Stock, all from real `order_items` and stock.
  - Search suggests as you type, across name, brand, category, colour, length and SKU, with image, attributes, brand and stock. Enter adds an exact SKU or barcode.
  - Filters: Category, Color, Size/Length, Brand/Supplier and Stock. They combine and only offer values that exist with the others.
  - A variant picker selects the exact variant (its SKU and stock record) by colour, shade, length and size.
  - Cards are compact and neutral.
  - Cart actions are now Clear, Suspend and Pay Now. Pink is kept for actions, active states and the total.
- Other: `lib/nairobi-time.ts`, shared with the order-estimate field.
- Left out: a separate supplier field (there's no suppliers table, so Brand is used); suspending while offline (the hold lives in the database).
- Tested in the local preview, signed in as admin:
  - the default tabs with real best sellers, and filter options from data;
  - "body wa" suggested 4 products with lengths, colour, brand and stock;
  - the picker showed 18" (BODYWAVELA-2) as out of stock with Add disabled, and added 14" to the cart;
  - Wigs narrowed colours, sizes and brands (22 matches);
  - `tsc --noEmit` passes.
- **Not tested yet:** suspend, extend, release, resume, pay, and expiry against the database. They need the migration, which is applied after merge.
- Follow-ups: apply the migration; check that pg_cron scheduled the job.

## 2026-11-04: Claude: Shopping incentives, and the cart and checkout redesign
- PR: (this PR, branch `claude/smart-incentives`)
- Decision (Nicholas, 2026-11-04): wholesale stays **per product at 10+ units of that product**. The cart total never triggers wholesale. A cart-value threshold applies only to free delivery (`store_settings.free_delivery_threshold`).
- Changed:
  - `lib/incentives.ts` (new): one rule for the website cart, checkout and POS.
    - Wholesale nudge: the product closest to its wholesale break. It's taken from the engine's own price breaks, so a saving appears only when the engine really has a cheaper price. It shows only when the customer is at least halfway there, and never asks for more units than are in stock.
    - Free delivery: amount remaining, progress and unlocked, worked out with `deliveryFee()`, the same rule as the database.
  - `components/shop/savings-nudge.tsx` (new): one calm card, soft pink while approaching and soft green when unlocked, with a progress bar.
  - Cart page (`app/(shop)/cart/page.tsx`) rebuilt to Nicholas's design: item cards with stock status and a quantity stepper, a trust strip, and an Order Summary with promo, a pink Total bar and the nudge.
  - Checkout (`wizard.tsx`):
    - a new header and stepper, and step cards with an icon tile and subtitle;
    - quantity and remove in the cart step, and inputs with icons in the details step;
    - pink-bordered delivery cards, and payment options with radio circles;
    - a summary with a pink total, the nudge and a trust row;
    - the summary follows the address as it's typed: delivery fee and free-delivery progress.
  - POS: the same wholesale nudge under the total, and a "Wholesale pricing applied" badge. There's no delivery at the till.
  - `LinePrice.breaks` in `lib/cart.tsx`; `DeliveryRules` exported from `lib/format.ts`.
- Not changed: the pricing engine, the database and the 10+ rule. The nudges only display what the engine already decides.
- Tested in the local preview:
  - Cart: 6 serums gave "Add 4 more…" until stock (3) was known, then the nudge hid itself. At 3 serums (KES 8,400) it showed "Add KES 1,600 more for free Nairobi delivery" with a progress bar. It updated instantly on quantity change.
  - Checkout: all 4 steps at 1440 width, and payment at 375 with no sideways scroll. Changing the town to Mombasa gave a KES 500 fee and "free Mombasa delivery"; pickup gave Free with no nudge.
  - POS: 6 × Body Wave 14" gave "Add 4 more… KES 13,900 each, saves KES 46,000". At 10 it applied wholesale automatically, with the badge.
  - `tsc --noEmit` passes.
- Not done: the decorative flower and perfume images from the mockups (no image assets).
- Follow-ups: none.

## 2026-11-04: Claude: Simpler customer tracking steps
- PR: (this PR, branch `claude/simpler-tracking-steps`)
- Changed:
  - `app/(shop)/order/[number]/order-data.tsx`: customers now see 4 delivery steps: Confirmed, Processing, Out for Delivery, Delivered. The internal `packed` status (Ready for Dispatch) counts as Processing until the order is `dispatched`.
  - `track/page.tsx`: a packed order's banner reads "Preparing your order · Your order is packed and will be on its way soon."
  - The order details timeline uses the same steps. Pickup stays at 4 steps (Confirmed, Processing, Ready for Pickup, Collected). The admin flow and the `order_status` enum are unchanged.
- Why: Nicholas asked for simpler, calmer customer tracking.
- Tested: local preview of SPK-1094 (delivered). The tracker shows 4 evenly spaced green steps with times. `tsc --noEmit` passes. Not seen in a browser: a packed order (it maps through the same stage list).
- Follow-ups: none.

## 2026-11-04: Claude: Delivery estimate is always Nairobi time
- PR: (this PR, branch `claude/eta-nairobi-time`)
- Changed: `app/admin/orders/[id]/order-actions.tsx`: the Estimated delivery field is read and shown as Nairobi time (UTC+3), not the device's timezone. It's labelled "(Nairobi time)".
- Why: found while testing #47 in a browser set to Los Angeles. "6:00 PM" would have been saved as 6 PM Los Angeles time (5 AM in Nairobi) and shown to the customer that way.
- Tested: on the live database after applying migration `20261103120000`, I moved test order SPK-1094 from the admin page through Processing → Packed → Dispatched (estimate 4 Nov, 6:00 PM) → Delivered, with its tracking page open in another tab. Each change appeared within about a second, with no reload (realtime, not the 30 s fallback). The banner showed "Estimated Delivery · Nov 4, 2026 · By 6:00 PM", then "Delivered Nov 4, 2026 at 12:44 AM." `tsc --noEmit` passes. Not tested: a signed-in customer (not staff) receiving the live update. The policy's customer check is the same expression, but only the staff branch was exercised.
- Follow-ups: none.

## 2026-11-03: Claude: Rider banner, delivery estimate and live tracking
- PR: (this PR, branch `claude/track-rider-banner`)
- Changed:
  - Nicholas's rider image is now a fixed asset, `public/brand/delivery-rider-banner.webp` (2000×667, unchanged). It's used as a full-width banner on the Track Order page.
    - Desktop: live text on the left, the image on the right, its plain left edge faded into the banner colour.
    - Phone: the text, then the image cropped to the rider.
    - The SVG rider (`components/shop/delivery-rider.tsx`) was removed.
  - Banner text by status:
    - Processing: "Preparing your order".
    - Ready for Dispatch: "Your order is packed and ready to leave."
    - Out for Delivery: "Estimated Delivery" with the date and "By <time>", or "Out for Delivery" if no estimate is set.
    - Delivered: "Delivered <date> at <time>", from the delivered event.
  - Migration `20261103120000_order_tracking_eta_live.sql`:
    - new column `orders.estimated_delivery_at`;
    - `set_delivery_estimate()`, staff only;
    - trigger `orders_broadcast_customer`, which broadcasts on the private topic `order:<id>` when status, payment or estimate changes;
    - a policy on `realtime.messages` so only that order's customer (and staff) receive it.
  - Admin order page: an "Estimated delivery" date-time field when an order is packed (saved as it's dispatched) or dispatched (Save).
  - `components/shop/live-order.tsx` replaces `components/auto-refresh.tsx`. The tracking page re-renders the moment staff move the order on, and polls every 30 s only while the live connection is down. `lib/live.ts` accepts `order:<id>` topics.
- Why: Nicholas sent the rider banner and asked for an estimated delivery from real data, with live updates.
- Tested:
  - Local preview of SPK-1094 at 1440 and 375 widths: the banner layout is as specified, with no sideways scroll. `tsc --noEmit` passes.
  - **Not tested:** the migration against the live database (the database tool refused the rolled-back test; check after applying); live updates end to end; the admin estimate field in a browser; the Out for Delivery and Delivered banner text in a browser.
- Follow-ups: apply the migration after merge, then test staff → customer live updates.

## 2026-11-03: Claude: Track Order page
- PR: (this PR, branch `claude/track-order-page`)
- Changed:
  - New page `app/(shop)/order/[number]/track/page.tsx`, to Nicholas's reference:
    - summary strip: number, date, current status and delivery method;
    - a 5-step progress bar: Confirmed, Processing, Ready for Dispatch, Out for Delivery, Delivered, each with the time it happened. Pickup orders get 4 steps: Confirmed, Processing, Ready for Pickup, Collected. On a phone the steps are stacked;
    - a pink "Delivery Update" card with a rider illustration (`components/shop/delivery-rider.tsx`, inline SVG);
    - the items with Qty; Delivery Details; "What's next?"; View Order Details and Contact Support.
  - Cancelled orders and till sales show their event list.
  - It refreshes itself every 30 s and when the customer returns to the tab (`components/auto-refresh.tsx`), because customers can't receive the staff realtime topic.
  - The order loading and stages moved to `app/(shop)/order/[number]/order-data.tsx`, shared with the details page. The details timeline now uses the same 5 stages.
  - Track Order on the details page and in the confirmation modal opens this page.
- Not built: the estimated delivery date and time, because no delivery estimate is stored or defined. The card shows where the order actually is instead ("Order confirmed", "On the way", "Delivered" with the date).
- Why: Nicholas asked that Track Order show this design.
- Tested: local preview of SPK-1094 (confirmed) at 1440 and 375 widths, with no sideways scroll. `tsc --noEmit` passes. Not seen in a browser: the later stages (processing through delivered), pickup, and cancelled orders, because there was no such test order to view.
- Follow-ups: an ETA needs a rule from Nicholas (e.g. same day in Nairobi, 1–3 days elsewhere) or a date staff set at dispatch.

## 2026-11-03: Claude: Order details page redesign
- PR: (this PR, branch `claude/order-details-page`)
- Changed:
  - `app/(shop)/order/[number]/page.tsx`, rebuilt to Nicholas's reference:
    - an account side menu (desktop);
    - Back to Orders, and "Order Details" with Download Invoice (if there's an invoice), Print Receipt (if paid) and Track Order;
    - a pink summary strip: number, date, status and total paid;
    - Items Ordered with photo, variant tags (colour, shade, length, size), price, qty and total, then subtotal, discount, VAT, delivery fee and Total Paid;
    - Need Help? → /contact;
    - Order Timeline in 4 customer stages (Confirmed, Processing, Out for Delivery / Ready for Pickup, Delivered / Collected); till and cancelled orders keep the event list;
    - Payment Information with a copyable reference and the payment date;
    - Delivery (or Pickup) Information.
  - A paid order still at `pending` shows as Confirmed to the customer.
  - `components/copy-button.tsx` (new), shared with the confirmation modal.
  - `app/(shop)/account/page.tsx`: anchors `#addresses`, `#notifications` and `#settings` for the side menu.
- Left out: "Payment Methods" in the menu (there are no saved payment methods) and "Expected Delivery" (no delivery date is stored). Neither was invented.
- Why: Nicholas asked that View Order Details open this design.
- Tested: local preview of SPK-1094 at 1440 and 375 widths. The layout matches, and there's no sideways scroll on a phone. `tsc --noEmit` passes. Not tested: a till order, a cancelled order or a split payment on this page (code paths kept from before).
- Follow-ups: none.

## 2026-11-03: Claude: Order confirmation modal
- PR: (this PR, branch `claude/order-confirmation-modal`)
- Changed:
  - `components/shop/order-confirmed-modal.tsx` (new), to Nicholas's reference. White card with a soft pink border and a wave along the bottom, and a round close button.
  - It shows: a green check with pink and yellow confetti; "Thank you, Grace!" and "Your order is confirmed."; an Order Number pill; a pink summary card. The card has rows for Total, Payment (green "M-Pesa – Paid" badge, or amber cash on delivery / pay at the shop), Reference with a copy button, and Delivery.
  - Below the card: the updates line, Track Order (`/order/<n>#tracking`), Continue Shopping (`/shop`) and View Order Details (`/order/<n>`). Escape or X closes it.
  - `app/(shop)/checkout/wizard.tsx`: the confirmation step opens the modal. A small card stays behind it, with View Confirmation (opens it again) and View Order Details.
  - `app/(shop)/order/[number]/page.tsx`: `id="tracking"` on the tracking card.
- Why: Nicholas asked for the confirmation to match his design.
- Tested:
  - Local preview with SPK-1094's details in the checkout state, at 1280 and 375 widths. The layout matches; on a phone nothing wraps or scrolls sideways.
  - Close works, and the link targets are correct. `tsc --noEmit` passes.
  - Not tested: the copy button actually copying, because the preview browser blocks the clipboard. A browser fallback is in place.
- Follow-ups: none.

## 2026-11-03: Claude: M-Pesa payment modal redesign
- PR: (this PR, branch `claude/mpesa-modal`)
- Changed:
  - `components/shop/mpesa-modal.tsx` (new): the checkout M-Pesa prompt to Nicholas's reference. White card, 28px corners, `min(92vw, 520px)` wide; M-Pesa mark on soft green; "Check your phone"; number in bold as +254 …; grey #F5F5F7 instruction box with the amount in bold and the shop name in #E6007E; countdown ring (5 min, pink arc); "Waiting for payment…"; Resend Request (30 s cooldown); Cancel Payment; pale pink wave. States: waiting, paid (green check, reference, continues by itself after ~2 s or on Continue), failed, expired, cancelled, each with Send New Request.
  - It reads `orders.payment_status` every 3 s, so a real M-Pesa callback would be picked up with no reload.
  - The demo simulation moved out of the card into a dark "Demo mode" strip below it (Approve / Decline). The big "Simulate Successful Payment" button is gone.
  - `app/(shop)/checkout/wizard.tsx`: uses the modal; the old inline modal and `simulateMpesa` removed. The modal stays up until the confirmation step loads, so the "already placed" card no longer flashes.
- Why: Nicholas asked to revamp only the payment popup to match his reference, with live states and the demo control kept apart.
- Tested: local preview as Grace, desktop (1280) and phone (375) widths. Decline → failed, Send New Request → waiting, Cancel → cancelled, Approve → "Payment successful" with reference → confirmation (SPK-1094 and SPK-1095, paid test orders in the live demo DB). Phone layout scrolls with nothing cut off. `tsc --noEmit` passes. Not tested: letting the 5-minute timer run out (expired state), and the transition fix after the last change (checked by code, not re-run).
- Follow-ups: real Daraja STK push and callback when M-Pesa credentials are available.

## 2026-11-02: Claude: Receipt as a PDF: print at receipt size, share on WhatsApp
- PR: (this PR, branch `claude/receipt-pdf`)
- Changed:
  - `lib/receipt-pdf.tsx` (new): the receipt as a PDF, same design, 80 mm wide and exactly as long as the content. Woff font copies added to `public/fonts`; the woff2 receipt fonts moved there from `lib/fonts`.
  - `components/receipt-actions.tsx` (new): Print (prints the PDF from a hidden frame), PDF download, Share PDF (Web Share with the file), Send on WhatsApp (customer number + private link). Used in the till dialog, both receipt pages and the link page. `components/print-button.tsx` removed; the old plain-text receipt removed.
  - Migration `20261102120000_receipt_links.sql`: `orders.receipt_token` and `public_receipt()`. New page `/r/[token]` (no sign-in, not indexed). `completeSale` returns the token.
- Why: Nicholas asked that the receipt reach customers on WhatsApp as the file (PDF, same design and size), and that printing uses the receipt size without wasting paper.
- Tested:
  - PDFs rendered for a 1-line and a 7-line receipt: one page each, 80 mm wide, height fits the content (592 and 892 pt), fonts and logo embedded.
  - Live database, in a block that rolled back: tokens unique; the link returns a paid order's receipt; unpaid or unknown tokens return nothing; anon still can't read orders.
  - `tsc --noEmit` and `next build` pass.
  - Not tested yet: the link page, Print, Share PDF and WhatsApp in a browser (need the migration, applied after merge); printing on a real receipt printer.
- Follow-ups: apply the migration after merge; WhatsApp Business API if fully automatic sending is wanted.

## 2026-11-02: Claude: Receipt to Nicholas's type and colour spec
- PR: (this PR, branch `claude/receipt-spec`)
- Changed: `components/receipt-document.tsx`: Inter (400/500/600/700, Arial/Helvetica fallback) for everything and Dancing Script only for the thank-you line; his colours (navy #0F1738, body #252B3A, muted #6B7280, dividers #D7DCE5 solid and #9CA3AF dashed, pink #E6007E for the total and slogan only, #FDEBF3 table heading and total box); his sizes (RECEIPT 24px/700, metadata 11.5px, table heading 10.5px/700 uppercase, products 12.5px/600, SKU 9.5px, money 12.5px/600, TOTAL 21px and amount 24px/700, thank-you 21px, slogan 10.5px/600 with 0.25em spacing); money in tabular figures, right-aligned; logo 110px wide; 85px QR area.
- Why: Nicholas sent an exact typography and colour spec for the receipt.
- Fonts are bundled (`lib/fonts`: Inter 400–700 and Dancing Script 500, SIL OFL, from Fontsource) through `next/font/local`, because a local build failed once when downloading Google fonts.
- Note: the QR stays an empty, labelled 85px space (black on white once KRA issues one).
- Tested: local preview of SPK-1077: computed fonts, sizes, weights and colours match the spec. `tsc --noEmit` and `next build` pass.
- Follow-ups: none.

## 2026-11-02: Claude: One receipt design across the system
- PR: (this PR, branch `claude/receipt-design`)
- Changed:
  - `components/receipt-document.tsx` (new): Nicholas's receipt mockup as a till-roll slip (logo, address, KRA PIN; RECEIPT with No/Date/Time/Cashier or "Sold: Online shop"/Customer; Qty-Item-Amount with VAT; subtotal, VAT, pink Total; payment method, reference, amount paid, change; points earned and tax invoice no.; handwritten thank-you; eTIMS QR placeholder; GLOW • SLAY • SPARKLE).
  - `lib/receipt.ts` (new): `ReceiptData` and the plain-text copy; `lib/receipt-data.ts` (new): receipt from an order (RLS decides access).
  - Till: the receipt pop-up uses it, with the cashier's name (`app/admin/pos/page.tsx` passes it); `completeSale` returns each line's amount with VAT.
  - New pages `/admin/orders/[id]/receipt` and `/order/[number]/receipt`, linked as "Print receipt" (admin order) and "View receipt" (customer order) when paid. `components/print-button.tsx` (new).
  - `app/globals.css`: only the receipt prints when one is shown, on an 80 mm page.
- Why: Nicholas asked to use his receipt design throughout the system.
- Tested (local preview, live data): receipt page for SPK-1077 (till, cash) and SPK-1045 (online, M-Pesa) match the mockup; a till sale (SPK-1081, Ballerina, KES 200 cash) shows the new receipt with amount paid KES 200 and change KES 26, tax invoice INV-1004; the browser accepts the 80 mm print page. `tsc --noEmit` and `next build` pass.
- Not tested: printing on a real receipt printer; the customer view of the receipt (same component, customer access by RLS).
- Follow-ups: none.

## 2026-11-02: Claude: System check, and indexes on foreign keys
- PR: (this PR, branch `claude/fk-indexes`)
- System check (no changes): deploy, migrations (22 = 22), typecheck, RLS on every table with policies, security-definer functions all with a fixed search_path; anon can call only the public catalogue/stock/quote/VAT-rate functions. Orders, payments, stock, loyalty and invoices all reconcile. Live pages 0.5–0.8 s warm. Found: 25 foreign keys without an index; 6 paid online orders still "pending" and 1 unpaid order (SPK-1078) from 30 Oct; 2 variants out of stock, 8 low; PostCSS advisory inside Next.js (fix needs Next 16); 38 old remote branches. The Supabase advisors tool returned "no permission" for this account, so the checks were done in SQL.
- Changed: migration `20261102090000_foreign_key_indexes.sql` adds the 25 indexes.
- Why: Nicholas approved adding the indexes after the check.
- Tested: live database in a block that rolled back: no foreign key left without an index; nothing kept.
- Follow-ups: apply after merge; Nicholas to process the waiting orders; Next 16 upgrade and branch clean-up when wanted.

## 2026-10-31: Claude: Sparkle-styled WhatsApp button
- PR: (this PR, branch `claude/whatsapp-sparkle`)
- Changed: `components/shop/whatsapp-chat.tsx`: the WhatsApp logo button uses a light Sparkle pink-to-blue gradient (#f074b2 → #ea5ea3 → #5ac7f7, lightened at Nicholas's request; the white logo sits on the ~3:1 mid pink), with three small four-point sparkles that twinkle in turn and a soft pink glow; the contact list has a matching gradient header and icons. `app/globals.css`: `sparkle-twinkle` and `sparkle-glow` animations, switched off for people who ask their device to reduce motion.
- Why: Nicholas asked for the WhatsApp button to be Sparkle inspired. (WhatsApp's brand guidelines prefer their green; noted to Nicholas.)
- Tested: local preview: button and twinkling sparkles show; the list shows Support, Admin and Sales with gradient icons. `tsc --noEmit` passes.
- Follow-ups: none.

## 2026-10-31: Claude: WhatsApp logo button
- PR: (this PR, branch `claude/whatsapp-icon`)
- Changed: `components/shop/whatsapp-chat.tsx`: the floating "Chat on WhatsApp" pill is now a round button with the official WhatsApp logo in WhatsApp green (glyph from Simple Icons, CC0); the contact list uses the same logo. It still asks who to message when there are several contacts.
- Why: Nicholas asked for just the official WhatsApp icon.
- Tested: local preview (live data, 3 contacts): the green logo button shows bottom right; tapping it lists Support, Admin and Sales with the logo; Escape closes it. `tsc --noEmit` passes.
- Follow-ups: none.

## 2026-10-31: Claude: WhatsApp contacts with a chooser; Maureen is the main contact
- PR: (this PR, branch `claude/whatsapp-contacts`)
- Changed:
  - Migration `20261101180000_whatsapp_contacts.sql`: `store_settings.whatsapp_contacts` (labelled list) replaces `whatsapp`; Maureen (Support, 0702 388 724) is the main contact.
  - `components/shop/whatsapp-chat.tsx` (new): the floating button opens the chat directly with one contact, or lets the customer choose (label and number) when there are several.
  - Settings: "WhatsApp contacts" list (label + number, add/remove); phone numbers use the same editor (`ContactList`).
  - Main contact (`mainWhatsapp()`) used on invoices (page and PDF), the shop footer, the homepage support card and the admin help link. Contact page shows only the main number, for WhatsApp and calls.
- Why: Nicholas asked for Maureen's number instead of his on invoices and the contact page, and for the chat button to offer several labelled numbers (support, sales, admin).
- Tested: live database in a block that rolled back: contacts set to Maureen, old column gone, a non-list refused; nothing kept. `tsc --noEmit` and `next build` pass. The chooser and pages can only be checked live after the migration is applied.
- Follow-ups: add Sales/Admin numbers in Settings when known.

## 2026-10-31: Claude: Invoices show the shop KRA PIN from Settings
- PR: (this PR, branch `claude/invoice-kra-pin`)
- Changed:
  - Migration `20261101150000_invoice_seller_kra_pin.sql`: fills the shop PIN on invoices issued before it was saved (INV-1001), unless sent to eTIMS; trigger `store_settings_fill_invoice_pin` does the same on future saves.
  - `components/invoice-document.tsx`, `lib/invoice-pdf.tsx`: use the PIN in Settings if the invoice has none, and never print "Not set" (the line is hidden if there is no PIN at all).
- Why: Nicholas saw "KRA PIN: Not set" on INV-1001 although the PIN is in Settings.
- Tested: live database in a block that rolled back: INV-1001 gets P050948567T; a later PIN change in Settings doesn't rewrite it; nothing kept. `tsc --noEmit` and `next build` pass.
- Follow-ups: apply the migration after merge.

## 2026-10-31: Claude: Invoice footer from Nicholas's second template
- PR: (this PR, branch `claude/invoice-footer`)
- Changed: `components/invoice-document.tsx`, `lib/invoice-pdf.tsx`: no colour band at the top; the eTIMS notice has the QR area beside it; new footer with thanks, hours and WhatsApp, "Glow · Slay · Sparkle" in a handwriting font with a heart flourish, the shop's categories (`INVOICE_FOOTER_CATEGORIES`), and a soft pink wave and leaf. In the PDF the footer sits at the bottom of every page. Added `great-vibes-400.woff`; removed the unused serif italic.
- Why: Nicholas preferred a second template. Agreed changes from it: keep the official logo (the image had another one), show the slogan once (in the footer), keep the thank-you, hours and contact line, keep the QR as a placeholder until KRA issues one, and use the real KRA PIN.
- Tested: PDF for INV-1001 rendered and checked visually; the on-screen invoice checked at desktop width. `tsc --noEmit` and `next build` pass.
- Follow-ups: none.

## 2026-10-31: Claude: Invoice to Nicholas's template
- PR: (this PR, branch `claude/invoice-template`)
- Changed: `components/invoice-document.tsx` and `lib/invoice-pdf.tsx` rebuilt to Nicholas's invoice image: pink/blue band, serif shop name, invoice number with a green Paid badge, facts row with the total in pink, Billed to and Payment details cards, pink table header with #, VAT column titled "VAT (16%)" when all lines share one rate (else per-line rates), tax summary with a total row, pink totals box, amber eTIMS notice, footer with hours and "Glow · Slay · Sparkle". `vatHeading()` added to `lib/invoices.ts`. Serif font files added.
- Why: Nicholas sent the template to use.
- Deviation from the template: its QR code is shown as an empty placeholder labelled "Available after transmission". A real KRA QR exists only after eTIMS accepts the invoice, so a printed sample QR would mislead anyone scanning it.
- Tested: PDFs rendered for the template case (INV-1001, cash, KES 174) and a busier case (discount, delivery, exempt line, split payment) and checked visually; the on-screen INV-1001 page checked at desktop and phone width (no sideways scroll). `tsc --noEmit` and `next build` pass.
- Follow-ups: none.

## 2026-10-31: Claude: Make the invoice PDF in the browser
- PR: (this PR, branch `claude/invoice-pdf-browser`)
- Changed:
  - `components/invoice-actions.tsx`: View PDF and Download PDF make the PDF in the browser (the PDF module loads on click), open it in a new tab or save it as `INV-…_Sparkle.pdf`.
  - `lib/invoice-pdf.tsx`: `invoicePdf()` returns a Blob; fonts and logo come from the site's `public/` files.
  - Removed the server PDF routes, `lib/invoice-response.ts` and the `next.config.ts` PDF settings from #31. `InvoiceBundle` moved to `lib/invoices.ts`.
- Why: after #31 the live PDF still failed (500, now caught) while working locally. Vercel's logs and protected previews need Nicholas's Vercel login, so the cause couldn't be read; making the PDF in the browser removes the server step.
- Tested: local production build: View PDF on INV-1001 gives a 72 KB PDF with all four Plus Jakarta Sans weights and the logo image. `tsc --noEmit` and `next build` pass. Live check after deploy still to do.
- Follow-ups: none.

## 2026-10-31: Claude: Fix the invoice PDF on Vercel
- PR: (this PR, branch `claude/invoice-pdf-vercel`)
- Changed:
  - `lib/invoice-pdf.tsx`: reads the font files and logo from disk (logo passed as data) instead of fetching them from the site.
  - `next.config.ts`: `serverExternalPackages` for `@react-pdf/renderer`, and `outputFileTracingIncludes` so the PDF routes ship with `public/fonts` and the logo PNG.
  - `lib/invoice-response.ts`: logs a failure with the invoice number and returns a plain message.
- Why: after #30 deployed, the live `/admin/invoices/[id]/pdf` returned 500 while the same build worked locally.
- Tested: local production build (`next build` + `next start`): INV-1001 PDF downloads (200, `attachment; filename="INV-1001_Sparkle.pdf"`); the route's traced files include the 4 fonts, the logo and `@react-pdf`; a sample PDF rendered from disk assets shows the logo and brand font. Live check after deploy still to do.
- Follow-ups: none.

## 2026-10-31: Claude: Branded tax invoice with PDF view and download
- PR: (this PR, branch `claude/invoice-design`)
- Changed:
  - `components/invoice-document.tsx`: redesigned. Logo, brand colour band, invoice number and paid status, key facts (issued with year, order, currency, amount), Billed to and Paid with cards, item table (cards on phones), VAT summary, eTIMS status, totals box, thank-you footer with hours and WhatsApp.
  - `lib/invoice-pdf.tsx` (new) and PDF routes `/admin/invoices/[id]/pdf`, `/order/[number]/invoice/pdf`: the same design as an A4 PDF in the site font; "View PDF" opens it, "Download PDF" saves it as `INV-…_Sparkle.pdf`. An order with a credit note gets both pages in one file.
  - `lib/invoice-data.ts` (new): loads an invoice with its order's payments and the shop details. `lib/invoice-response.ts` (new): the PDF response.
  - `components/invoice-actions.tsx` replaces `components/print-button.tsx` (removed).
  - `lib/format.ts`: `formatDateTimeFull` (date with the year, for documents).
  - New dependency `@react-pdf/renderer` 4.9.0; logo PNG and font files for the PDF.
- Why: Nicholas asked for an invoice with the logo, cleaner branded fonts and a well-organised layout that can be previewed, viewed and downloaded. Printing from the in-app browser had no preview.
- Tested:
  - Local preview of INV-1001: the page renders and `/pdf` returns `application/pdf` (71 KB, `INV-1001_Sparkle.pdf`).
  - A sample PDF with a discount, delivery, an exempt line and a split payment was rendered and checked visually; columns align and totals match.
  - `tsc --noEmit` and `next build` pass.
  - Not tested: the phone layout of the on-screen invoice, and the PDF on the live site until deployed.
- Follow-ups: shop KRA PIN still not set. The PIN sent in chat (P051234567X) is the example from the instructions, so it wasn't saved.

## 2026-10-31: Claude: VAT and KRA tax invoices (eTIMS-ready)
- PR: (this PR, branch `claude/etims-invoicing`, built on `claude/pos-checkout-flow`)
- Changed:
  - Migration `20261101120000_vat_and_etims_invoices.sql` (see PROJECT_STATE, Database 20): tax types on products, KRA PINs, VAT on orders and lines, the `invoices` table, automatic tax invoices and credit notes, and VAT in `place_order()` and `pos_complete_sale()`.
  - `lib/tax.ts` (new): the same VAT rule as the database, in whole cents; tax type labels; KRA PIN check.
  - Till: VAT per line on top of prices, VAT row, receipt shows VAT and the tax invoice number.
  - Cart and checkout: VAT row; totals include VAT.
  - Admin: Invoices list (eTIMS queue, credit notes, search) and printable tax invoice; order page shows VAT and links its invoice; Settings → Tax and KRA (shop KRA PIN, VAT registered); product form → VAT tax type; customer page → KRA PIN.
  - Customer: order page shows VAT and "View tax invoice".
  - `kes()` shows cents when an amount has them.
- Why: Nicholas asked for invoicing and tax for KRA eTIMS. Decisions: VAT registered, prices VAT-exclusive, build now and connect eTIMS when the KRA credentials are available.
- Tested:
  - Live database, in a block that rolled back: a till sale paid at the pre-VAT amount is refused (KES 46.40 still to pay); a sale with a discount and an exempt item gives VAT 42.79 and total 480.79, and the invoice lines add up to the total; not VAT registered gives type D and no VAT; an online order gets VAT on delivery, no invoice until paid, an invoice after `pay_order`, and a credit note after `cancel_order`; the customer sees only her own invoices; anon sees none; `apply_order_tax` can't be called from the API. Nothing was left behind.
  - `lib/tax.ts` gives the same figures as the database for those cases.
  - `tsc --noEmit` and `next build` pass.
  - Not tested in the browser: the screens need the migration, which is applied after merge.
- Follow-ups: apply the migration right after merge (the till refuses pre-VAT payments once it's applied); set the shop KRA PIN; connect eTIMS when KRA credentials arrive.

## 2026-10-31: Claude: POS cart and payment always in view
- PR: https://github.com/nicsdeep/sparklebeauty/pull/28 (branch `claude/pos-checkout-flow`)
- Changed: `app/admin/pos/terminal.tsx`
  - The cart and payment panel sits beside the products from 1024 px wide (was 1280 px). Below that it is a drawer opened from a bar fixed to the bottom of the screen, which shows the item count, total and a Pay button, plus "Added …" after each Add (or the error, e.g. not enough stock).
  - Product cards show the real stock and a separate "N in cart" tag. Before, the stock number dropped on Add, which looked like stock was being taken before payment.
  - The receipt buttons under Complete are labelled "Reprint/Resend Last Receipt".
- Why: Nicholas reported that tapping Add reduced stock and nothing else happened, with no visible way to pay. On screens under 1280 px the cart was about 12,000 px down, below every product.
- Tested (local preview, live database):
  - At 1024×768 the cart is beside the products. Sale SPK-1066 (3 × Ballerina (Kids), KES 450) was completed with KES 100 cash + KES 350 card; the receipt lists both payments, and stock went from 36 to 33.
  - At 768×1024 the bottom bar shows "Added …" and the total; one tap on Pay opens the cart with the payment options.
  - `tsc --noEmit` passes.
- Follow-ups: none.

## 2026-10-31: Claude: Search as you type, faster pages, one-click buttons
- PR: (this PR, branch `claude/fast-search`)
- Changed:
  - `components/search-suggest.tsx` (new): suggestions while typing in the shop header (desktop and phone menu) and the admin top bar. Keyboard arrows and Enter work; "See all results" opens the results page.
  - `components/live-search.tsx` (new): list pages filter as you type (admin orders, products, customers, inventory, search; shop page).
  - `components/shop/sort-select.tsx` (new): the shop sort applies on pick, replacing the separate Apply button.
  - `components/submit-button.tsx` (new): server-action buttons (sign-in, demo sign-in, sign-out, save preferences, mark notifications read, checkout sign-in) disable themselves and show a spinner, so one click is enough.
  - `app/(shop)/loading.tsx`, `app/admin/loading.tsx` (new): skeleton shown at once on navigation.
  - `vercel.json`: `regions: ["dub1"]`, next to the database.
  - `lib/auth.ts`, `lib/catalog.ts`: `getUser`, `getProfile`, `getCategories` cached per request; shop search matches name, brand and category; the product page loads the product and the user in parallel.
- Why: Nicholas asked for autocomplete in every search bar, buttons that work on the first click, and faster pages. Live timing showed the server running in Washington (`iad1`) while the database is in Ireland, and pages taking 1–4 s.
- Tested:
  - Local preview: typing "bra" in the shop header lists Braids and Kids Braids categories and matching products; "gra" in the admin bar lists Grace's orders and her customer record; typing in the Orders filter narrows the table on each key and keeps focus; the shop sort applies on pick; phone layout checked.
  - `next build` and `tsc --noEmit` pass.
  - Not tested: live page timings after the region change, until this is deployed.
- Follow-ups: measure live timings after deploy.

## 2026-10-31: Claude: Split payments at the POS
- PR: (this PR, branch `claude/split-payments`)
- Changed:
  - Migration `20261101090000_pos_split_payments.sql`: `pos_complete_sale()` takes `p_payments` (list of `{method, amount, phone?, reference?}`) instead of one method, tendered amount and phone. Validates the total, change (cash only), M-Pesa code format and reuse, and offline cash-only. Records one `payments` row per method and returns them.
  - `app/admin/actions.ts`: `completeSale` takes `payments`; new types `PosPayment`, `PosPaymentMethod`, `PosRecordedPayment`.
  - `app/admin/pos/terminal.tsx`: payment panel with up to 5 payments (M-Pesa, cash, card, bank), balance and change, one-tap "pay the balance by" buttons, M-Pesa code entry, receipt listing every payment. The sale panel now scrolls inside itself on short screens so the Complete button is always reachable.
  - Order pages (`app/admin/orders/[id]`, `app/(shop)/order/[number]`) and POS recent sales list all payments of a split sale.
- Why: Nicholas asked that a customer can pay part in cash and the rest by M-Pesa or bank at the till, instead of being sent away to deposit the balance.
- Tested:
  - Live database, in a block that rolled back: cash + M-Pesa code, card + over-tendered cash (change from cash only), cash + bank + M-Pesa, retry returns the same payments, and the errors for short payment, over-charged M-Pesa, reused or malformed M-Pesa code, and offline card. Nothing was left behind.
  - Local preview as the demo cashier: 350 cash on a KES 18,500 sale shows a KES 18,150 balance; one tap on Bank fills it and the button becomes "Complete Sale". `tsc --noEmit` passes.
  - Not tested: completing a split sale from the browser, because the migration is applied only after merge.
- Follow-ups: apply the migration after merge.

## 2026-10-30: Claude: Clean vector logo, and a footer colourway
- PR: (this PR, branch `claude/clean-logo`)
- Changed:
  - `public/brand/sparkle-logo.svg`: replaced the rough straight-line trace with a clean redraw of the original. The mark is traced from `td2/Sparkle_Beauty_Logo_Original_Clear.png` into smooth Bezier curves; the wordmark is Barlow ExtraBold converted to outlines, each letter fitted to its box in the original. Same colours (`#FB0982`, `#16AEF7`) and layout.
  - `public/brand/sparkle-logo-footer.svg` (new): the same logo in rose `#E23D8F` and plum `#5B2150`.
  - `components/logo.tsx`: new `tone` prop (`brand` or `footer`); the shop footer uses `tone="footer"`.
  - Design system §2: the footer colourway is the one approved exception to "original colours".
- Why: Nicholas said the logo looked blurry and asked for a super clean one, with the footer logo in different colours but the same design.
- Tested:
  - Overlaid the new wordmark on the original: letters line up.
  - Rendered the mark at 2× zoom: smooth edges, no jagged corners.
  - Local preview: header and footer load the new files (natural width 1313); both render sharply. `tsc --noEmit` passes.
- Follow-ups: the favicon files were not changed.

## 2026-10-30: Claude: No unrated products in the demo catalogue
- PR: (this PR, branch `claude/kids-ratings`)
- Changed:
  - Migration `20261031200000_kids_demo_ratings.sql`: `demo_ratings()` gives the 8 Kids Collection products demo ratings, the same kind as the rest of the demo catalogue. It runs once now and on every demo reset, and never overwrites real reviews.
  - `components/shop/product-card.tsx`: a product with no reviews shows "New arrival" instead of empty stars and "(0)".
- Why: Nicholas pointed out Ballerina (Kids) showing 0 stars and "(0)". Only the 8 kids products were unrated; the other 66 had demo ratings from `demo_seed()`.
- Tested:
  - On the live database, in a block that rolled back: 0 of 74 products unrated after the migration, and still 0 after a full demo reset. The live database was unchanged afterwards.
  - `tsc --noEmit` passes.
  - Local preview: before the migration, all 8 kids cards show "New arrival" instead of empty stars.
- Follow-ups: none.

## 2026-10-30: Claude: One pricing engine, live POS, real-time sync and offline till
- PR: (this PR, branch `claude/pricing-engine-live-pos`)
- Changed:
  - **Migration `20261031180000_pricing_engine_live_pos.sql`:**
    - pricing engine (`price_breaks`, `price_line`, `price_cart`, `quote_cart`, `pos_quote`, `pos_price_sheet`) and `customer_prices`;
    - `place_order` and `pos_complete_sale` priced by the engine;
    - the `wholesale` channel, `price_rule`, `client_ref` idempotency, and the reserved ≤ quantity check;
    - realtime broadcast triggers and the staff-only `admin` topic policy;
    - wholesale threshold 10.
  - **POS (`app/admin/pos/`) rebuilt to the mockup:**
    - status bar (Online/Offline, live, sync queue) and clock;
    - search and scan, New Sale, Recent Sales, category chips with More;
    - product cards with photo, price, 10+ price and stock;
    - customer picker with pricing banner, cart with rule badges, discount %, totals, payment tiles, Complete Sale, Print and Send receipt (WhatsApp or email);
    - quick actions F2–F7 (scan, manual product by SKU, discount, add customer, park, suspended) and recent products;
    - offline queue with sync and a conflicts panel (`offline-queue.ts`).
    The manual retail/wholesale toggle is gone.
  - **Website:**
    - `lib/cart.tsx` prices lines through `quote_cart` (instant from price breaks, then confirmed) and re-quotes on live stock events;
    - the cart and checkout show the engine prices and rule labels;
    - the product page shows "Buy 10+ and pay KES X each" and switches the price at 10+.
  - **Shared:**
    - `lib/pricing.ts`, `lib/live.ts` and `components/live-refresh.tsx` (mounted in the shop layout and the admin shell);
    - `CHANNEL_META` (Online / POS / Wholesale) for every badge, the orders filter, and 3-way "Sales by channel" on the dashboard and Reports (`SplitBar` now takes parts);
    - the order timeline detects till sales by their first event.
  - **Customer page:** a "Special prices" card for negotiated prices. Wholesale copy updated in Settings and on the Wholesale page.
- Why: Nicholas asked for the POS to be part of one live system with the website and wholesale (one database, one inventory, one pricing engine), automatic wholesale pricing at 10+ units, real-time updates without reloads, and a safe offline till.
- Tested:
  - **On the live database, inside a block that rolled back.** Afterwards, no tables or functions remained and stock was unchanged.
    - **Quotes:** a guest pays 650 for 9 and 500 each for 10 (rule `quantity`). A salon gets its tier price at 1 unit (`customer_tier`). A negotiated 480 holds at 1 and 12 units.
    - **Permissions:** a customer can't call `pos_quote`.
    - **Website order:** 10 Darling braids at 350 (wholesale), channel `online`, 10 reserved.
    - **POS:** a cash sale of 10 NIVEA at 500 with change 1,000. Retrying the same `client_ref` returned `duplicate`: one order, stock 34 → 24 once.
    - **Refusals:** overselling ("Only 24 in stock"), offline M-Pesa refused, an offline cash sale stamps its offline time, the reserved > quantity constraint holds.
  - `tsc --noEmit` passes.
  - **Local preview:**
    - the POS renders to the mockup (80 products, chips, cart, payment tiles);
    - the live status reaches "Live with website" (after fixing duplicate topic joins);
    - simulated offline: only cash, the sale queued with an offline receipt;
    - back online: the sync ran and, before the migration, showed "1 need attention" as designed;
    - all shop and admin pages return 200.
  - **Not tested before merge:**
    - wholesale-account sales, because Postgres can't use a new enum value in the transaction that adds it;
    - the engine prices in the UI;
    - a live cross-tab update.
    All need the migration applied.
- Follow-ups: after merge, test a wholesale-account sale in a rolled-back block, and the 9 → 10 price switch and a cross-tab stock update in the UI.

## 2026-10-30: Claude: Edit products, upload photos, customer sign-in
- PR: (this PR, branch `claude/product-edit-photos-login`)
- Changed:
  - **Edit Product** (`/admin/products/[id]/edit`), with a form shared with Add Product (`app/admin/products/product-form.tsx`, which replaces `new/product-form.tsx`):
    - details, visibility in the shop, featured;
    - photos;
    - options: prices, SKU and reorder level; hide or show; add new options with opening stock. Current stock is shown, linking to Inventory;
    - benefits, how to use and ingredients.
  - The product list links to Edit and shows hidden products. `listProducts({ includeHidden })` and `Product.is_active` are new.
  - **Photo upload:** `components/admin/photo-manager.tsx` uploads several photos from the device, resized to 1600px JPEG in the browser. It also accepts pasted links, reordering (first = main) and removal. Uploads go through `lib/supabase/client.ts`, a new browser client using the existing `@supabase/ssr`. `updateProduct` deletes removed bucket files after a successful save.
  - **Customer sign-in:**
    - "Online access" card on each customer page (`online-access.tsx`): staff set the email and a temporary password;
    - "Change password" card on My Account (`change-password.tsx`, `changePassword` action): checks the current password first.
  - The customer page no longer shows an empty Email link or button for customers without an email.
  - Migration `20261031150000_product_edit_photos_customer_login.sql`.
- Why: Nicholas asked to close the three gaps left by the create forms (no editing, link-only photos, staff-added customers can't sign in) now rather than leave them pending.
- Tested:
  - **On the live database, in blocks that rolled back** (afterwards, no bucket, functions, policies or test customer were left, and Temple Curl was unchanged):
    - editing Temple Curl: renamed, slug unchanged, two photos, price change, a new colour option with 4 in stock and an opening-stock movement;
    - rejected: leaving out an option, hiding all options, a non-http photo link, a duplicate SKU;
    - a staff-set login: email confirmed, the password hash checks out, an email identity is created;
    - refused: a staff account as target, a duplicate email, a short password;
    - storage: the admin can upload, a customer can't;
    - a customer can't edit products or set logins;
    - creating a product with two photos, a single `image_url` (still accepted) and no photo; a bad link rejected.
  - **Bugs the tests caught and I fixed:** the "all options included" check also counted options being added; and saving a single-option product would have wiped its size or colour detail.
  - `tsc --noEmit` passes.
  - **Local preview:**
    - the edit page loads Temple Curl's real data, including 3 photos and 36 in stock;
    - Grace's Online access card shows her email;
    - Change password rejects mismatched passwords and a wrong current password without changing anything.
  - Not tested before merge: uploading to the bucket and saving edits in the UI, which need the migration.
- Follow-ups: an SMTP service for a self-service "forgot password".

## 2026-10-30: Claude: Admin dashboard to match the mockup, plus create forms for the quick actions
- PR: (this PR, branch `claude/admin-dashboard`)
- Changed:
  - New admin shell `components/admin/shell.tsx`, which replaces `sidebar.tsx`:
    - large nav with pink active pill, an Orders badge (new orders) and an Inventory badge (low or out of stock);
    - the sidebar collapses to icons on desktop and is a drawer on phones;
    - "Need help? Contact support" opens the shop WhatsApp;
    - top bar with search, View Store, an alerts bell and an initials avatar menu (View Store, Settings, Sign out).
    The bell lists real alerts: new orders, out-of-stock items and low items, each linking to its list.
  - `app/admin/layout.tsx` computes the badges and alerts and passes them to the shell.
  - Dashboard (`app/admin/page.tsx`):
    - a header with the "Glow · Slay · Sparkle" art (`public/brand/admin-dashboard-art.jpg`, cut from Nicholas's banner);
    - four KPI cards: today's sales with % change against yesterday, orders to process, customers, low stock;
    - a 14-day sales trend with a KES axis, gridlines and a callout on today;
    - recent orders with initials avatars, items count and an open link;
    - best sellers with product photos, low-stock cards with photos, the online/in-store and retail/wholesale splits, and four quick actions.
    - The AI suggestion cards were removed from the dashboard, as in the mockup. They're still on AI Insights.
  - `components/admin/charts.tsx`: new `KpiCard`. `BarChart` now has an axis, gridlines, a callout and spaced-out date labels, which Reports also uses.
  - New pages: `/admin/customers/new`, `/admin/products/new` and `/admin/promotions/new`, plus "New" buttons on their list pages, and `/admin/search`.
  - New server actions: `createCustomer`, `createProduct` and `createPromotion`. Promotions insert under the existing staff RLS policy, with server-side validation.
  - Migration `20261031120000_admin_create_customer_product.sql`.
- Why: Nicholas asked for 1:1 parity with the approved admin dashboard mockup, and chose to build real create forms behind the New Customer, Add Product and Create Promotion quick actions, instead of linking to lists.
- Tested:
  - The migration, on the live database inside a block that rolled back (afterwards, no functions, products, customers or brands were left):
    - walk-in customer created;
    - duplicate phone in +254 form rejected;
    - bad phone rejected;
    - wholesale customer gets a wholesale account;
    - product with two lengths gets correct prices, stock, reorder levels and one opening-stock movement;
    - wholesale above retail rejected;
    - several options without an option type rejected;
    - colliding automatic SKUs get a suffix (a bug the test found and I fixed);
    - a typed duplicate SKU rejected;
    - a customer account refused for both functions.
  - Local preview, as the demo admin:
    - dashboard at 1536px (no horizontal scroll, table fits), 1024px, 768px and 375px;
    - the bell shows 3 real alerts;
    - the sidebar collapses (256 → 80px);
    - the phone drawer opens;
    - search for "grace" finds orders and the customer;
    - promotion validation works without saving;
    - all 17 admin pages return 200 inside the new shell.
  - `tsc --noEmit` passes.
  - Not tested: submitting the customer and product forms end to end in the UI. They need the migration applied, so check after merge.
- Follow-ups:
  - A product edit form and photo upload.
  - Password set-up for customers added by staff.

## 2026-10-30: Claude: Correction: migrations applied, entry dates, confirmed details
- PR: (this PR, branch `claude/docs-corrections`)
- Changed: `docs/WORKLOG.md` (this entry) and `docs/PROJECT_STATE.md`.
  - Hours are marked as confirmed.
  - The Database heading now says all migrations are applied.
  - The stale "no Facebook URL" known issue now covers only the missing email.
- Why: a cloud session on Nicholas's phone read the docs and couldn't tell these things. Past entries aren't edited (see the top of this file), so this entry corrects them:
  - **Migrations were applied.** Claude ran `supabase db push --linked` right after each merge, with a dry run first, and checked the result on the live database:
    - `20261030210000_kids_collection` (PR #16)
    - `20261030230000_glam_hero_focus` (PR #17)
    - `20261031090000_product_details_and_reviews` (PR #18)
  - **The product page was checked after merge.** On the live site, NIVEA Soft Moisturising Cream shows all four tabs with its seeded details. The review form appeared for the demo customer Grace Achieng, who has a completed order with Bright Glow Serum. No review was posted.
  - **Wrong dates.** The two entries above dated 2026-10-31 were written on 2026-10-30 (Nairobi time). Migration `20261031090000` has a 2026-10-31 timestamp too. It's correct as a sort order, but it isn't the day it was written. Don't rename an applied migration.
  - **Opening hours:** Nicholas confirmed "Open daily 7am–8pm". This is already the live `store_settings.hours`.
- Tested: `store_settings` read from the live database (hours and Facebook set, email empty). Docs only; no code or schema changes.
- Follow-ups: none.

## 2026-10-31: Claude: Balanced "You May Also Like" beside the product tabs
- PR: (this PR, branch `claude/related-compact`)
- Changed:
  - New `ProductMiniCard` in `components/shop/product-card.tsx`: photo, wishlist heart, brand, name, price and a round cart icon.
  - `QuickAdd` gets a `compact` icon mode (`card-actions.tsx`).
  - The product page shows related products as one row of four mini cards.
    - On screens 1280px and wider, they sit beside the tabs, and the tabs card stretches to the same height.
    - Below that, they go under the tabs, full width.
  - Removed the now-unused `ProductGrid columns={2}` option.
- Why: Nicholas pointed out the large white gap under the short tabs card, beside a tall 2×2 grid of full-size cards.
- Tested: local preview at 1400px, 1100px and 375px.
  - At 1400px: tabs and cards are both 300px tall and top-aligned, and each price fits on one line.
  - At 1100px: tabs span the full width, with four cards (254px each) below.
  - At 375px: two cards across, no horizontal overflow.
  - `tsc --noEmit` passes.
- Follow-ups: none.

## 2026-10-31: Claude: Premium product page, product details and customer reviews
- PR: (this PR, branch `claude/product-page`)
- Changed:
  - `app/(shop)/product/[slug]/page.tsx` is rebuilt to match Nicholas's approved mockup:
    - breadcrumb and a Share button;
    - a gallery with the brand/category line, a large name, rating and "100% Original Product";
    - a large pink price with the mint stock badge, quantity, and Add to Cart (primary), with Buy Now and Wishlist (secondary);
    - a details card (size, SKU and so on, plus the brand), three benefit cards, and a combined Delivery / Free Pickup card;
    - tabs (Description, How to Use, Ingredients, Reviews) beside a 2×2 You May Also Like grid. Related products come from the same category, topped up from the parent department.
  - New components:
    - `product-gallery.tsx`: all `image_urls`, thumbnails, previous/next, swipe, dots and a full-screen view;
    - `product-tabs.tsx`: accessible tabs with arrow-key navigation;
    - `review-form.tsx`;
    - `share-button.tsx`: the phone share sheet, or copies the link.
  - `add-to-cart.tsx` is restyled. `ProductGrid` gets `columns={2}`.
  - `lib/catalog.ts`: `Product` gets `images`, `benefits`, `how_to_use` and `ingredients`. New `getReviews()` and `reviewEligibility()`.
  - New `submitReview` server action.
  - Migration `20261031090000_product_details_and_reviews.sql` (see PROJECT_STATE, Database item 14).
- Why: Nicholas asked for a premium product page with no fake, disconnected UI. Every tab and card reads real database fields and is hidden when empty. Reviews are a working feature, limited to verified buyers.
- Tested:
  - On the live database, inside a block that rolled back:
    - all 74 products got details, 15 of them ingredients;
    - a customer with a delivered order posted a review (shown as "Faith W.", count 234 → 235);
    - a second review, and a review of an unbought product, were both rejected with clear messages;
    - afterwards, no columns, table or functions were left behind.
  - `tsc --noEmit` passes.
  - Local preview at 1440px and 375px, using a temporary uncommitted stub for the new columns (the migration isn't applied before merge):
    - the gallery's previous/next and thumbnails work, and arrows and thumbnails are hidden for single-photo products;
    - the tabs switch;
    - 4 related products show;
    - nothing overflows on a phone.
  - Not tested: posting a review through the UI, and the page with the real seeded details. Both need the migration applied; check them after merge.
- Follow-ups:
  - An admin product editor for the new fields.
  - Marvel Junior still has no photo: none found online, and an AI image would misrepresent the pack.

## 2026-10-30: Claude: "Glow · Slay · Sparkle" homepage banner
- PR: (this PR, branch `claude/glam-hero`)
- Changed:
  - `public/brand/hero-banner.jpg` and `hero-banner-1024.jpg` now hold the new artwork. It's the right side of Nicholas's banner design: the woman, the products and the "Glow · Slay · Sparkle" script. The baked-in heading, buttons, trust row, slider arrows and dots were removed, and the left side is the design's plain pink.
  - The original design is saved as `td2/Sparkle Glam Banner (full design).webp`.
  - `image_focus` is now `100% center`: in `lib/hero.ts` (the fallback), and on the live row via migration `20261030230000_glam_hero_focus.sql`.
- Why: Nicholas chose this banner. It's used as layer 1 only, so the heading and buttons stay live UI (clickable, readable on phones, editable in admin), as the two-layer hero requires.
- Tested: in the local preview at 1440px and on a 375px phone width.
  - Desktop shows the full slogan and products.
  - Phone shows the face, slogan and products above the copy.
- Follow-ups:
  - The design's serif heading font and "Trusted by 10,000+ happy customers" row with avatars were not copied. The site keeps the design-system font (Plus Jakarta Sans) and the factual "Loved by 85K followers on Facebook" line. Nicholas to decide.
  - Apply the migration after merge.

## 2026-10-30: Claude: Kids Collection with real Facebook photos
- PR: (this PR, branch `claude/kids-collection`)
- Changed:
  - Migration `20261030210000_kids_collection.sql`:
    - adds `demo_kids_collection()`: Hair → Kids Braids category (`kids-braids`), the Angels brand, and 8 products (Songa Braid, Ballerina, Sasha, Shanilia, Temple Curl, Barbie, Marvel Junior, Tamasha);
    - each product has one variant, retail and wholesale prices (equal, from Nicholas's list), 36 in stock (reorder level 12) and photos;
    - `reset_demo()` now calls it, so the collection survives a demo reset.
  - New `public/products/kids/`: 13 photos from Sparkle's own Facebook posts. Sasha and Barbie are cropped from the Angels poster Sparkle posted.
  - Homepage category row gets a "Kids Braids" tile (`app/(shop)/page.tsx`, now 8 tiles), and `lib/images.ts` adds its category image.
- Why: Nicholas gave the kids prices (retail = wholesale) and approved using Sparkle's Facebook photos.
- Tested:
  - On the live database, inside a block that rolled back: the migration, a second run (still 8 products and 8 variants), then `demo_seed()`, `demo_images()` and `demo_kids_collection()` again. All 8 products came back with the right prices for both tiers, stock and photo counts, under parent `hair`. Afterwards, no category, products, brand or function were left behind.
  - `tsc --noEmit` passes.
  - In the local preview, the homepage Kids Braids tile shows the poster and links to `/shop?category=kids-braids`.
  - Not tested: the product pages, which need the migration applied first.
- Follow-ups:
  - Apply the migration after merge (`supabase db push --linked`).
  - Marvel Junior needs a photo.
  - Product pages could show the extra photos as a gallery.

## 2026-10-30: Claude: Two-layer homepage hero, editable in admin
- PR: (this PR, branch `claude/hero-banner`)
- Changed:
  - New `components/shop/hero.tsx`:
    - Layer 1 is the banner image, used as a background.
    - Layer 2 is the logo, eyebrow, heading with pink accent, paragraph, two buttons, a trust line with stars, and the location note, rendered as UI.
  - New `lib/hero.ts` (`getHeroBanner()`, with a fallback).
  - Migration `20261030190000_hero_banners.sql`.
  - Admin → Settings → Homepage banner form (`hero-form.tsx`, `saveHeroBanner`).
  - The banner artwork from `td2/banner to be used.png` is saved as optimised JPEGs (199 KB and 70 KB, from a 2 MB PNG).
  - The unused Unsplash hero constant was removed.
- Why: Nicholas asked for the hero to be a reusable two-layer component: background artwork with no baked-in text, and real UI content on top, so the banner can be swapped without a redesign.
- Tested:
  - Migration and RLS in a rolled-back block: anon can read but not update; staff can't update; admin can update. The table didn't remain afterwards.
  - `tsc` passes.
  - Local browser at 1440px (text over the artwork, model on the right) and 375px (artwork on top, text below, no overflow, the 1024px image is used).
- Follow-ups:
  - Apply the migration after merge.
  - The trust line uses real Facebook figures, not the mockup's "10,000+ happy customers", which is unverified.

## 2026-10-30: Claude: Switch to Nicholas's SVG logo and favicon
- PR: (this PR, branch `claude/svg-logo`)
- Changed:
  - The logo is now `public/brand/sparkle-logo.svg`, an unchanged copy of `td2/Sparkle_Beauty_Logo.svg`. The trimmed PNG was removed.
  - The favicon is now `app/icon.svg` plus `app/favicon.ico`, unchanged copies of Nicholas's files. `app/icon.png` was removed; `app/apple-icon.png` stays for iPhones.
- Why: Nicholas asked to use his SVG and ICO files.
- Tested:
  - `tsc` passes.
  - Local browser: the header logo renders.
  - `/favicon.ico`, `/icon.svg` and `/brand/sparkle-logo.svg` return 200 and are linked in the page head.
- Follow-ups: none.

## 2026-10-30: Claude: Official logo and favicon
- PR: (this PR, branch `claude/brand-logo`)
- Changed:
  - Nicholas's logo and favicon files are added to `td2/` as source files, along with `admin design.png`.
  - `public/brand/sparkle-logo.png` is the original PNG, trimmed to its coloured edges (dropping a faint grey line and the white margin) and resized from 518 KB to 162 KB.
  - `app/icon.png` and `app/apple-icon.png` were made from the favicon PNG.
  - `components/logo.tsx` now shows the image instead of the text wordmark. Sizes: header 56–76px tall, footer and login 96px, admin sidebar and mobile menu 48px.
  - `--color-logo-blue` was changed to the logo's actual blue.
- Why: Nicholas supplied the official logo; the site had a placeholder wordmark.
- Tested:
  - `tsc` passes.
  - Local browser: the logo loads in the header (legible at 76px) and footer.
  - `/icon.png` and `/apple-icon.png` return 200 and are linked in the page head.
- Follow-ups: none.

## 2026-10-30: Claude: Facebook details, free CBD delivery and social links
- PR: (this PR, branch `claude/social-links`)
- Changed:
  - **Live data, no code (via Admin → Settings, signed in as Sparkle Admin):**
    - added phone "Maureen 0702 388 724"
    - set free-delivery area "CBD"
  - **Code:**
    - migration `20261030170000_social_links.sql` (`facebook_url` and `instagram_url`)
    - Facebook and Instagram fields in Settings
    - links in the footer and on the contact page
- Why: details from the shop's Facebook page:
  - "All deliveries to Nairobi CBD are free"
  - the business numbers include Maureen 0702 388 724
  - the Instagram handle
- Tested:
  - The settings save was confirmed in the database: `delivery_fee` gives 0 for a "Nairobi CBD" address and 300 for Kilimani.
  - The migration ran in a rolled-back block and returned both URLs.
  - `tsc` passes.
- Follow-ups:
  - Kids Collection: needs the Barbie, Marvel Junior and Tamasha prices, plus retail prices.
  - Decide whether to use photos from the shop's Facebook page.
  - Confirm the opening hours (Facebook says "Always open").

## 2026-10-30: Claude: WhatsApp, admin-editable shop settings and work users
- PR: (this PR, branch `claude/admin-settings`)
- Changed:
  - Migration `20261030150000_store_settings_and_staff.sql`:
    - `store_settings` table, seeded with the current details plus WhatsApp +254 727 939 626
    - `delivery_fee()`, now used by `place_order()`
    - `admin_list_users`, `admin_save_staff_user` and `admin_set_user_active`
  - `lib/store.ts` now reads the database through `getStoreSettings()`, with a fallback. `StoreProvider` passes the settings to client pages.
  - `deliveryFee()` takes the settings. The duplicate `whatsappLink` was removed in favour of `whatsappHref`.
  - WhatsApp now appears in the footer, the contact page (card and button), the home benefits strip, and a floating chat button on every shop page.
  - Admin → Settings has editable forms for shop details, phone numbers (add/remove), WhatsApp, email, map and delivery pricing, including free-delivery areas.
  - A Work users section lets admins add users, edit role, phone or password, and deactivate or reactivate them.
- Why: Nicholas gave the WhatsApp number and asked for such settings, work users and mobile numbers to be manageable in the admin.
- Tested:
  - Migration and functions in a rolled-back block on the live database. The checks covered:
    - delivery fees: pickup 0, Nairobi 300, Mombasa 500, over KES 10,000 free, CBD area free
    - an admin creates, lists and deactivates a staff user and can edit settings
    - an admin can't deactivate themselves
    - staff can't create users or edit settings
    - signed-out visitors can read settings but not change them
  - Confirmed nothing was left behind.
  - `tsc` passes. Contact page checked locally: WhatsApp links go to wa.me/254727939626.
- Follow-ups:
  - Apply the migration after merge.
  - Test the admin forms on the live site after it's applied.

## 2026-10-30: Claude: Premium homepage and product photography
- PR: (this PR, branch `claude/premium-homepage`)
- Changed:
  - Homepage rebuilt:
    - full-bleed hero ("Look good, feel good, be you.", Shop Now / Browse Wigs, model photo)
    - 7 photo category tiles
    - benefits strip: Free Delivery, Secure Payments, Customer Support, Authentic Products, Loyalty Points
    - Featured Products straight after
    - two promotion banners read from `promotions`
    - Special Offers and New Arrivals
  - Product card redesigned:
    - photo, discount or Best Seller badge, wishlist heart, brand, name, star rating, KES price with old price, subtle stock badge
    - pink Add to Cart (single-option products) or Select Options
  - New `lib/images.ts` and `components/shop/card-actions.tsx`. `ProductImage` renders photos with a category fallback.
  - Product images flow through the product page, cart, checkout and account wishlist (`CartItem.image`).
  - New `getWishlistIds()`.
  - Migration `20261030120000_product_images.sql`.
- Why: Nicholas asked for parity with the approved premium homepage concept, with real-looking product images instead of placeholders.
- Tested:
  - All 68 image URLs return 200.
  - `demo_images()` set images on 66 of 66 products in a rolled-back block.
  - `tsc` and `next build` pass.
  - Local browser at 1440px and 375px: no horizontal overflow, 0 broken images; card Add to Cart adds to the cart.
- Follow-ups:
  - Apply the migration after merge.
  - Add the official logo file.
  - Replace demo photos with Sparkle's own.
  - Confirm the WhatsApp number (the benefits strip uses phone support for now).

## 2026-10-30: Claude: Shop map on the contact page
- PR: (this PR, branch `claude/store-map`)
- Changed:
  - `lib/store.ts` gains `mapEmbedUrl` (the Google Maps embed from Nicholas) and `directionsUrl`.
  - The contact page shows the map and a Get Directions button.
- Why: customers need to find the shop in Pipeline.
- Tested: `tsc` passes. On the local contact page the map loads and pins only Sparkle Beauty & Cosmetics. The first embed was a search showing similarly named shops; it was replaced with the shop's own listing before merge.
- Follow-ups: none

## 2026-10-30: Claude: Real shop details
- PR: (this PR, branch `claude/real-store-details`)
- Changed:
  - New `lib/store.ts` holding the shop address, landmark, hours and phones from Nicholas.
  - Replaced the mockup details (Moi Avenue, 0702 388 724, hello@…) in the footer, home, contact, product, checkout pickup, order tracking, POS receipt, admin inventory, order and settings pages, and the site description.
  - Removed the unconfirmed WhatsApp and email.
  - Migration `20261030090000_store_address.sql` redefines `demo_seed()` with the real address.
- Why: the demo showed made-up contact details copied from the mockups.
- Tested:
  - Migration run with `demo_seed()` in a rolled-back block on the live database.
  - `tsc` passes.
  - Checked the contact page, footer (phone links dial 0799912191 etc.) and product pickup text in the local browser.
- Follow-ups:
  - Apply the migration after merge.
  - Confirm the WhatsApp number, email and Facebook URL.
  - Decide whether delivery fees should follow the real "free to Nairobi CBD" rule.

## 2026-10-30: Claude: Fix Vercel deployment config
- PR: (this PR, branch `claude/vercel-config`)
- Changed:
  - Added `vercel.json` with `"framework": "nextjs"`.
  - Added `"engines": { "node": "24.x" }` to `package.json`.
- Why: the Vercel project `lazima-iwork/sparklebeauty` was created with Framework Preset "Other". The Next.js build succeeded, but Vercel then failed with `STATIC_BUILD_NO_OUT_DIR` because it looked for a `public` output folder. Vercel also defaulted to Node 26, while the app is built and tested on 24.
- Tested: read the failed deployment log with `vercel inspect --logs`. The Vercel build itself is untested until this merges.
- Follow-ups: Nicholas to add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `DEMO_PASSWORD` in Vercel. None are set yet.

## 2026-10-30: Claude: Connected O2C demo (storefront, checkout, admin, POS, CRM, insights)
- PR: (this PR, branch `claude/o2c-demo`)
- Changed:
  - Next.js 15 app at the repo root: `app/`, `components/`, `lib/`, `middleware.ts`.
  - Migrations `20261029210000` (order statuses), `20261029210100` (O2C schema and business functions) and `20261029210200` (demo seed and reset).
  - `.env.example` now lists `DEMO_PASSWORD` instead of the service-role key.
- Why: CEO demo of one connected Order-to-Cash system: ecommerce, cart, checkout, simulated payment, admin order processing, inventory, CRM, POS (retail and wholesale), loyalty, reports and AI insights, all on one database.
- Tested: in the browser against the live database.
  - Customer: home → wig with 18" selected → serum → cart with SPARKLE10 → checkout, signed out then demo sign-in → details pre-filled → delivery → Back/Next keeps the delivery note → M-Pesa prompt → simulated payment → confirmation and tracking page.
  - Admin: the same order through all 8 lifecycle steps. Bright Glow Serum went 6 → reserved → 5 on hand at dispatch, and Grace earned +225 points, shown in the CRM.
  - POS: wholesale cash sale to Mama Pendo Salon, with SKU entry, the 6-item minimum, change and receipt.
  - Every admin page renders. Demo reset works from Settings.
  - Anonymous API calls to the protected functions and tables are refused.
  - `tsc` and `next build` pass.
- Follow-ups:
  - The migrations were applied to the live database **before** merge, with Nicholas's approval (the database had no real data).
  - Set the Vercel environment variables.
  - Add the official logo and product photos.
  - Loyalty redemption isn't built.
  - Reset the demo just before presenting.

## 2026-10-29: Claude: RLS hardening and storefront stock lookup
- PR: https://github.com/nicsdeep/sparklebeauty/pull/5
- Changed:
  - Migration `20261029200000_rls_hardening_and_stock.sql`.
  - New `get_variant_stock(uuid[])`.
  - Revoked function privileges from `anon` (and from everyone for the trigger functions).
  - Rebuilt all 32 RLS policies.
- Why: fix the three known issues from the baseline review:
  - customers couldn't see stock
  - `SECURITY DEFINER` functions were callable by anyone
  - RLS performance warnings
- Tested: 31 access cases (signed out, customer, other customer, staff, admin) on the live database in a rolled-back block. All 31 passed, and nothing was left behind.
- Follow-ups:
  - Apply with `supabase db push --linked` after merge.
  - Decide whether wholesale prices should be public.

## 2026-10-29: Claude: Agent doctrine, project state and work log
- PR: (this PR)
- Changed:
  - Rewrote `AGENTS.md` as the agent doctrine.
  - Added `docs/PROJECT_STATE.md` and `docs/WORKLOG.md`.
- Why: give every agent (Claude, Codex, Lovable and others) one shared set of rules and one record of the project's current state and history.
- Tested: n/a (docs only)
- Follow-ups:
  - Nicholas to paste the Lovable instruction from `AGENTS.md` §9 into Lovable Knowledge.
  - Nicholas to confirm the Ownership table.

## 2026-10-29: Claude: Stop users granting themselves a role or loyalty points
- PR: https://github.com/nicsdeep/sparklebeauty/pull/2
- Changed:
  - Migration `20261029120000_protect_profile_role.sql`.
  - New `is_role_admin()` and trigger `guard_profile_privileges` on `profiles`.
- Why: the "customer update own profile" policy let customers change their own `role` (to admin) and `loyalty_points`, and staff could promote themselves.
- Tested: 7 permission cases on the live database in a rolled-back block. All behaved as expected. Applied with `supabase db push --linked` after merge.
- Follow-ups: none

## 2026-10-29: Claude: Baseline migration for the existing schema
- PR: https://github.com/nicsdeep/sparklebeauty/pull/1
- Changed: migration `20261029000000_baseline_schema.sql`, which records the 19 tables, 7 enums, 32 policies, 3 functions and the sign-up trigger.
- Why: the database had been built without migrations, so the repo didn't match it.
- Tested: generated from the live catalog. Marked as applied with `supabase migration repair`, not re-run.
- Follow-ups: three issues logged under "Known issues" in `docs/PROJECT_STATE.md`.

## 2026-10-29: Claude: Project setup
- PR: none (initial setup commits on `main`)
- Changed:
  - Repo moved to `nicsdeep/sparklebeauty`, with the design system and mockups.
  - `.gitignore`, `.env.example`, `.mcp.json`, and the `supabase/` CLI config, linked to `sparkle-beauty`.
- Why: shared starting point for all agents.
- Tested: pushed to GitHub. Supabase CLI login and link verified.
- Follow-ups: none
