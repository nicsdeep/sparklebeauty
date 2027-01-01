# Sparkle completeness tracker: order to cash

This is the one list of what is done and what remains before Sparkle is 100% complete from order to cash. The page `/devCH` (staff sign-in) reads this file and shows it with live health checks, so the file and the page can never disagree.

## How to use it

- Close one gap at a time. The PR that closes a gap changes that row's Status here in the same PR (and adds its WORKLOG entry as always). Nothing else needs updating: `/devCH` follows this file.
- Status is one of: `Done`, `Partial` (works, but something named in Next step is missing), `Open` (not built), `Waiting` (cannot move until the person in "Waiting on" decides or supplies something).
- Size is how big the item is, 1 (small) to 5 (a whole area such as the POS). Score: each item counts its Size when Done, half when Partial, nothing when Open or Waiting; the score is the points earned out of all points. "Blocks go-live" marks what must be closed before real customers pay real money.
- Side: FE is what people see, BE is the database and server, Both is both.
- Keep the tables in this exact shape (the page reads them): `| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |`.
- To push an item to the end of the order whatever its size, add its ID to the "Do last:" line below (comma-separated).
- A new gap gets the next free ID in its section. Never reuse an ID.
- First assessment: 2026-12-26, by Claude, from the code on `main`, the live database and `docs/PROJECT_STATE.md`. Rows marked Done were built and tested in earlier PRs (see `docs/WORKLOG.md`); they were not all re-tested for this list.

Do last: I5

## A. Catalogue and discovery

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | Catalogue, categories, options, search, filters, product page, one product card | Both | 5 | Done | No | | |
| A2 | Sold-out products hidden from customers, shown to staff | Both | 2 | Done | No | | |
| A3 | Real stock quantities (every option has 10 demo units) | BE | 3 | Waiting | Yes | Sparkle | Stock count at go-live, then load it |
| A4 | Real prices and real previous prices (previous prices are generated placeholders) | BE | 3 | Waiting | Yes | Nicholas | Load the real price list when the domain is bought; clear or replace previous prices |
| A5 | Each product's own photos (1,623 of 1,689 show a stock photo of their kind) | BE | 2 | Partial | No | Sparkle | Staff add real photos in Admin, Products |
| A6 | Label-checked descriptions, ingredients and warnings (today's text is general, by kind of product) | BE | 2 | Partial | No | Sparkle | Staff replace with the pack's text, wellness and medicated products first |
| A7 | Compliance decisions: prescription-type creams, skin-lightening products, designer-named refills, supplements | BE | 2 | Waiting | Yes | Sparkle | Decide per product: sell, hide or reword |
| A8 | Whether shelf prices include VAT | BE | 1 | Waiting | Yes | Sparkle | Decide, then set prices once |
| A9 | Search engines: sitemap, robots file, product data for Google | FE | 1 | Open | No | | Add `sitemap.xml`, `robots.txt` and product structured data when the domain is live |
| A10 | Customer reviews and ratings (demo products still carry seeded ratings) | Both | 1 | Partial | No | | Clear seeded ratings at go-live |
| A11 | AI help for staff (OpenAI, through one door with a monthly spending limit): product descriptions written from what staff typed, the report in plain words, and studio pictures of a product's own photo. Descriptions and summaries answered correctly in tests; no studio picture made yet | Both | 2 | Partial | No | Nicholas | Add OPENAI_API_KEY in Vercel and redeploy; add credit for pictures at OpenAI; then make one studio picture and check its label against the pack |
| A12 | Ask Sparkle, the customer chat assistant on the shop: finds in-stock products, answers delivery, paying and opening hours from Settings, refuses health questions, always offers WhatsApp (built 2026-12-30; shows once the key is in Vercel) | Both | 3 | Partial | No | Nicholas | Add OPENAI_API_KEY in Vercel and redeploy, add credit at OpenAI (the free tier allows only 10 requests a minute), then try it on the live shop |

## B. Cart and checkout

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | Cart, checkout steps, delivery fee rules, counties, order confirmation | Both | 5 | Done | No | | |
| B2 | Promotions and promo codes | Both | 2 | Done | No | | |
| B3 | Wholesale and negotiated prices at checkout | Both | 2 | Done | No | | |
| B4 | Policy pages: delivery times, return window, refund timing, liability, data retention | FE | 2 | Waiting | Yes | Sparkle | Confirm each clause marked "to be confirmed", remove the tag |
| B5 | Town picker at checkout (county is a list, town is typed) | FE | 1 | Partial | No | | Offer known towns per county |

## C. Payment

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | M-Pesa online payment built: prompt, Safaricom callback checks, status query, exact-amount matching | BE | 5 | Done | No | | |
| C2 | M-Pesa live: the KES 1 real-money test passed on 2026-12-28 (SPK-1278); checkout is still in demo | BE | 3 | Partial | Yes | Nicholas | Switch checkout live in Admin, Payments, M-Pesa set-up |
| C3 | M-Pesa confirmation addresses (paybill or till number) registered with Safaricom | BE | 1 | Waiting | Yes | Nicholas | Register from Admin, Payments once the domain is settled |
| C4 | Unmatched payments: staff match or resolve them | Both | 2 | Done | No | | |
| C5 | Payments whose confirmation was lost are settled without anyone opening Admin | BE | 1 | Done | No | | |
| C6 | Real M-Pesa request at the POS: the cashier sends it to the customer's phone and the sale is recorded only after Safaricom confirms the money (built 2026-12-30; a real request has not been sent yet because real M-Pesa is still off) | Both | 2 | Partial | No | Nicholas | Switch real M-Pesa on and make one small POS sale by M-Pesa to see it work with real money |
| C7 | Card payments | Both | 2 | Waiting | No | Nicholas | Choose the provider after the domain |
| C8 | Refunds and part refunds recorded against the order, with a credit note | Both | 3 | Done | Yes | | |

## D. Order fulfilment and delivery

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | Order steps from new to completed, cancel with stock returned, delivery estimate | Both | 4 | Done | No | | |
| D2 | Admin orders list, preview drawer and order page | FE | 3 | Done | No | | |
| D3 | Customer order page and live tracking | Both | 3 | Done | No | | |
| D4 | Customer messages: order received, payment received, out for delivery (SMS, WhatsApp or email) | BE | 3 | Open | Yes | Nicholas | Choose the channel and provider, then send on each step |
| D5 | Rider or courier recorded on the order, with proof of delivery | Both | 2 | Done | No | | |
| D6 | Returns: customer asks, staff approve, stock and money follow | Both | 2 | Done | No | | |

## E. Documents and tax

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E1 | Tax invoices, credit notes and receipts: screen, print, PDF, DOCX, CSV | Both | 5 | Done | No | | |
| E2 | KRA eTIMS: invoices sent to KRA (issued invoices wait as "pending") | BE | 3 | Waiting | Yes | Nicholas, KRA | eTIMS registration details, then build the sender |
| E3 | Orders from before VAT have no tax invoice | BE | 1 | Partial | No | | Leave as history; exclude demo orders at go-live |

## F. Cash, reports and control

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F1 | Dashboard, Reports with CSV, PDF, DOCX and print, one source for every sales figure | Both | 4 | Done | No | | |
| F2 | Test and cancelled orders left out of every figure | BE | 2 | Done | No | | |
| F3 | Close Shift: cash counted against cash sales, per cashier | Both | 2 | Done | No | | |
| F4 | Audit trail of staff actions on orders, payments, stock, users and settings, shown in Admin | Both | 1 | Done | No | | |

## G. POS and inventory

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | POS: sell, suspend, resume, receipts, offline sales | Both | 5 | Done | No | | |
| G2 | Stock: adjustments, deliveries received, low-stock and out-of-stock alerts, suggestions | Both | 4 | Done | No | | |
| G3 | Suppliers and purchase orders | Both | 2 | Open | No | | Decide if Sparkle wants them in this system |
| G4 | More than one shop or store room | BE | 1 | Open | No | Sparkle | Only if a second location opens |
| G5 | Offline POS: opens and sells with no internet (cash, M-Pesa by code); sales sent when it returns (docs/offline-pos.md) | FE | 1 | Done | No | | |

## H. Customers and accounts

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| H1 | Customer accounts, order history, addresses, preferences | Both | 3 | Done | No | | |
| H2 | Staff users and roles, with only an admin able to change a role | Both | 3 | Done | No | | |
| H3 | Forgotten password: the sign-in page's Forgot password page sends a customer to the shop on WhatsApp and a team member to the Admin; a reset link by email is not built | Both | 1 | Partial | No | Nicholas | Add an email service, then the reset link |
| H4 | Shop email, TikTok and YouTube links | BE | 1 | Waiting | No | Sparkle | Enter them in Admin, Settings |
| H5 | Public one-click sign-in as Admin and cashier removed from the sign-in page | Both | 1 | Done | Yes | | |
| H6 | Four built-in roles (Admin, Manager, Associate Manager, Cashier) and roles the Admin adds herself, with permissions set per role and enforced in the database; each role sees only the pages and buttons it may use | Both | 5 | Partial | Yes | Sparkle | The owner reviews the default ticks in Team, Roles and Permissions |
| H7 | Sign-in screen in the approved look: show or hide password, Remember me, Forgot password, Back to Shop to the page the shopper left; no role choice and no account creation | Both | 2 | Done | No | | |
| H8 | POS in the approved look: search first, category tiles, Frequently Sold from the cashier's own sales, compact cards, sale actions shown once and only with permission, cashier's own menu with Close Shift and Sign Out | FE | 3 | Done | No | | |

## I. Platform, security and quality

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I1 | Row Level Security on every table; keys only on the server | BE | 4 | Done | No | | |
| I2 | Automatic checks on every change and on the live site after each deploy | Both | 3 | Done | No | | |
| I3 | One design system, approved fonts and logo, phone, tablet and computer layouts | FE | 4 | Done | No | | |
| I4 | Custom domain | BE | 2 | Waiting | Yes | Nicholas | Buy and connect it |
| I5 | Error alerts: someone is told when the live site fails | BE | 2 | Partial | Yes | Nicholas | Errors are recorded and shown at /devCH. For the email: create a Resend account, add RESEND_API_KEY and ALERT_EMAIL in Vercel, then cause one test error |
| I6 | Database backups confirmed and a restore tried once | BE | 2 | Open | Yes | Nicholas | Check the Supabase plan's backups; do one restore test |
| I7 | Next.js upgrade, then remove the `NavNudge` safeguard | Both | 1 | Open | No | Nicholas | Upgrade to Next.js 16 in its own PR, retest everything |
| I8 | Remaining navigation-doctrine gaps (hardcoded Back links, two large dialogs, paging on Customers and Inventory) | FE | 1 | Partial | No | | Close each as its page is next touched |
| I9 | Header search runs in the database before the catalogue grows further | BE | 1 | Open | No | | Move suggestions to database search |
| I10 | Uptime check: a phone alarm when the live shop stops answering (docs/uptime-check.md) | BE | 1 | Partial | No | Nicholas | Install the ntfy app, add the NTFY_TOPIC secret on GitHub, run the test alarm |

## J. Many people at once

| ID | Item | Side | Size | Status | Blocks go-live | Waiting on | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| J1 | Many cashiers, managers and customers at the same moment: no overselling, no sale, payment or suspended sale recorded twice, independent shifts (tested with 20, 100 and 500 at once) | Both | 4 | Done | No | | |
| J2 | Hosting sized for the number of screens: the Supabase and Vercel plans limit live connections and requests | BE | 2 | Open | No | Nicholas | Before more than a few dozen screens are used at once, check the plans' limits against the number of cashiers and upgrade if needed |
| J3 | Live-update speed measured on the live site under load (target under one second) | BE | 1 | Open | No | | Measure with real screens once the plans are sized; the database test cannot measure the network |
| J4 | A cash refund and its cashier's Close Shift never overlap: every refund falls in exactly one shift | BE | 1 | Done | No | | |
| J5 | One stock count everywhere, live: an order or sale changes what an open POS and an open shop page show, with no reload (checked on the live site after every deploy) | Both | 2 | Done | No | | |

