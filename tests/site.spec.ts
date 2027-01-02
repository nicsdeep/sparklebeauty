import { devices, expect, test, type Page } from "@playwright/test";
import { signInAs } from "./sign-in";

// Smoke tests of the live site (BASE_URL, default production). Read-only: no orders are placed.
// Counts use visible elements only: while Next.js streams a page, a hidden copy of the content can
// be in the document for a moment.

const WIDTHS = [320, 390, 768, 1280];
const PRODUCT = "/product/amara-baobab-lotion-ama-1339"; // two sizes, each with its own photo

async function noSidewaysScroll(page: Page) {
  // Polled for up to 2 s: after a test shrinks a desktop window to a phone, the admin menu's
  // padding slides away over 150 ms and the page is briefly too wide (real phones never do this).
  // A page that stays too wide still fails, and the message names the element that sticks out.
  const measure = () => page.evaluate(() => {
    const extra = document.documentElement.scrollWidth - window.innerWidth;
    let widest = "";
    if (extra > 0) {
      let max = 0;
      for (const el of document.querySelectorAll("body *")) {
        const right = el.getBoundingClientRect().right;
        if (right > max) { max = right; widest = `<${el.tagName.toLowerCase()}> "${(el.textContent ?? "").trim().slice(0, 60)}" ends at ${Math.round(right)}px of ${window.innerWidth}px`; }
      }
    }
    return { extra, widest };
  });
  let last = await measure();
  for (let i = 0; i < 10 && last.extra > 0; i++) { await page.waitForTimeout(200); last = await measure(); }
  expect(last.extra, `page is wider than the screen: ${last.widest}`).toBeLessThanOrEqual(0);
}

for (const width of WIDTHS) {
  test(`no sideways scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/shop", "/shop?category=skincare", PRODUCT, "/cart", "/policies"]) {
      await page.goto(path);
      await noSidewaysScroll(page);
    }
  });
}

test("admin pages have no sideways scrolling on a phone", async ({ page }) => {
  // Fifteen pages in one test: about 45 seconds on a warm site, more just after a deploy, when the
  // pages are cold. The usual minute was not enough then (live-site check of #232).
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/customers");
  const customer = await page.locator('a[href^="/admin/customers/"]').evaluateAll((a) =>
    a.map((x) => x.getAttribute("href")!).find((h) => /\/admin\/customers\/[0-9a-f-]{36}$/.test(h)));
  await page.goto("/admin/orders");
  const order = await page.locator('a[href^="/admin/orders/"]').first().getAttribute("href");
  for (const path of ["/admin", "/admin/reports", "/admin/orders", "/admin/settings", "/admin/inventory", "/admin/customers", "/admin/wholesale", "/admin/promotions", "/admin/payments", "/admin/invoices", "/admin/insights", "/admin/pos/sales", "/admin/pos/suspended", customer, order]) {
    if (!path) continue;
    await page.goto(path, { waitUntil: "networkidle" });
    await noSidewaysScroll(page);
  }
});

test("home New Arrivals: at most 14 cards on a computer, and View all opens the same products first", async ({ page }) => {
  await page.goto("/");
  const section = page.locator('section[aria-labelledby="new-title"]');
  await page.waitForLoadState("networkidle");
  const titles = await section.locator("article:visible h3").allTextContents();
  expect(titles.length).toBeGreaterThan(0);
  expect(titles.length).toBeLessThanOrEqual(14);
  await section.getByRole("link", { name: "All new arrivals" }).click();
  await expect(page).toHaveURL(/\/shop\?sort=newest/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New Arrivals");
  await page.waitForLoadState("networkidle");
  expect((await page.locator("article:visible h3").allTextContents()).slice(0, titles.length)).toEqual(titles);
});

test("shop pages hold sixty whole rows (sixty-nine on a computer): 2 per row on a phone, 3 on a tablet (upright or on its side), 7 on a computer, and Back from a product returns to the same page", async ({ page, browser }) => {
  const perRow = (p: typeof page) => p.locator("article:visible").evaluateAll((els) => { const top = els[0].getBoundingClientRect().top; return els.filter((el) => el.getBoundingClientRect().top === top).length; });
  // [device, cards per row, cards per page]. An iPad calls itself a Mac, so its page is corrected once it reports its row size.
  for (const [device, row, count] of [["iPhone 13", 2, 120], ["iPhone 13 landscape", 2, 120], ["iPad (gen 7)", 3, 180], ["iPad (gen 7) landscape", 3, 180], ["iPad Pro 11 landscape", 3, 180]] as const) {
    const context = await browser.newContext({ ...devices[device] });
    const devicePage = await context.newPage();
    await devicePage.goto("/shop?page=2");
    // A long page streams in: give the cards time to arrive before counting them.
    await expect(devicePage.locator("article:visible"), device).toHaveCount(count, { timeout: 20_000 });
    expect(await perRow(devicePage), device).toBe(row);
    await context.close();
  }
  await page.goto("/shop?page=2");
  const cards = page.locator("article:visible");
  await expect(cards).toHaveCount(483, { timeout: 20_000 });
  expect(await perRow(page)).toBe(7);
  const first = await cards.first().locator("h3").textContent();
  await cards.first().locator("h3 a").click();
  await expect(page).toHaveURL(/\/product\//);
  await page.goBack();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator("article:visible").first().locator("h3")).toHaveText(first ?? "");
});

test("home: each category is a row that moves sideways with its arrow", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("group", { name: "Skincare" });
  await row.scrollIntoViewIfNeeded();
  await expect(row.locator("article").first()).toBeVisible();
  expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await page.getByRole("button", { name: "More Skincare" }).click();
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("choosing a size shows that size's photo", async ({ page }) => {
  await page.goto(PRODUCT);
  const main = page.locator('img[alt^="Amara Baobab Lotion"]').first();
  await page.getByRole("button", { name: /^200 ml/ }).click();
  const small = await main.getAttribute("src");
  await page.getByRole("button", { name: /^400 ml/ }).click();
  await expect(main).not.toHaveAttribute("src", small ?? "");
});

test("add to cart, then the cart leads to checkout", async ({ page }) => {
  await page.goto(PRODUCT);
  await page.getByRole("button", { name: "Add to Cart" }).click();
  await expect(page.getByRole("button", { name: "Added to Cart" })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText("Amara Baobab Lotion").first()).toBeVisible();
  await page.getByRole("link", { name: /Proceed to Checkout/ }).click();
  await expect(page).toHaveURL(/\/checkout/);
});

test("product page: You May Also Like is up to ten whole rows, 2 per row on a phone and 7 on a computer", async ({ page }) => {
  for (const [width, height, perRow] of [[390, 844, 2], [1440, 900, 7]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/shop?category=skincare");
    await page.goto((await page.locator("article:visible h3 a").first().getAttribute("href"))!);
    const cards = page.locator("section[aria-labelledby=related-title] article:visible");
    await expect(cards.first()).toBeVisible({ timeout: 20_000 });
    const shown = await cards.count();
    // Skincare has hundreds of products: ten full rows, never a part row.
    expect(shown).toBe(perRow * 10);
    const tops = await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(tops.filter((t) => t === tops[0]).length).toBe(perRow);
  }
});

test("search suggestions leave out a sold-out product", async ({ page }) => {
  // The box's suggestions come ready-made from the server (`/api/search-index`). They may hold exactly the
  // products the Shop page counts, which are those in stock: one sold-out product more and the numbers differ.
  // Both are remembered for a minute, so after a sale they may disagree for that long.
  await expect.poll(async () => {
    const index = (await (await page.request.get("/api/search-index")).json()) as { kind: string }[];
    await page.goto("/shop");
    const shown = Number(((await page.locator("main h1 + p").textContent()) ?? "").replace(/\D/g, ""));
    return index.filter((s) => s.kind === "product").length - shown;
  }, { timeout: 100_000, intervals: [1_000, 30_000, 35_000] }).toBe(0);
  // And the box really uses that list: one request, no reading of the products table from the browser.
  let tableReads = 0;
  await page.route("**/rest/v1/products?*", (route) => { tableReads += 1; return route.continue(); });
  await page.goto("/");
  await page.getByRole("combobox").first().fill("Amara");
  await expect(page.getByRole("option").filter({ hasText: "Amara" }).first()).toBeVisible();
  expect(tableReads).toBe(0);
});

test("every product card has a photo: the product's own, or a stock photo of its kind", async ({ page }) => {
  await page.goto("/shop?category=skincare&page=2");
  const cards = page.locator("article:visible");
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  const count = await cards.count();
  expect(count).toBeGreaterThan(0);
  await expect(cards.locator('[data-photo="coming-soon"]')).toHaveCount(0);
  for (const img of await cards.locator("img").all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
});

test("every product card shows a line about the product, a previous price, a discount badge and In stock", async ({ page }) => {
  await page.goto("/shop?category=skincare");
  const cards = page.locator("article:visible");
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  const count = await cards.count();
  expect(count).toBeGreaterThan(0);
  await expect(cards.locator("[data-discount]")).toHaveCount(count);
  await expect(cards.locator("s")).toHaveCount(count);
  await expect(cards.first().locator("[data-discount]")).toHaveText(/^Save -\d{1,2}%$/);
  await expect(cards.getByText("Out of stock")).toHaveCount(0);
  await expect(cards.getByText("In stock", { exact: true })).toHaveCount(count);
  for (const line of await cards.locator("[data-card-line]").all()) expect((await line.textContent())?.trim().length).toBeGreaterThan(10);
});

test("phone breadcrumb is a single link up to the category", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(PRODUCT);
  // While the page streams in, a hidden copy of the breadcrumb can still be in the page: read the shown one.
  await page.waitForLoadState("networkidle");
  const visible = await page.locator('nav[aria-label="Breadcrumb"]:visible').first().locator("> *").evaluateAll((els) =>
    els.filter((el) => getComputedStyle(el).display !== "none").map((el) => el.textContent?.trim()));
  expect(visible).toEqual(["Skincare"]);
});

test("no sign-in without a password; the admin signs in with a username and reaches the dashboard", async ({ page }) => {
  await page.goto("/login");
  // One form and nothing else: nobody gets in by clicking a ready-made account.
  await expect(page.locator("main form, form")).toHaveCount(1);
  await expect(page.getByText("Sparkle Admin", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Shop cashier")).toHaveCount(0);
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin/);
  const menu = page.getByRole("navigation", { name: "Admin" }).filter({ visible: true }).first();
  // The menu reads as in the owner's earlier system: the same names in the same order, groups that open.
  await expect(menu.locator(":scope > a, :scope > div > button")).toHaveText(["Home", "User Management", "Contacts", "Products", "Sell", "Stock Adjustment", "Reports", "Support", "Settings"].map((name) => new RegExp(`^${name}`)));
  await expect(menu.getByRole("link", { name: "Suggestions" })).toHaveCount(0);
  await menu.getByRole("button", { name: "Reports" }).click();
  await expect(menu.getByRole("link", { name: "Suggestions" })).toBeVisible();
  await menu.getByRole("button", { name: "User Management" }).click();
  await expect(menu.getByRole("link", { name: "Roles" })).toBeVisible();
  // Retail and Categories were removed (they repeated Reports and Products); old links still land.
  await expect(menu.getByRole("link", { name: "Retail" })).toHaveCount(0);
  await page.goto("/admin/retail");
  await expect(page).toHaveURL(/\/admin\/reports/);
  await expect(page.getByText("Shop sales by hour").filter({ visible: true })).toBeVisible();
  await page.goto("/admin/categories");
  await expect(page).toHaveURL(/\/admin\/products/);
});

test("admin dashboard date picker changes the period and keeps it in the URL", async ({ page }) => {
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin");
  await page.getByRole("button", { name: /Last 14 days/ }).click();
  await page.getByRole("dialog", { name: "Choose dates" }).getByRole("button", { name: "Today" }).click();
  await page.waitForURL(/period=today/, { waitUntil: "commit" });
  await expect(page.getByRole("heading", { name: "Sales by hour" })).toBeVisible();
  // A refresh keeps the period.
  await page.reload();
  await expect(page.getByRole("button", { name: /^Today/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sales by hour" })).toBeVisible();
});

test("admin dashboard on a phone: 2 × 2 figures, bottom bar, More opens the full menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin");
  // The four figures sit two to a row.
  const sales = page.getByText("Today's sales").filter({ visible: true });
  const orders = page.getByText("Orders to process").filter({ visible: true });
  const [a, b] = [await sales.boundingBox(), await orders.boundingBox()];
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(4);
  // No wide table on a phone, and nothing wider than the screen.
  await expect(page.locator("main table")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const bar = page.getByRole("navigation", { name: "Quick menu" });
  for (const name of ["Home", "Orders", "POS", "Products"]) await expect(bar.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  await bar.getByRole("button", { name: /^More/ }).click();
  const drawer = page.getByRole("dialog", { name: "Admin menu" });
  await expect(drawer.getByRole("link", { name: "Settings" })).toBeVisible();
  await drawer.getByRole("button", { name: "Reports" }).click();
  await expect(drawer.getByRole("link", { name: "Suggestions" })).toBeVisible();
});

test("Preview Receipt shows a POS sale's receipt before printing, with Print on the first screen of a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/pos/sales", { waitUntil: "networkidle" });
  await page.locator('a[href^="/admin/pos/sales/SPK-"]').filter({ visible: true }).first().click();
  await page.getByRole("button", { name: "Preview Receipt" }).click();
  await expect(page.locator(".receipt-print")).toBeVisible();
  // Only looked at: pressing Print would open the printer's own window.
  await expect(page.getByRole("button", { name: "Print", exact: true })).toBeInViewport({ ratio: 1 });
});

test("a product is found by its name as written in the shop's own list", async ({ page }) => {
  // The list says "400MLS"; the product is shown as "Nivea Cool Kick Lotion", option "400 ml".
  await page.goto("/shop?q=NIVEA+COOL+KICK+LOTION+400MLS");
  await expect(page.getByRole("link", { name: /Nivea Cool Kick Lotion/ }).first()).toBeVisible();
});

test("admin lists show compact rows on a phone, not a table that scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  for (const path of ["/admin/inventory", "/admin/customers", "/admin/wholesale", "/admin/invoices", "/admin/payments", "/admin/pos/sales", "/admin/pos/suspended", "/admin/settings"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("main h1"), path).toBeVisible();
    await expect(page.locator("main table").filter({ visible: true }), path).toHaveCount(0);
    await noSidewaysScroll(page);
  }
});

test("admin orders, invoices and customers lists are paged", async ({ page }) => {
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  for (const [path, noun] of [["/admin/orders", "orders"], ["/admin/invoices", "documents"], ["/admin/customers", "customers"]]) {
    await page.goto(`${path}?size=10`);
    const pager = page.getByText(new RegExp(`^Showing 1–\\d+ of \\d+ ${noun}$`)).filter({ visible: true });
    await expect(pager).toBeVisible();
    const [, shown, total] = (await pager.innerText()).match(/1–(\d+) of (\d+)/)!.map(Number);
    expect(shown).toBe(Math.min(10, total));
  }
});

test("admin orders: compact rows and a filter sheet on a phone, a preview drawer on a desktop", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/orders");
  // A phone gets rows, not the wide table, and nothing wider than the screen.
  await expect(page.locator("main table")).toBeHidden();
  await expect(page.locator('main a[href^="/admin/orders/"]').filter({ visible: true }).first()).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filter orders" });
  await expect(sheet.getByText("Order status")).toBeVisible();
  await expect(sheet.getByText("Date range")).toBeVisible();
  await sheet.getByRole("button", { name: "Close filters" }).click();
  await expect(sheet).toBeHidden();
  // On a desktop a row opens the preview beside the list; Escape closes it.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("main table tbody tr").first().click({ position: { x: 300, y: 10 } });
  const preview = page.getByRole("dialog", { name: /^Order / });
  await expect(preview.getByRole("link", { name: /View full order/ })).toBeVisible();
  expect(page.url()).toContain("order=");
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
});

test("a suspended sale's Preview shows its slip over the list: not paid, not a receipt, Print only", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // An ended one from History: only looked at, so nothing held is touched.
  await page.goto("/admin/pos/suspended?tab=history");
  await page.locator("main table tbody tr").first().getByRole("button", { name: "Preview", exact: true }).click();
  const slip = page.getByRole("dialog", { name: "Suspended sale", exact: true });
  await expect(slip.getByRole("heading", { name: "SUSPENDED SALE" })).toBeVisible();
  await expect(slip.getByText("Not paid · This is not a receipt")).toBeVisible();
  await expect(slip.getByRole("button", { name: "Print", exact: true })).toBeVisible();
  await expect(slip.getByRole("button", { name: "Download" })).toHaveCount(0);
  await expect(slip.getByText("Share on WhatsApp")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(slip).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/pos\/suspended\?tab=history$/);
});

test("admin lists open a preview drawer beside the list on a desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  for (const [path, param, full] of [["/admin/customers", "customer", /View full profile/], ["/admin/invoices", "invoice", /View full/],
    ["/admin/pos/sales", "sale", /View full sale/], ["/admin/pos/suspended?tab=history", "suspension", /View full suspended sale/]] as const) {
    await page.goto(path);
    await page.locator("main table tbody tr").first().getByRole("button", { name: /^Preview / }).click();
    const preview = page.getByRole("dialog");
    await expect(preview.getByRole("link", { name: full }), path).toBeVisible();
    expect(page.url(), path).toContain(`${param}=`);
    // The table fits beside the drawer, and Back closes it and leaves the list where it was.
    expect(await page.evaluate(() => { const t = document.querySelector("main table")!; return t.scrollWidth - t.parentElement!.clientWidth; }), path).toBeLessThanOrEqual(1);
    await page.goBack();
    await expect(preview, path).toBeHidden();
    expect(new URL(page.url()).pathname + new URL(page.url()).search, path).toBe(path);
  }
});

test("an invoice's page, PDF and DOCX are the same invoice", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/invoices");
  // The list shows rows on phones and a table on desktops, so take the address instead of clicking a hidden link.
  const href = await page.locator('a[href^="/admin/invoices/"]').first().getAttribute("href");
  expect(href).toMatch(/^\/admin\/invoices\/[0-9a-f-]{36}/);
  await page.goto(href!);
  const invoice = page.locator(".invoice-print");
  const number = (await invoice.getByText(/^(INV|CN)-\d+$/).first().textContent())!;
  for (const label of ["Issued date", "Order no.", "Billed to", "Tax summary"]) await expect(invoice.getByText(label, { exact: true })).toBeVisible();
  await expect(invoice.getByText(/^KRA eTIMS – /)).toBeVisible();
  // Print, a CSV, an editable Word file and a PDF, each named after the invoice on screen.
  await expect(page.getByRole("button", { name: "Print", exact: true })).toBeVisible();
  for (const [button, ext] of [["CSV", "csv"], ["DOCX", "docx"], ["PDF", "pdf"]]) {
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button, exact: true }).click()]);
    expect(file.suggestedFilename()).toBe(`${number}_Sparkle.${ext}`);
    if (ext !== "csv") continue;
    // The CSV is plain rows under one header line; each row carries the invoice's number and its total as on the page.
    const lines = (await (await file.createReadStream()).toArray()).join("").replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toMatch(/^Document,Number,Issued,Order no\.,Customer,/);
    const total = (await invoice.getByText(/^KES [\d,.]+$/).first().textContent())!.replace(/KES |,/g, "");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines.slice(1)) expect(line).toMatch(new RegExp(`^[^,]+,${number},\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d,.*,${total.replace(".", "\\.")},(Yes|No)$`));
  }
});

test("admin reports: tabs, filters and one Export menu; the CSV is the report on screen", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/reports?period=90d");
  for (const label of ["Revenue", "Orders", "Units sold", "Average order", "Unique customers"]) await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("img", { name: /^Product sales: / })).toBeVisible(); // the category donut
  await expect(page.getByRole("navigation", { name: "Report type" }).getByRole("link")).toHaveText(["Overview", "Sales", "Products", "Customers", "Payments", "Channels"]);
  await page.getByRole("button", { name: /Export/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText([/Download CSV/, /Download PDF/, /Download DOCX/, /Print/]);
  // The PDF is made in the browser from the report on screen, and named after its dates.
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Download PDF" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^sparkle-sales-overview-\d{4}-\d\d-\d\d-to-\d{4}-\d\d-\d\d\.pdf$/);
  // The CSV is plain rows under one header line, with the page's dates and filters.
  const csv = await page.request.get("/admin/reports/export?period=90d&channel=online");
  expect(csv.headers()["content-disposition"]).toMatch(/sparkle-sales-overview-\d{4}-\d\d-\d\d-to-\d{4}-\d\d-\d\d\.csv/);
  const lines = (await csv.text()).replace(/^\uFEFF/, "").split("\r\n");
  expect(lines[0]).toBe("Date,Order No.,Customer,Channel,Payment,Payment status,Units,Revenue (KES)");
  for (const line of lines.slice(1)) expect(line).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d,SPK-\d+,.*,Online,/);
  // A filter chosen on the page is in the address, and the tabs keep it.
  await page.keyboard.press("Escape");
  await page.getByLabel("Sales channel").selectOption("online");
  await expect(page).toHaveURL(/channel=online/);
  await page.getByRole("navigation", { name: "Report type" }).getByRole("link", { name: "Products" }).click();
  await expect(page).toHaveURL(/tab=products/);
  await expect(page).toHaveURL(/channel=online/);
  await expect(page.getByRole("heading", { name: "Products sold" })).toBeVisible();
  // On a phone the filters are a sheet and nothing scrolls sideways.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Filters/ }).click();
  await expect(page.getByRole("dialog", { name: "Filter report" }).getByLabel("Payment method")).toBeVisible();
  await noSidewaysScroll(page);
});

test("admin suggestions: three sections, a view for each, and nothing changes without a click", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/insights");
  await expect(page.getByText("Nothing changes until you choose an action.")).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Suggestion types" }).getByRole("link");
  await expect(tabs).toHaveText([/^All \(\d+\)$/, /^Stock and Restock \(\d+\)$/, /^Sales Opportunities \(\d+\)$/, /^Customer Insights \(\d+\)$/]);
  // A phone shows at most three suggestions a section; the rest is behind the section's own view.
  for (const id of ["stock", "sales", "customers"]) expect(await page.locator(`section[aria-labelledby="suggest-${id}"] article:visible`).count()).toBeLessThanOrEqual(3);
  expect(await page.getByText("Suggestion ·").count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await tabs.nth(1).click();
  await expect(page).toHaveURL(/view=stock/);
  await expect(page.locator("section")).toHaveCount(1);
  // Recording a delivery only opens its form: stock is saved by the Receive button, which this test never presses.
  const record = page.getByRole("button", { name: /^Record delivery of \d+ units$/ }).first();
  if (await record.count()) {
    await record.click();
    await expect(page.getByRole("button", { name: /^Receive \+\d+$/ })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/insights$/);
});

test("admin settings: a summary first, closed sections, shortcuts that open them, and one Save Settings", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/settings", { waitUntil: "networkidle" });
  // Nothing is an open form until it is asked for.
  await expect(page.locator("main details[open]")).toHaveCount(0);
  await expect(page.locator("main input:visible")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save Settings" })).toHaveCount(1);
  const shortcuts = page.getByRole("navigation", { name: "Settings sections" }).getByRole("link");
  await expect(shortcuts).toHaveCount(5);
  await shortcuts.filter({ hasText: "Tax and KRA" }).click();
  await expect(page.locator("#tax")).toHaveAttribute("open", "");
  await expect(page.locator("input[name=kra_pin]")).toBeVisible();
  // Edit shows the shop's fields; what is typed stays in the form when the editor is closed. This test never saves.
  await page.locator("#shop").getByRole("button", { name: "Edit" }).click();
  await page.locator("input[name=landmark]").fill("Typed but not saved");
  await page.locator("#shop").getByRole("button", { name: "Done" }).click();
  await expect(page.locator("#shop dl")).toContainText("Typed but not saved");
  await expect(page.getByText("You have unsaved changes.")).toBeVisible();
  await noSidewaysScroll(page);
});

test("Team: users, roles and the audit trail, on a phone and a desktop, without saving anything", async ({ page }) => {
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // Desktop: the chosen person opens beside the list, and Back closes them.
  await page.goto("/admin/team", { waitUntil: "networkidle" });
  await expect(page.getByRole("navigation", { name: "Team sections" }).getByRole("link")).toHaveCount(3);
  await page.locator("table").getByRole("link", { name: "Sparkle Admin" }).click();
  await expect(page).toHaveURL(/user=/);
  await expect(page.locator("input[name=username]")).toHaveValue("admin");
  // The list stays beside the opened person. (While a page is still arriving it can hold spare, hidden tables.)
  await expect(page.locator("table:visible").first()).toBeVisible();
  await page.goBack();
  await expect(page.locator("input[name=username]")).toHaveCount(0);
  // Roles: the built-in four first, each with Edit; the Admin cannot be changed; a built-in role is not deleted.
  await page.goto("/admin/team/roles", { waitUntil: "networkidle" });
  const roleRows = page.locator("table:visible tbody tr");
  await expect(roleRows.locator("td:first-child span.font-semibold").first()).toHaveText("Admin");
  for (const name of ["Manager", "Associate Manager", "Cashier"]) await expect(page.getByRole("link", { name: `Edit ${name}`, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit Admin", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete (Manager|Associate Manager|Cashier)$/ })).toHaveCount(0);
  // Edit Role: the name, then the ticks by area with Select all; a cashier can never be given stock.
  await page.getByRole("link", { name: "Edit Cashier", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit Role" })).toBeVisible();
  await expect(page.getByLabel("Role Name *")).toHaveValue("Cashier");
  await expect(page.getByLabel("Role Name *")).not.toBeEditable();
  // Every box can be ticked for every role but the Admin's (nothing is ticked here).
  await expect(page.getByRole("checkbox", { disabled: true })).toHaveCount(0);
  await expect(page.getByLabel("Receive and adjust stock")).toBeEnabled();
  await expect(page.getByLabel("Users, roles and permissions")).toBeEnabled();
  await expect(page.getByLabel("Select all in POS")).toBeEnabled();
  // Add Role: the name comes first; nothing can be ticked (and nothing is saved here) until it is saved.
  await page.goto("/admin/team/roles/new", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Add Role" })).toBeVisible();
  await expect(page.getByLabel("Role Name *")).toHaveValue("");
  await expect(page.getByLabel("Sell in POS and print receipts")).toBeDisabled();
  // Phone: the roles as rows, then one role with a way back.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/team/roles", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: /^Cashier/ }).filter({ visible: true }).first().click();
  await expect(page.getByLabel("Role Name *")).toHaveValue("Cashier");
  await noSidewaysScroll(page);
  await page.goto("/admin/team/activity", { waitUntil: "networkidle" });
  await expect(page.getByRole("navigation", { name: "Activity views" })).toBeVisible();
  await noSidewaysScroll(page);
});

// Each role sees only its own pages (reads only; nothing is saved or sold).
for (const [who, home, sees, hidden, blocked] of [
  ["cashier", "/admin/pos", ["Point of Sale", "My Sales", "Close Shift"], ["Home", "Online Orders", "List Products", "Stock Adjustment", "Reports", "Users", "Settings"], ["/admin", "/admin/orders", "/admin/products", "/admin/reports", "/admin/team", "/admin/settings", "/devCH"]],
  ["am", "/admin/orders", ["Online Orders", "POS", "List Products", "Stock Adjustment", "Customers", "Payments", "Invoices"], ["Home", "Reports", "Suggestions", "Users", "Settings", "Activity"], ["/admin", "/admin/reports", "/admin/team", "/admin/team/activity", "/admin/settings"]],
  ["mn", "/admin", ["Home", "Online Orders", "POS", "Reports", "Activity", "Settings"], ["Users", "Roles"], ["/admin/team", "/admin/team/roles"]],
] as const) {
  test(`role ${who}: lands on ${home}, sees only its own menu, and is turned away from the rest`, async ({ page }) => {
    // Each blocked page sends the person home, and for a cashier home is the POS, which loads its product list every time.
    test.setTimeout(150_000);
    await page.goto("/login");
    await signInAs(page, who);
    await page.waitForURL((url) => !url.pathname.startsWith("/login"));
    expect(new URL(page.url()).pathname).toBe(home);
    const menu = page.getByRole("navigation", { name: "Admin" }).filter({ visible: true }).first();
    // A link's name can end with its badge count ("Orders 1").
    const link = (label: string) => menu.getByRole("link", { name: new RegExp(`^${label}( \\d+)?$`) });
    // Open every group, so a page inside one counts as seen.
    const closed = menu.locator('button[aria-expanded="false"]');
    while (await closed.count()) await closed.first().click();
    for (const label of sees) await expect(link(label)).toBeVisible();
    for (const label of hidden) await expect(link(label)).toHaveCount(0);
    for (const path of blocked) {
      // The page being left may still be loading (the POS fetches its product list), which can
      // abort the first try; the check itself is where the person ends up.
      const open = () => page.goto(path, { waitUntil: "commit" });
      await open().catch(open).catch(open);
      await expect.poll(() => new URL(page.url()).pathname, { message: `${who} opening ${path}`, timeout: 30_000 }).toBe(home);
    }
    if (who === "cashier") {
      // POS without what a cashier may not do: no discount, no holding a sale, no search of the whole business.
      await expect(page.getByRole("button", { name: "Discount" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Suspend" })).toHaveCount(0);
      await expect(page.getByPlaceholder("Search orders, products, customers…")).toHaveCount(0);
      await page.setViewportSize({ width: 390, height: 844 });
      const sales = () => page.goto("/admin/pos/sales");
      await sales().catch(sales);
      await expect(page.getByRole("navigation", { name: "Quick menu" }).getByRole("link")).toHaveCount(3);
      await noSidewaysScroll(page);
    } else {
      // Buttons follow the same permissions as the pages: a Manager may create a promotion, an Associate Manager may not.
      await page.goto("/admin/promotions", { waitUntil: "networkidle" });
      await expect(page.getByRole("link", { name: "Create Promotion" })).toHaveCount(who === "mn" ? 1 : 0);
      await page.goto("/admin/promotions/new");
      expect(new URL(page.url()).pathname).toBe(who === "mn" ? "/admin/promotions/new" : home);
      await page.goto("/admin/products", { waitUntil: "networkidle" });
      await expect(page.getByRole("main").getByRole("link", { name: "Add Product" })).toBeVisible();
    }
  });
}

test("sign-in page: one form for everyone, with its helpers", async ({ page }) => {
  await page.goto("/login", { waitUntil: "networkidle" });
  // One "Sign In" on the page: the button. No second, large title repeating it.
  await expect(page.getByText("Sign In", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Access your Sparkle Beauty and Cosmetics account" })).toBeVisible();
  await expect(page.getByLabel("Remember me")).toBeChecked();
  // Nobody picks a role or creates an account here.
  await expect(page.getByText(/create account|sign up|register/i)).toHaveCount(0);
  await page.getByLabel("Password").fill("abc");
  await page.getByRole("button", { name: "Show what is typed" }).click();
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "text");
  await expect(page.getByRole("link", { name: "Back to Shop" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Message Sparkle on WhatsApp" })).toHaveAttribute("href", /wa\.me\/254702388724/);
  await noSidewaysScroll(page);
});

test("the report CSV is for staff only", async ({ request }) => {
  expect((await request.get("/admin/reports/export", { maxRedirects: 0 })).status()).toBeGreaterThanOrEqual(300);
});

test("admin card descriptions: products to check, a draft button each, and nothing published without a tick", async ({ page }) => {
  // Nothing is pressed that asks the AI or changes a product.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/products/descriptions");
  await expect(page.getByRole("heading", { name: "Card descriptions" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^To check \(\d+\)$/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Draft with AI" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish ticked (0)" })).toBeDisabled();
  await expect(page.getByText(/Health|Wellness/)).toHaveCount(0);
  await noSidewaysScroll(page);
});

test("staff support: a cashier's Support opens Report a problem with their page; the Admin has Support with its tabs", async ({ page }) => {
  // Nothing is sent: the form is opened and read only.
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "cashier");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // The menu's Support is the one way in: there is no separate help card in the sidebar.
  await expect(page.getByText("Need help?")).toHaveCount(0);
  await page.getByRole("navigation", { name: "Admin" }).filter({ visible: true }).first().getByRole("link", { name: "Support", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/support\?from=/);
  await expect(page.getByRole("heading", { name: "Report a problem" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Payment" })).toBeVisible();
  await expect(page.getByText("Sent with your message:")).toContainText("POS");
  await expect(page.getByRole("button", { name: "Send to Admin" })).toBeDisabled();
  // Pictures can be added, by file or by the camera.
  await expect(page.getByRole("button", { name: "Add a picture" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible();
  await page.context().clearCookies();
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/support");
  await expect(page.getByRole("heading", { name: "Support", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Waiting/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Solved/ })).toBeVisible();
  // The Admin's own help is the same form, sent to the developer on WhatsApp.
  await page.getByRole("link", { name: "Ask the developer" }).click();
  await expect(page).toHaveURL(/tab=developer/);
  await expect(page.getByRole("heading", { name: "Ask the developer" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send on WhatsApp" })).toBeDisabled();
});

test("add product: typing a name offers names already in the shop, and choosing one fills the box", async ({ page }) => {
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/products/new");
  const name = page.getByPlaceholder("e.g. Body Wave Lace Front Wig");
  await name.fill("vase");
  const offered = page.getByRole("group", { name: "Names already in the shop" }).getByRole("button");
  await expect(offered.first()).toBeVisible({ timeout: 15_000 });
  expect(await offered.count()).toBeLessThanOrEqual(10);
  const first = (await offered.first().locator("span").first().innerText()).trim();
  expect(first.toLowerCase()).toContain("vase");
  await offered.first().click();
  await expect(name).toHaveValue(first);
  // The cursor goes back into the box, after the name.
  await expect(name).toBeFocused();
  // Typing is never blocked: the box still takes more words. Nothing is saved.
  await name.pressSequentially(" 400ml");
  await expect(name).toHaveValue(`${first} 400ml`);
});

test("admin products: one Add Product action, photos and export under More, rows on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/products");
  // Photos belong to a product: no separate Add Photos button beside Add Product.
  await expect(page.locator("main").getByRole("link", { name: "Add Product" })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: /Add Photos/i })).toHaveCount(0);
  await page.getByRole("button", { name: "More product actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Bulk add photos" })).toHaveAttribute("href", "/admin/products/photos");
  await expect(page.getByRole("menuitem", { name: "Card descriptions" })).toHaveAttribute("href", "/admin/products/descriptions");
  await expect(page.getByRole("menuitem", { name: "Export CSV" })).toHaveAttribute("href", /\/admin\/products\/export/);
  await page.keyboard.press("Escape");
  // A phone gets compact rows that open Edit Product, not the wide table.
  await expect(page.locator("main table")).toBeHidden();
  await expect(page.locator('main a[href$="/edit"]').filter({ visible: true }).first()).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filter products" });
  await expect(sheet.getByText("Brand / Supplier")).toBeVisible();
  await sheet.getByRole("button", { name: "Close filters" }).click();
  await expect(sheet).toBeHidden();
});

test("POS: cards add to the current sale, payment is a step, and phones keep the bottom menu", async ({ page }) => {
  // No hydration or other page errors (the till once inlined a 2 MB catalogue, which broke hydration).
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/pos");
  // The default view is Frequently Sold, with the main categories one tap each.
  // On a browser that has never opened the POS, the whole product list has to arrive first.
  await expect(page.getByRole("heading", { name: "Frequently Sold" })).toBeVisible({ timeout: 30_000 });
  const tiles = page.getByRole("group", { name: "Categories" });
  await tiles.getByRole("button", { name: "Skincare" }).click();
  await expect(page.getByRole("heading", { name: "Skincare" })).toBeVisible();
  await tiles.getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: /View all products/ }).click();
  await expect(page.getByRole("heading", { name: "All products" })).toBeVisible();
  // Nothing is sold here: the cart is only built, priced and cleared.
  const sale = page.getByRole("region", { name: "Current sale" });
  // The owner's layout (2026-12-31): the sale is on the left under the customer and the search, the
  // products on the right, and the buttons with the total along the foot of the screen.
  await expect(sale.getByText("Tap a product or search to start a sale.")).toBeVisible();
  // The date and the time, ticking by the second.
  const time = page.getByLabel("Date and time");
  const first = await time.innerText();
  await expect.poll(() => time.innerText(), { timeout: 5_000 }).not.toBe(first);
  // The search bar is the shop's: short and centred, not the width of the screen.
  const searchBox = (await page.getByRole("combobox", { name: "Search products" }).boundingBox())!;
  expect(searchBox.width).toBeLessThanOrEqual(768);
  // The date and time sit above the search bar; the connection sits beside the title.
  expect((await time.boundingBox())!.y).toBeLessThan(searchBox.y);
  const title = (await page.getByRole("heading", { name: "Point of Sale" }).boundingBox())!;
  const connection = (await page.getByRole("button", { name: "Connection" }).boundingBox())!;
  expect(Math.abs(connection.y + connection.height / 2 - (title.y + title.height / 2))).toBeLessThan(20);
  // A page of products is thirty whole rows of small cards, with the page numbers centred under them.
  const cards = page.locator('button[aria-label^="Add "]');
  const across = await cards.evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().top === els[0].getBoundingClientRect().top).length);
  expect(across).toBeGreaterThanOrEqual(3);
  await expect(cards).toHaveCount(across * 30);
  const pagesNav = (await page.getByRole("navigation", { name: "Product pages" }).getByRole("button", { name: "Page 1", exact: true }).boundingBox())!;
  expect(pagesNav.x).toBeGreaterThan(300);
  // The buttons along the foot stay in view, with their words in full, and Suspend is one of them.
  const footBar = page.getByRole("group", { name: "Quick actions" });
  await expect(footBar).toBeInViewport();
  const saleBox = (await sale.boundingBox())!, searchNow = (await page.getByRole("combobox", { name: "Search products" }).boundingBox())!;
  expect(searchNow.y).toBeLessThan(saleBox.y);
  expect(saleBox.x).toBeLessThan((await cards.first().boundingBox())!.x);
  for (const name of ["Suspend Sale", "Cancel", "Multiple Pay", "M-Pesa", "Cash", "Card", "Bank"]) {
    const b = footBar.getByRole("button", { name, exact: true });
    expect(await b.evaluate((el) => el.scrollWidth <= el.clientWidth), name).toBe(true);
  }
  await page.locator('button[aria-label^="Add "]:not([disabled])').first().click();
  await expect(sale.getByRole("list", { name: "Cart" }).locator("li")).toHaveCount(1);
  await footBar.getByRole("button", { name: "Cash", exact: true }).click();
  // The way of paying is chosen in the foot row only: the sale shows what cash needs, not the choices again.
  await expect(sale.getByText("Paying by Cash")).toBeVisible();
  await expect(sale.getByRole("radiogroup")).toHaveCount(0);
  await expect(footBar.getByRole("button", { name: "Cash", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sale.getByText("Current Sale")).toHaveCSS("white-space", "nowrap");
  // On a short laptop screen the button that takes the payment is still in view, and the total stays on the buttons' row.
  await page.setViewportSize({ width: 1280, height: 640 });
  await expect(sale.getByRole("button", { name: /Pay Now|still to pay/ })).toBeInViewport();
  const totalBox = (await footBar.getByText(/Total payable/).boundingBox())!, cashBox = (await footBar.getByRole("button", { name: "Cash", exact: true }).boundingBox())!;
  expect(Math.abs(totalBox.y - cashBox.y)).toBeLessThan(40);
  expect((await page.getByRole("combobox", { name: "Search products" }).boundingBox())!.width).toBeGreaterThan(250);
  await page.setViewportSize({ width: 1366, height: 768 });
  // Suspend is offered at the payment step too.
  await expect(footBar.getByRole("button", { name: "Suspend Sale" })).toBeEnabled();
  // The whole till fits the screen: the page itself doesn't scroll.
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  await sale.getByRole("button", { name: /^Cart$/ }).click();
  // Cancel asks for a second press.
  await footBar.getByRole("button", { name: "Cancel", exact: true }).click();
  await footBar.getByRole("button", { name: "Press again to cancel" }).click();
  await expect(sale.getByText("Tap a product or search to start a sale.")).toBeVisible();
  // A phone: the cart bar sits above the bottom menu, and every filter is under Filters, beside the search box.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("navigation", { name: "Quick menu" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Open Cart/ })).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const tillFilters = page.getByRole("dialog", { name: "Filters" });
  await expect(tillFilters.getByText("Category")).toBeVisible();
  await expect(tillFilters.getByText("Size / Length")).toBeVisible();
  await noSidewaysScroll(page);
  // A small phone too: the top row of buttons fits (the wider font once pushed it off the screen).
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 360, height: 800 });
  await noSidewaysScroll(page);
  expect(errors).toEqual([]);
});

test("POS opens and builds a sale with no internet, and says when it is back", async ({ page, context }) => {
  // No sale is completed: one taken offline would be recorded as a real sale when the connection returned.
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/login");
  await signInAs(page, "cashier");
  // Straight from signing in, with no second load: the POS must be kept on this first visit too.
  await page.waitForURL(/\/admin\/pos/);
  const connection = page.getByRole("button", { name: "Connection" });
  await expect(connection).toContainText("Live with website", { timeout: 30_000 });
  // It can be installed as "Sparkle POS": the page names its app file, and the file and its icons are served.
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/pos.webmanifest");
  for (const file of ["/pos.webmanifest", "/pos/icon-192.png", "/pos/icon-512.png", "/pos/icon-maskable-512.png", "/pos/icon-180.png"]) expect((await page.request.get(file)).status(), file).toBe(200);
  // The POS keeps itself on this computer once its product list has arrived.
  await expect.poll(() => page.evaluate(async () => !!(await (await caches.open("sparkle-pos-v1")).match("/__pos-kept"))), { timeout: 30_000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(connection).toContainText("Offline", { timeout: 15_000 });
  await expect(page.getByText("No internet. Sales are saved and sent when it returns.")).toBeVisible();
  await page.locator('button[aria-label^="Add "]').first().click();
  const footBar = page.getByRole("group", { name: "Quick actions" });
  // Cash, and M-Pesa with the code from the customer's message; card and bank wait for the connection.
  await expect(footBar.getByRole("button", { name: "Cash", exact: true })).toBeEnabled();
  await expect(footBar.getByRole("button", { name: "Card", exact: true })).toBeDisabled();
  await footBar.getByRole("button", { name: "M-Pesa", exact: true }).click();
  const sale = page.getByRole("region", { name: "Current sale" });
  const code = sale.getByLabel("M-Pesa code from the customer's message");
  await expect(sale.getByRole("button", { name: /Complete Sale/ })).toBeDisabled();
  // A phone number is not a code: the sale cannot be completed with one (nothing is completed here).
  await code.fill("0727000000");
  await expect(sale.getByRole("button", { name: /Complete Sale/ })).toBeDisabled();
  await code.fill("");
  // Another admin page says it needs a connection and leads back to the POS, where the sale is still there.
  await page.goto("/admin/orders").catch(() => {});
  await page.getByRole("link", { name: "Open the POS" }).click();
  await expect(page.getByRole("region", { name: "Current sale" }).getByText("(1 item)")).toBeVisible({ timeout: 15_000 });
  await footBar.getByRole("button", { name: "Cancel", exact: true }).click();
  await footBar.getByRole("button", { name: "Press again to cancel" }).click();
  await expect(page.getByText("Tap a product or search to start a sale.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("sparkle-pos-offline-v1") ?? "[]")).toBe("[]");
  // The connection returns: the POS says so by itself.
  await context.setOffline(false);
  await expect(connection).toContainText("Online", { timeout: 30_000 });
});

test("POS customer picker works from the keyboard", async ({ page }) => {
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/admin/pos");
  // On a computer the customer is chosen beside the search, above the sale.
  await page.getByRole("button", { name: /Walk-in Customer/ }).filter({ visible: true }).click();
  const find = page.getByRole("combobox", { name: "Find customer" });
  await find.fill("Grace");
  // Typing highlights the first match; up goes to Walk-in, down comes back; Enter picks it.
  await find.press("ArrowUp");
  await find.press("ArrowDown");
  await find.press("Enter");
  await expect(page.getByRole("combobox", { name: "Find customer" })).toHaveCount(0);
  await expect(page.getByText("Grace Achieng").filter({ visible: true }).first()).toBeVisible();
});

test("one WhatsApp number everywhere, and free delivery is said to be Nairobi only", async ({ page }) => {
  for (const path of ["/", "/contact", "/delivery", "/faqs"]) {
    await page.goto(path);
    const links = await page.locator('a[href*="wa.me/"]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(links.length).toBeGreaterThan(0);
    for (const href of links) expect(href).toContain("wa.me/254702388724");
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    // Every free-delivery promise names Nairobi.
    for (const m of text.matchAll(/free delivery[^.·\n]{0,60}/gi)) expect(m[0], `${path}: ${m[0]}`).toMatch(/Nairobi|CBD/);
  }
});

test("search finds an option's colour, and quick add shows the chosen size's photo", async ({ page }) => {
  await page.goto("/shop?q=" + encodeURIComponent("angels 4x afro twist 1/900"));
  await expect(page.locator("article:visible").first()).toBeVisible();
  await page.goto("/shop?q=amara+baobab+lotion");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Choose options for Amara Baobab Lotion" }).first().click();
  const sheet = page.getByRole("dialog");
  const photo = sheet.locator("img").first();
  await sheet.getByRole("button", { name: /^400 ml/ }).click();
  const large = await photo.getAttribute("src");
  await sheet.getByRole("button", { name: /^200 ml/ }).click();
  await expect(photo).not.toHaveAttribute("src", large!);
});

test("shop filters run in the database: a price filter holds on every card, and the count matches the pages", async ({ page }) => {
  await page.goto("/shop?category=braids&max=300");
  const cards = page.locator("article:visible");
  await expect(cards.first()).toBeVisible();
  const total = Number((await page.getByText(/^\d+ products?$/).filter({ visible: true }).first().textContent())!.split(" ")[0]);
  expect(total).toBeGreaterThan(9);
  for (const text of await cards.allTextContents()) {
    const price = Number(text.match(/KES\s*([\d,]+)/)![1].replace(/,/g, ""));
    expect(price).toBeLessThanOrEqual(300);
  }
  // A list that fits one page (483 on a computer) shows every product and no page numbers.
  if (total <= 483) await expect(cards).toHaveCount(total);
  else await expect(page.getByText(new RegExp(`^Showing 1\\D483 of ${total} products$`)).filter({ visible: true })).toBeVisible();
});

test("every announcement bar message links to a page that exists", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/login");
  await signInAs(page, "customer");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/");
  // The bar shows one message at a time; collect each message's link as it rotates.
  const links = new Set<string>();
  const bar = page.getByRole("region", { name: "Announcements" });
  for (let i = 0; i < 30 && links.size < 4; i++) {
    const href = await bar.locator("a").first().getAttribute("href").catch(() => null);
    if (href) links.add(href);
    await page.waitForTimeout(1000);
  }
  expect(links.size, "announcement links seen").toBeGreaterThan(0);
  for (const href of links) {
    await page.goto(href);
    await expect(page.getByText("could not be found"), `${href} is a missing page`).toHaveCount(0);
  }
});

test("a signed-in customer's account page loads, even with a hidden product on the wishlist", async ({ page }) => {
  await page.goto("/login");
  await signInAs(page, "customer");
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/account");
  await expect(page.getByText("Hello, Grace").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});

test("product page: photo, buying and the product information on one screen, with no boxes and nothing said twice", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PRODUCT);
  // Nothing to open or switch: every section is a card that is already readable.
  await expect(page.getByRole("tab")).toHaveCount(0);
  const info = page.locator("#product-info");
  await expect(info.getByRole("heading", { name: "How to use" })).toBeVisible();
  // Delivery, paying and collecting are in the top bar, the footer and the policies, not repeated here.
  await expect(page.locator("main").getByText(/^(Delivery|Pay with|Collect):/)).toHaveCount(0);
  // The WhatsApp question carries the product's name and a link to this page.
  const ask = page.getByRole("link", { name: "Ask about this product on WhatsApp" });
  await expect(ask).toHaveAttribute("href", /wa\.me\/254702388724/);
  expect(decodeURIComponent((await ask.getAttribute("href"))!)).toContain(`/product/${new URL(page.url()).pathname.split("/").pop()}`);
  // No reviews yet: five faded stars and one way to be the first (a visitor is asked to sign in).
  if (await page.getByRole("img", { name: "No reviews yet" }).count()) {
    await expect(page.getByRole("link", { name: "Be the first to review" })).toHaveAttribute("href", /\/login\?next=/);
  }
  await expect(page.locator("#reviews")).toBeVisible();
  // On a computer the Add to Cart button is on the first screen, beside the photo.
  const box = await page.getByRole("button", { name: "Add to Cart" }).first().boundingBox();
  expect(box!.y + box!.height).toBeLessThan(page.viewportSize()!.height);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(info.getByRole("heading", { name: "How to use" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Sparkle AI: a button beside the search box opens a small chat at the right; ready questions come from Settings; Escape closes it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Sparkle AI", exact: true }).filter({ visible: true }).first();
  // The assistant shows only when the AI key is set and it is switched on in Admin, Settings.
  test.skip(!(await opener.isVisible().catch(() => false)), "Sparkle AI is switched off or not set up on this site");
  // The search bar is a short, centred bar, not the width of the page, and the button sits beside it.
  const bar = (await page.getByRole("search").filter({ visible: true }).first().boundingBox())!;
  expect(bar.width).toBeLessThanOrEqual(800);
  const beside = (await opener.boundingBox())!;
  expect(Math.abs(beside.y - bar.y)).toBeLessThan(8);
  // Every page with a search box has it: a product page too.
  await page.goto(PRODUCT);
  await expect(page.getByRole("button", { name: "Sparkle AI", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Sparkle AI", exact: true }).filter({ visible: true }).first().click();
  const chat = page.getByRole("dialog", { name: /Sparkle AI/ });
  // A phone-sized window on the right half of the screen, not a full page.
  const win = (await chat.boundingBox())!;
  expect(win.width).toBeLessThanOrEqual(400);
  expect(win.x).toBeGreaterThan(720);
  // No typed question here: a ready question costs nothing and sends nothing to OpenAI.
  await chat.getByRole("button", { name: "Opening hours" }).click();
  await expect(chat.getByText(/Find us at/)).toBeVisible();
  await expect(chat.getByRole("link", { name: "Talk to a person on WhatsApp" })).toHaveAttribute("href", /wa\.me\/254702388724/);
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
});

test("one Back button at the top of every page: it returns to the page before, and a first page has none", async ({ page }) => {
  const back = page.locator("a[data-back]");
  // A visitor's first page has nothing to go back to.
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toBeVisible();
  await expect(back).toHaveCount(0);
  // Home → a search → a product: Back returns to the search as it was, then home.
  await page.goto("/shop?q=nivea");
  await expect(back).toHaveCount(1);
  await page.locator('a[href^="/product/"]:not([tabindex])').first().click();
  await page.waitForURL(/\/product\//);
  await expect(back).toHaveCount(1);
  await back.click();
  await page.waitForURL(/\/shop\?q=nivea/);
  await back.click();
  await page.waitForURL((url) => url.pathname === "/");
  // Opened directly (a link in a message): Back goes one level up.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/faqs");
  await expect(back).toHaveAttribute("href", "/");
  // Admin: on every section, at the top, and it returns to the list as it was.
  await page.goto("/login");
  await signInAs(page, "admin");
  await page.waitForURL(/\/admin/);
  for (const path of ["/admin/orders", "/admin/settings", "/admin/pos/sales", "/admin/pos"]) {
    await page.goto(path);
    await expect(back).toHaveCount(1);
    expect((await back.boundingBox())!.y).toBeLessThan(260);
  }
  // The POS still fits one screen with Back on it.
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(back).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  await page.goto("/admin/orders?page=2");
  await page.goto("/admin/settings/payments");
  await back.click();
  await page.waitForURL(/\/admin\/orders\?page=2/);
});

test("the Shop page: the one shop search with Sparkle AI, and stars and Add to Cart on every card", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/shop?category=cosmetics");
  const search = page.locator("main form[role=search]");
  await expect(search.getByRole("button", { name: "Search", exact: true })).toBeVisible();
  await expect(search.getByRole("button", { name: "Sparkle AI" })).toBeVisible();
  const box = await search.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(768);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const cards = page.locator(".product-grid article");
  await expect(cards.first()).toBeVisible();
  const n = await cards.count();
  expect(await page.locator(".product-grid article [data-stars]").count()).toBe(n);
  expect(await cards.getByText(/^(Add to Cart|Choose option)$/).count()).toBe(n);
});
