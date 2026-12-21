import { expect, test, type Browser } from "@playwright/test";

// End-to-end checkout on the live site (Nicholas, 2026-12-14). The demo customer Grace Achieng buys
// one item, checks the order page, then the demo admin cancels it as a test order: stock goes back
// on sale, Grace gets no cancellation notice, and the order stays out of order lists (orders.is_test).
// While checkout payments are simulated it pays with the simulated M-Pesa prompt. Once real M-Pesa
// is on (store_settings.mpesa_live) it never sends a real prompt or takes money: it chooses
// "Pay at the shop" and only checks the M-Pesa option is offered (docs/mpesa.md).

const PRODUCT = "/product/amara-baobab-lotion-ama-1339";

export async function cancelAsTest(browser: Browser, orderNumber: string) {
  const admin = await browser.newContext();
  const page = await admin.newPage();
  await page.goto("/login");
  await page.getByText("Sparkle Admin", { exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto(`/admin/search?q=${orderNumber}`);
  await page.locator('a[href^="/admin/orders/"]', { hasText: orderNumber }).first().click();
  await expect(page.getByRole("heading", { name: `Order ${orderNumber}` })).toBeVisible();
  // Cancel until the page shows it as a test order. Right after a deploy a click can go unanswered,
  // so each try reloads first and stops if an earlier try already cancelled it.
  await expect(async () => {
    await page.reload();
    await page.waitForLoadState("networkidle"); // buttons only respond once the page has hydrated
    if (await page.getByText("Test order", { exact: true }).isVisible()) return;
    await page.getByRole("button", { name: "Cancel Order" }).click();
    await page.getByLabel(/This was a test order/).check();
    await page.getByRole("button", { name: "Yes, Cancel Order" }).click();
    await expect(page.getByText("Test order", { exact: true })).toBeVisible({ timeout: 15_000 });
  }).toPass({ timeout: 75_000 });
  await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  await admin.close();
}

test("checkout: place an order, pay (simulated M-Pesa, or pay at the shop when M-Pesa is live), then cancel it as a test", async ({ page, browser }) => {
  test.setTimeout(240_000); // room for the cancel retries, so a slow run never leaves its order behind
  let orderNumber: string | null = null;
  let cancelled = false;
  try {
    await page.goto("/login");
    await page.getByText("Shop as Grace Achieng").click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"));

    await page.goto(PRODUCT);
    await page.getByRole("button", { name: "Add to Cart" }).click();
    await expect(page.getByRole("button", { name: "Added to Cart" })).toBeVisible();

    await page.goto("/checkout");
    await page.getByRole("button", { name: /Next: Your Details/ }).click();
    await page.getByRole("button", { name: /Next: Delivery/ }).click();
    // County is picked from Kenya's 47 counties; typing a town finds its county.
    await page.getByRole("button", { name: /Home delivery/ }).click();
    await page.getByRole("button", { name: /^County/ }).click();
    await page.getByRole("combobox", { name: "Search County" }).fill("Eldoret");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /^County/ })).toContainText("Uasin Gishu");
    // Outside Nairobi the order goes by the customer's preferred courier, at the courier's charges.
    await expect(page.getByLabel("Preferred courier")).toBeVisible();
    await page.getByRole("button", { name: /Pick up in store/ }).click();
    await page.getByRole("button", { name: /Next: Payment/ }).click();
    const methods = page.getByRole("radiogroup", { name: "Payment method" });
    const live = (await methods.getAttribute("data-mpesa")) === "live";
    await expect(methods.getByRole("radio", { name: /M-Pesa/ })).toBeEnabled();
    if (live) {
      await methods.getByRole("radio", { name: /Pay at the shop/ }).click();
      await page.getByRole("button", { name: "Place Order" }).click();
    } else {
      await methods.getByRole("radio", { name: /M-Pesa/ }).click();
      const phone = page.getByLabel("M-Pesa phone number");
      if (!(await phone.inputValue())) await phone.fill("0712345678");
      await page.getByRole("button", { name: /Pay KES .* with M-Pesa/ }).click();
      // Demo strip under the M-Pesa modal plays the customer's phone.
      await page.getByRole("button", { name: "Approve" }).click();
    }
    const confirmed = page.getByRole("dialog").filter({ hasText: /SPK-\d+/ });
    await expect(confirmed).toBeVisible({ timeout: 30_000 });
    orderNumber = ((await confirmed.textContent()) ?? "").match(/SPK-\d+/)![0];

    await page.goto(`/order/${orderNumber}`);
    await expect(page.getByText(orderNumber).first()).toBeVisible();
    if (!live) await expect(page.getByText("Paid", { exact: true }).first()).toBeVisible();

    await cancelAsTest(browser, orderNumber);
    cancelled = true;

    // Grace's order list no longer shows it (her notifications about it may remain).
    await page.goto("/account");
    await expect(page.getByText("My orders").filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`${orderNumber}.*items`) })).toHaveCount(0);
  } finally {
    // If a step after placing failed, still cancel the order so its stock is released.
    if (orderNumber && !cancelled) await cancelAsTest(browser, orderNumber).catch(() => {});
  }
});
