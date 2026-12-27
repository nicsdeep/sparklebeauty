import type { Page } from "@playwright/test";

/**
 * Signs in on /login (the page must already be open) through the real form, as a person does.
 * The password of the test accounts is the DEMO_PASSWORD secret (GitHub Actions, or your shell);
 * it is never in the repository. There is no sign-in without it.
 */
export async function signInAs(page: Page, who: "admin" | "mn" | "am" | "cashier" | "customer") {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error("Set DEMO_PASSWORD to run tests that sign in.");
  await page.getByLabel("Username or email").fill(who === "customer" ? "grace.achieng@example.com" : who);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  // Say why, rather than timing out later: the secret and the account's password must be the same.
  await page.waitForURL((url) => !url.pathname.startsWith("/login") || url.searchParams.has("error"));
  if (new URL(page.url()).searchParams.has("error")) throw new Error(`Sign-in as ${who} was refused: DEMO_PASSWORD does not match that account's password.`);
}
