# M-Pesa (Safaricom Daraja) payments

Real M-Pesa payments for Sparkle: M-Pesa Express (STK Push) at checkout, and C2B notifications for
customers who pay the shortcode directly. Added 2026-12-21 (migration `20261221140000_mpesa_daraja.sql`).

## How it works

1. **Checkout.** The customer places the order (stock is reserved by `place_order`, as before) and
   taps "Pay with M-Pesa". The server (`startMpesaPayment` in `app/(shop)/actions.ts`):
   - checks the order may be paid (`payment_stk_check`);
   - sends the STK Push (`lib/mpesa.ts`);
   - records the attempt (`payment_stk_record`).

   The phone shows the M-Pesa PIN prompt. The checkout modal looks the same as before.
2. **Safaricom's result.** Safaricom posts the result to `/api/pay/stk/callback/<token>`.
   - **A success callback settles at once when it passes every check** (`callbackChecks()` in
     `lib/mpesa.ts`; since 2026-12-21, migration `20261221160000`):
     - the secret token in the URL;
     - one of Safaricom's published callback IPs;
     - the CheckoutRequestID and MerchantRequestID of a prompt we sent that is still waiting;
     - exactly the amount and phone we asked;
     - a well-formed M-Pesa receipt code that isn't already in the ledger.

     The route then calls `payment_stk_result(…, p_verified => true)`, which settles in the same
     request: `verified_by 'stk_callback'`.
   - The database still re-checks everything else: the order isn't cancelled or already paid, the
     amount it owes, the receipt code is new, and a finished attempt is never changed (idempotent).
   - **A success callback that fails any check** is only recorded (`awaiting_verification`; the
     failed checks are saved with it as `sparkle_checks`). The route answers Safaricom at once and
     asks Safaricom's **STK Push Query** afterwards (`after()`), which then decides
     (`verified_by 'stk_query'`). Before 2026-12-21 every payment waited for this query, which took
     15–40 s.
   - Payment, order and invoice are updated through `payment_settle`, the same path every M-Pesa
     payment takes. Nothing in the browser can mark an order paid.
3. **Seeing the result, and lost callbacks.**
   - While the checkout modal is open, it reads the order and its latest prompt straight from the
     database every second (`mpesaState()` in `lib/mpesa-status.ts`), so it shows "Payment successful"
     within about 2 s of the order being paid.
   - If 25 s pass without an answer, it asks the server instead, at most every 15 s
     (`checkMpesaPayment`). The server queries Safaricom itself when no callback has come for 20 s.
   - Opening Admin → Payments also re-checks prompts still waiting after a minute.
   - With nobody looking: every minute the database (`pg_cron` job `mpesa-sweep`, `payment_sweep_tick()`)
     checks for prompts waiting more than a minute and, only if there is one, calls
     `/api/pay/sweep` with a one-time ticket. The route asks Safaricom about each (`verifyStk`) and
     records the answer through `payment_stk_result()`. `site_url()` in the database holds the
     site address: change it in a migration when the domain changes.
   - An attempt Safaricom can't answer for a day becomes `timeout`.
4. **C2B.** A payment made straight to the shortcode posts to `/api/pay/c2b/confirmation/<token>`,
   which runs `payment_c2b_record`. The payment is matched only when it's safe:
   - **Account number is an order number** (`SPK-1234`, `spk 1234` or `SPK1234`), the order is
     unpaid and not cancelled, and the amount is exactly what it owes: the order is paid.
   - **The M-Pesa code is one a cashier typed at the till:** the till sale is confirmed (`matched`).
   - **Anything else** (wrong amount, unknown account, already paid, cancelled) is kept as
     **Needs matching** under Admin → Payments. Nothing is guessed. Staff either link it to an order
     (`payment_link`, the amount must match) or record how it was settled, e.g. refunded
     (`payment_resolve`). The admin bell shows how many are waiting.
5. **Idempotency.** `payment_transactions.checkout_request_id` and `.mpesa_receipt` are unique, and a
   finished attempt is never changed again. A repeated callback or confirmation is logged as
   `duplicate` and changes nothing. A second successful payment for an already-paid order is
   `unmatched` (to refund), never a second credit.
6. **What customers read.** A failed payment shows plain words (`stkFailureMessage()` in `lib/mpesa.ts`): not enough balance, wrong PIN, another payment in progress, or "M-Pesa couldn't complete this payment right now". Safaricom's own text (e.g. `4999 Wrong credentials`) is kept for staff in Admin → Payments and the audit trail.
7. **Audit trail.** Every message is stored as received in `payment_callbacks`: STK requests (never
   the password), callbacks, status queries, C2B validation and confirmation, and URL registration.
   Staff can read it; nobody can change it from the app.

Stock is never touched by payments. It is reserved when the order is placed and deducted at
dispatch, exactly as before.

## At the POS

With real M-Pesa on, a cashier takes M-Pesa the same way the checkout does, and the sale is recorded only after Safaricom confirms the money (migration `20261230010000_pos_mpesa_request.sql`).

1. The cashier types the customer's number and presses **Send M-Pesa Request**. The server (`sendPosMpesa`, `app/admin/actions.ts`) checks the cashier and the sale with `payment_pos_stk_check()`, sends the request with `stkPush()` and records it with `payment_pos_stk_record()`: a `payment_transactions` row with `pos_client_ref` (the sale's one reference, `orders.client_ref`) and no order yet. Both functions are server only.
2. Safaricom's answer goes through `payment_stk_result()` like every other request (same `callbackChecks()`, same audit trail, same status-query fallback and sweep). A confirmed POS request is held as `unmatched` with the note "Paid at the POS. Waiting for the sale to be recorded.", so it shows under Admin, Payments, Needs matching until its sale uses it.
3. The cashier's screen (`app/admin/pos/mpesa-request.tsx`) reads its own request through `pos_mpesa_status()` when the live `admin` topic says something changed; after 20 seconds without an answer the server asks Safaricom itself (`checkPosMpesa`, at most every 15 seconds).
4. `pos_complete_sale()` takes the request as that sale's M-Pesa payment only if Safaricom confirmed it, it carries the same sale reference, the amount is equal and it has not been used. It locks the row, records the payment with Safaricom's receipt code, and links the request to the order (`paid`). The browser only passes the request's id; it marks nothing paid.

If the cashier stops waiting and the customer pays anyway, pressing the button again picks that payment up instead of asking twice. If the sale is never recorded, the payment stays under Needs matching for staff to link or refund. A code typed instead of a number, for a customer who paid the shop's number directly, is accepted only when Safaricom has reported that payment to the shop (C2B, below): the same code, the same amount, not used yet. Any other code is refused as not a payment, and so is a phone number typed as a code. Until the C2B addresses are registered with Safaricom, no typed code can be accepted: use the request. In practice mode nothing is sent.

## Demo or live

`store_settings.mpesa_live` is the switch, set in Admin → Payments by an admin.

- **Off (default): demo.** Checkout payments stay simulated, with the demo strip under the modal.
  Real-money tests from Admin → Payments still work.
- **On: live.**
  - Checkout sends real STK Pushes.
  - The simulated payment (`pay_order`) is refused, and so is any invented M-Pesa code
    (`mpesa_reference()`). At the till, a cashier must type the customer's real M-Pesa code, and
    "Mark as paid" on an M-Pesa order is refused (link the payment under Payments instead).
  - Card is shown as "Coming soon", because there is no card provider yet.
  - Going live needs the set-up complete and **one successful real-money test**.

## Settings, Payment integration (the Admin sets it, no engineer)

`/admin/settings/payments`, for whoever has `settings.mpesa`. Added 2027-01-02.

- **M-Pesa details:** Safaricom Live or Sandbox, Buy Goods (till) or Pay Bill, the store number, the till number customers pay, and the Consumer Key, Consumer Secret and Passkey. Saving asks Safaricom whether the Consumer Key and Secret are accepted in that environment first; if not, nothing is changed. A key box left empty keeps the key in use.
- **Where they are kept:** table `payment_integration` (one row, Row Level Security, no policies). `payment_integration_save()` writes the named fields and logs the names (never a value) to `activity_log`; `payment_integration_status()` gives the page the plain fields and "ends in" hints; `payment_integration_read()` is for the server alone. The three keys are encrypted by the server (AES-256-GCM, a key derived from `SUPABASE_SERVICE_ROLE_KEY`) before they are stored. If that server key is ever replaced, the three keys must be typed in again.
- **Fallback:** a detail never saved in Admin comes from the environment variables below, so the set-up made by the engineer keeps working until someone saves.
- **In use now / Check connection:** what the server is using, and a sign-in to Safaricom that sends no payment.
- **Test:** a real KES 1 or KES 10 request to a phone; and the till number with "Check this code", which only reads whether Safaricom has reported a payment with that code.
- **Register with Safaricom:** registers the confirmation and validation addresses for the store number. Needed again after the number changes.
- **Real payments:** checkout and the POS on real M-Pesa or practice (`store_settings.mpesa_live`).
- The callback token and base address stay in the server's environment: they are ours, not Safaricom's, and do not change with the till.

## Vercel environment variables (Production, server-side)

None of these may have a `NEXT_PUBLIC_` prefix.

| Name | Value |
| --- | --- |
| `MPESA_CONSUMER_KEY` | Consumer Key of the production Daraja app |
| `MPESA_CONSUMER_SECRET` | Consumer Secret of the production Daraja app |
| `MPESA_PASSKEY` | Lipa na M-Pesa Online passkey |
| `MPESA_SHORTCODE` | `1242786` |
| `MPESA_TRANSACTION_TYPE` | `CustomerPayBillOnline` for a Paybill (default), `CustomerBuyGoodsOnline` for a Buy Goods till |
| `MPESA_PARTY_B` | Only for a till: the till number customers pay. Leave unset for a Paybill (it defaults to the shortcode) |
| `MPESA_CALLBACK_TOKEN` | A long random secret, 24+ characters, e.g. `openssl rand -hex 24`. It is part of the callback URLs |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` key. Server only; used for the callbacks |
| `MPESA_ENV` | Optional. `sandbox` for Daraja's sandbox; anything else means production |
| `MPESA_CALLBACK_BASE_URL` | Optional. Default `https://sparklebeauty.vercel.app`; set it to the new domain when there is one |

After adding or changing them, redeploy. Admin → Payments shows a tick for each one that is set (never the values).

## Callback URLs

Replace `<token>` with `MPESA_CALLBACK_TOKEN`.

- STK result: `https://sparklebeauty.vercel.app/api/pay/stk/callback/<token>`. This one is sent with
  every STK Push, so there is nothing to register.
- C2B confirmation: `https://sparklebeauty.vercel.app/api/pay/c2b/confirmation/<token>`
- C2B validation: `https://sparklebeauty.vercel.app/api/pay/c2b/validation/<token>`. It accepts every
  payment and is only called if Safaricom has turned validation on for the shortcode.

The paths avoid words Safaricom rejects in URLs ("mpesa", "safaricom", "sql", "query" and others).
A wrong token gets 404.

**Registering the C2B URLs:** Admin → Payments → "Register C2B URLs with Safaricom" (Daraja C2B v2,
`ResponseType: Completed`). In production Safaricom usually accepts the registration once. Changing
the URLs later, for example after moving to a new domain, may need Safaricom support to clear the old
ones. So register after the domain is settled, or be ready to ask Safaricom to update them.

## Real-money test (KES 1 or KES 10)

1. Add the environment variables above in Vercel (Production) and redeploy.
2. Sign in as an admin and open **Admin → Payments**. Every item under "M-Pesa set-up" should have a
   tick. The mode stays **Demo**, so customers are not affected.
3. Under **Real-money test**, enter your Safaricom number, choose **KES 1** (or KES 10) and tap
   **Send test payment**.
4. Your phone shows the M-Pesa prompt for the shop. Enter your PIN.
5. The "Check your phone" modal turns into **Payment successful**, with the M-Pesa code, within a
   few seconds of Safaricom's callback. The page then shows "Test SPK-… paid (M-Pesa …)" with a link
   to the order.
6. Check the result:
   - The table under **Tests** shows the row as **Paid**, with your M-Pesa code.
   - The order page (link) shows Payment **Paid**, the reference and the event "M-Pesa payment of
     KES 1 received from 2547… (CODE)".
   - The receipt shows the M-Pesa reference.
7. Optional cancel test: send another test and press Cancel on the phone. The modal shows **Payment
   cancelled**, the row shows **Cancelled** and the order stays unpaid.
8. When the test has passed, tap **Go live at checkout** (needs one successful test).
9. To test C2B after registering the URLs, pay KES 1 to the paybill with the account number of a new
   KES 1 test order (send a test, cancel it on the phone, then pay that order number from the M-Pesa
   menu). The row shows **Paid to shortcode** and the order is paid. Any other account number shows
   under **Needs matching**.

Test money goes to the shop's M-Pesa account and is not refunded automatically.

**Expected state after a successful KES 1 test:**

- `orders`: a new `SPK-…` row with `is_test = true`, `payment_status = 'paid'`, `status = 'pending'`
  (a test order is not fulfilled), `total_amount = 1`, `customer_id` = the admin, and
  `notes = 'Real-money M-Pesa payment test'`. It is left out of Orders, the dashboard, reports and
  the new-orders count.
- `order_items`: one line, "M-Pesa payment test", with no product, so no stock moves and no tax
  invoice is issued.
- `payments`: one row, `method 'mpesa'`, `status 'paid'`, `amount 1`, `provider_reference` = the
  M-Pesa receipt code (e.g. `TLK4ABC123`), `paid_at` set.
- `payment_transactions`: one row, `source 'stk'`, `status 'paid'`, `amount 1`, `phone 2547…`,
  `checkout_request_id ws_CO_…`, `mpesa_receipt` the same code, `result_code '0'`, `verified_by
  'stk_callback'` (or `'stk_query'` if a callback check failed), `verified_at` set, `is_test true`, and linked to the order and payment.
- `payment_callbacks`: `stk_request` (accepted) and `stk_callback` (paid, with `sparkle_checks`
  `{verified: true, failed: []}`), plus `duplicate` rows if Safaricom repeats itself.
- `order_events`: "M-Pesa payment test started", then "M-Pesa payment of KES 1 received from 2547… (CODE)".
- `notifications`: "Payment received" for the admin account.
- `inventory_levels` and `stock_movements`: unchanged.

## Security

- Keys exist only in Vercel's server environment. The browser never sees the Consumer Secret, the
  Passkey, the STK password or the service-role key. The source test "M-Pesa keys stay on the server"
  fails the build if a client file imports `lib/mpesa.ts` or `lib/supabase/service.ts`, or if a key
  gets a `NEXT_PUBLIC_` name.
- Callbacks must carry the secret token. An STK success settles straight from the callback only when
  it also comes from Safaricom's published IPs and matches the prompt we sent (request IDs, amount,
  phone, a new receipt code). Otherwise Safaricom's own status query must confirm it before the order
  is paid. The IP list (`SAFARICOM_CALLBACK_IPS` in `lib/mpesa.ts`) is Safaricom's published one. If
  Safaricom adds an address, payments from it still complete through the status query, only slower.
  Add the new address to the list in a PR. C2B has no query API, so it relies on the token, exact
  order-number and amount matching, and staff review of everything else. Each request's source IP
  is kept in the audit trail.
- Only `service_role` can run `payment_stk_check`, `payment_stk_record`, `payment_stk_result`,
  `payment_c2b_record` and `payment_log`. Staff can run `payment_link` and `payment_resolve`. Admins
  can run `payment_create_test_order` and `payment_set_live`. Nobody can write the payment tables
  directly (RLS, with read policies only).
