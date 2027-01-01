# The POS with no internet

The POS opens and sells with no internet on a computer where a team member has opened it online in the last seven days. Sales taken that way are kept on that computer and sent when the internet returns. The database stays the one true record (`CONCURRENCY_DOCTRINE.md` §7).

## What is kept on the computer

| What | Where | For how long |
| --- | --- | --- |
| The POS page of the person signed in, the program files it runs and the product photos seen | the browser's cache `sparkle-pos-v1`, by `public/pos-sw.js` | 7 days after the POS was last opened online |
| The product list with prices and the last known stock | IndexedDB `sparkle-pos` (`app/admin/pos/catalog-cache.ts`) | 7 days |
| Sales taken offline, each with its one reference and who took it | `localStorage` `sparkle-pos-offline-v1` (`app/admin/pos/offline-queue.ts`) | until recorded, or settled by a person |

Customers' names and numbers are not kept: offline, a sale is to a walk-in customer, or to a customer whose prices were already loaded in that tab.

## How it works

1. **Online.** When the whole product list has arrived, the POS starts the helper (`keepPosForOffline()`, `lib/pos-offline.ts`) and tells it who is signed in and which program files the page runs. The helper keeps them, and notes the person and the time.
2. **No internet.** Opening `/admin/pos` asks the server first; when it does not answer (or hangs for 8 seconds), the helper hands back the kept page. The POS loads its product list from the computer, shows **Offline**, and sells.
3. **Paying offline.** Cash, and M-Pesa with the code from the customer's message: the customer pays the till from their own phone, which needs no internet. The device cannot ask Safaricom, so the code is checked when the sale reaches the server (Safaricom must have reported that payment: same code, same amount, unused). One that fails stays as "needs attention" with the reason and is never recorded as paid; the cashier should see the payment on the shop's own M-Pesa phone before handing over the goods. The receipt says the code is still to be confirmed. An M-Pesa request cannot be sent to a phone without internet: it travels from the shop to Safaricom over the internet. Card, bank and Suspend need a connection.
4. **The internet returns.** While offline the POS asks every 15 seconds whether the server answers (`serverAnswers()`: the helper's own small file, no sign-in needed). When it does, the product list is fetched again, the badge turns **Online**, and each waiting sale is sent through `pos_complete_sale()` with its reference, so it is recorded once. A sale that can no longer be recorded (stock gone, an M-Pesa code already used, permission removed) stays on the screen as "needs attention" with the reason: never dropped, never forced through.
5. **Signed out meanwhile** (for example "Remember me" left unticked and the browser closed): the POS still opens offline. When the internet returns it says "Sign in to send the saved sales"; nothing is sent until that person signs in.

## Guards

- The helper answers only under `/admin`, only `GET`. It never touches a sale, a payment or any other change, and never the shop customers see.
- A sale is sent only under the sign-in of the person who took it (`by`); another person's sales wait for them.
- Signing in or out removes the kept POS (`ActionForm forgetsPos`), so it never opens as someone who left. After seven days without opening the POS online, it no longer opens offline.
- Prices, stock and permission are checked by the database when the sale arrives, exactly as for a sale taken online.

## Limits

- A person who has never opened the POS on that computer cannot open it offline, and nobody can sign in without internet.
- Stock offline is the last known count.
- Other pages (orders, reports, stock) need internet and say so.
- A backup connection (a phone hotspot) keeps everything working, M-Pesa requests included.

## The icon

The POS installs as an app called "Sparkle POS" (`public/pos.webmanifest`; icons in `public/pos`, the approved logo on a white square). Sign in and open the POS first, then:

- **Computer (Chrome or Edge):** the Install button at the right of the address bar, or the menu, "Cast, save and share", "Install page as app". An icon appears on the desktop.
- **Android:** Chrome's menu, "Add to Home screen".
- **iPhone or iPad:** Safari's Share button, "Add to Home Screen".

The icon opens the POS in its own window. Everything above applies to it unchanged: it needs one online opening by that person on that device, and then opens without internet for 7 days.

## Trying it

Chrome, DevTools, Network, "Offline", then reload `/admin/pos`. Do not complete a sale on the live system this way unless you mean it: it is recorded as a real sale when the connection returns.
