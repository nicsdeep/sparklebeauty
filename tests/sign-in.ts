import type { Page } from "@playwright/test";

/**
 * Signs in on /login (the page must already be open). With DEMO_PASSWORD set (a GitHub secret in
 * CI) it uses the real form, as a person does; without it, the temporary one-click demo button.
 */
export async function signInAs(page: Page, who: "admin" | "customer") {
  const password = process.env.DEMO_PASSWORD;
  if (!password) {
    await page.getByText(who === "admin" ? "Sparkle Admin" : "Shop as Grace Achieng", { exact: who === "admin" }).click();
    return;
  }
  await page.getByLabel("Username or email").fill(who === "admin" ? "admin" : "grace.achieng@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  // Say why, rather than timing out later: the secret and the account's password must be the same.
  await page.waitForURL((url) => !url.pathname.startsWith("/login") || url.searchParams.has("error"));
  if (new URL(page.url()).searchParams.has("error")) throw new Error(`Sign-in as ${who} was refused: DEMO_PASSWORD does not match that account's password.`);
}
