# Sparkle Multi-User Concurrency and Real-Time Synchronization Doctrine

Adopted 2026-12-28 on Nicholas's instruction. Permanent. It binds every agent and every change, in the storefront, Admin, POS, payments, integrations and mobile alike (`AGENTS.md` section 2 and section 10 rule 18).

Sparkle is one system used at the same moment by many cashiers (20, 100, 500 or more), by administrators, managers and associate managers, and by online customers. This document says how the system stays correct when they all act at once, and how every screen learns of a change without being reloaded.

**The one sentence to remember:** money and stock are made correct by the database, inside one transaction, whatever the screens do; the screens are then told, and re-read.

---

## 1. One database is the truth

1. There is one database (Supabase project `sparkle-beauty`). Every figure anyone sees was read from it. There is no second store of stock, sales, payments or shifts: not in a browser, not in a cache, not in another service.
2. A browser may hold only (a) what the person is doing right now (the cart, a draft form, search and filters) and (b) sales taken while offline (cash, or M-Pesa with the customer's code), waiting to be sent (section 7). Neither is ever treated as stock or sales truth.
3. A screen never patches its own copy of a record from a live message. It re-reads from the database (section 6).

## 2. Each person works independently

1. A cart belongs to one cashier's screen until it is paid or suspended. Nothing a cashier does to a cart is visible to, or blocks, another cashier.
2. A shift belongs to one cashier: it runs from their last Close Shift to their next. One cashier saving Close Shift, or forgetting to, changes nothing for anyone else: no shared "open/closed" switch exists, and none may be added.
3. One person, one account, one role (`AGENTS.md` section 10 rule 17). Sessions are never shared.
4. Locks are taken per record (this product's stock row, this order, this suspended sale, this cashier's shift), never on a whole table and never across unrelated people. A change that makes cashier A wait for cashier B when they are not touching the same record is a defect.

## 3. Every change to money or stock is one database function, in one transaction

1. Orders, order lines, payments, stock levels, stock movements, suspended sales, refunds, returns and shifts change only through the recorded database functions (`pos_complete_sale`, `pos_complete_suspended_sale`, `pos_suspend_sale`, `pos_release_suspension`, `place_order`, `cancel_order`, `refund_order`, `advance_order`, `adjust_stock`, `payment_stk_result`, `payment_c2b_record`, `payment_link`, `payment_settle`, `close_till`, and their successors). No screen, server action or API route writes those tables directly, and they have no write policies.
2. A function does all of its work or none of it. A sale that cannot take its stock, or whose payments do not add up, leaves nothing behind.
3. The function checks permission, stock, price and totals itself. It never trusts a total, a price, a stock figure or a "this is fine" flag sent by a screen.
4. The checks must hold when the same function runs many times at the same instant. Checking first and writing afterwards, without a lock or a constraint between the two, is forbidden.

## 4. The guards: locks, constraints and one reference per action

A new or changed function uses these, and the concurrency test (section 9) proves it.

| Risk | Guard | Where it is today |
| --- | --- | --- |
| Two people take the last unit | The stock row is locked (`select … for update`) before it is checked and changed | `pos_complete_sale`, `place_order`, `pos_suspend_sale`, `adjust_stock` |
| Stock below zero, or more held than exists | Check constraints on `inventory_levels`: `quantity >= 0`, `reserved >= 0`, `reserved <= quantity` | the table |
| The same sale or checkout recorded twice (double tap, retry, offline sync twice) | One reference per sale (`orders.client_ref`, unique). Required for a POS sale. The function takes a lock on the reference, then returns the sale already made | `pos_complete_sale`, `place_order`; `lib/client-ref.ts` |
| One suspended sale sold twice, or released and sold | The suspended sale's row is locked; it yields at most one order (`pos_suspensions_one_order`); a second attempt is refused with the sale number | `pos_complete_suspended_sale`, `close_pos_suspension` |
| One M-Pesa code used on two POS sales | A lock on the code, then the "already used" check | `pos_complete_sale` |
| Safaricom confirms the same payment twice, or two payments arrive for one order | The payment attempt and the order are locked; unique `checkout_request_id` and `mpesa_receipt`; a second payment is kept and flagged for staff, never dropped, never applied twice | `payment_stk_result`, `payment_c2b_record`, `payment_link` |
| Two receipts or invoices for one sale | Unique `order_number`, `receipt_token`, `invoice_number`; one invoice per order (`invoices_one_invoice_per_order`) | the tables |
| An order cancelled, refunded or moved on twice | The order row is locked, then its state is checked | `cancel_order`, `refund_order`, `advance_order_as`, `decide_return` |
| A sale or refund falling between two shifts | A sale or cash refund holds its cashier's shift lock (shared) until it commits; Close Shift takes it (exclusive), so it waits only for that cashier's own work in flight | `pos_complete_sale`, `refund_order`, `close_till` |
| Two sales waiting on each other for ever (deadlock) | Stock rows are always locked in the same order (by option id) | every function that touches several stock rows |

Rules for new work:

1. **Lock, then check, then write**, in that order, in the same transaction.
2. **Back every "only once" rule with a database constraint** where one can express it (a unique index, a check). A lock makes the message friendly; the constraint makes the rule unbreakable.
3. **Every action that creates money or stock records carries a reference made once per action** (`newClientRef()`), kept for as long as that action may be sent again, and replaced only when the action is finished. Never make a new reference for a retry.
4. **Lock several rows in one fixed order** (`order by` the id).
5. **Never hold a lock while waiting for the outside world** (Safaricom, email, a person). Functions are short.
6. **A lock belongs to one record or one person.** No table locks, no global locks, no lock shared by all cashiers.

## 5. Synchronization: everyone is told after the commit

1. Every change to stock, products, prices, orders, payments, suspended sales, customers, refunds, returns, M-Pesa transactions and shifts sends a live message from a database trigger (`broadcast_stock`, `broadcast_catalog`, `broadcast_admin`, `broadcast_order_customer`). The message is written in the same transaction as the change, so it is sent only if the change commits, and never before.
2. A new table whose rows people watch gets a broadcast trigger in the same migration.
3. Messages carry no private data: a table name, a product option and its available quantity, an order's status. What a person may see is decided when their screen re-reads, by Row Level Security and permissions (`AGENTS.md` section 10 rule 17). The private topics (`admin`, `order:<id>`) are limited by policies on `realtime.messages`.
4. Target: a change shows on other authorized screens in under a second on a normal connection.

## 6. Screens: live, without reloading, without losing the person's place

1. Screens subscribe through `useLiveTopic()` (`lib/live.ts`) and nowhere else. `LiveRefresh` (`components/live-refresh.tsx`) re-reads the page in place for the shop and Admin; the POS re-confirms its own cart.
2. A live update never reloads the browser page and never changes the address. The cart, typed text, search, filters, the open tab or drawer, the page number and the scroll position stay exactly as they were (`UX_NAVIGATION_DOCTRINE.md`).
3. No timers that ask the server "anything new?". A timer is allowed only for: a clock or countdown on the screen; sending work that is waiting (the offline queue); the fallback while the live connection is down (section 7); a health page with no event to listen to (`/devCH`). Each allowed file is listed in the source test; adding one means explaining it there.
4. Re-reads are calm: a burst of changes causes one re-read, a busy shop at most one every few seconds per screen, with a little randomness so hundreds of screens do not all ask at once. A tab in the background waits and catches up when it is looked at.
5. **Correctness never depends on any of this.** If every live message were lost, no sale, payment or stock figure in the database would be wrong; a screen would only be late, and the next action on it would still be checked by the database.

## 7. Disconnections, stale screens and the offline POS

1. **Stale screen:** a screen may show stock that has just been sold. The database decides at the moment of sale; the cashier or customer is told plainly ("Only 0 in stock of …") and nothing is taken.
2. **Reply lost:** if the connection drops after a sale was sent, the same sale is sent again with the same reference and the database answers with the sale it already made.
3. **Live connection lost:** the screen says so, falls back to checking at a slow interval where it matters (order tracking, waiting for an M-Pesa payment), and re-reads once when the connection returns, because it may have missed messages.
4. **Offline POS:** offline, the POS takes cash, and M-Pesa with the code from the customer's message (Nicholas, 2026-12-31); card and bank need a connection. The sales are kept in that browser with their reference and who took them, and are sent when the connection returns, each under the sign-in of the person who took it. The POS also opens with no internet from the copy kept on that computer (`docs/offline-pos.md`). Each is checked like any other sale (permission, stock, price). A sale that can no longer be recorded (its stock was sold by someone else, a price changed) is **never dropped and never forced through**: it stays on the cashier's screen as "needs attention" with the reason, for a manager to settle. Offline sales never bypass a permission.
5. Stock shown while offline is labelled as the last known figure.

## 8. What a change must do

Before opening a PR that touches orders, payments, stock, suspended sales, shifts, or any live screen:

1. If it adds or changes a function that writes money or stock: apply section 4, add a case to `scripts/concurrency/run.py` that runs it many times at once, and say in the PR what the case showed.
2. If it adds a table people watch: add its broadcast trigger.
3. If it adds a live screen: use `useLiveTopic()` or `LiveRefresh`; add no polling; check that a live update keeps the person's place.
4. Run the concurrency test (section 9). CI runs it on every PR.
5. Answer the concurrency questions in the PR template.

## 9. The concurrency test

`scripts/concurrency/` builds a private Postgres database from every migration (`build-db.sh`, with stand-ins for the Supabase parts in `supabase-stubs.sql`) and runs `run.py`: N people (default 20), each on their own connection as their own signed-in user, calling the real database functions at the same instant. **It never touches the live database.**

```
scripts/concurrency/build-db.sh && python3 scripts/concurrency/run.py 20     # also 100, 500
```

It covers: the last unit (cashiers, and cashiers against online customers); ten left and N buyers; one POS sale and one checkout sent N times; one M-Pesa code on N sales; one suspended sale recovered by N cashiers, released while being recovered, and released N times; opposite lock order; stock removed by hand during sales; an offline sale arriving after the stock is gone; Close Shift saved in the middle of selling while others sell, and in the middle of cash refunds; one Safaricom confirmation delivered N times; N payments for one order; a burst of sales; and a whole-database check that nothing is below zero or recorded twice.

Results on 2026-12-28 (see `docs/WORKLOG.md`): 19 of 19 with 20 and 100 cashiers (18 of 18 with 500 before the refund case was added).

## 10. Limits known today

Tracked in `docs/COMPLETENESS.md` (rows J2 and J3). In short: the test proves the database rules, not the hosting; the Supabase and Vercel plans set ceilings on live connections and requests that must be sized before more than a few dozen screens are in use at once; and live-update speed has not been measured under load on the live site.
