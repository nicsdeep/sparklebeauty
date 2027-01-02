/**
 * What the signed-in team member may do: the keys of `permissions` that `has_permission()` allows
 * them, as `my_permissions()` returns it. The database decides; this file only maps pages to keys
 * so the menu, the middleware and the landing page agree. Deny by default: a page not listed here
 * is for the Admin only.
 */
export type Perms = Record<string, true>;

// Most specific first. Any one of the keys opens the page.
const ROUTES: [string, string[]][] = [
  ["/admin/team/activity", ["settings.audit"]],
  ["/admin/team", ["settings.users"]],
  ["/admin/pos/suspended", ["pos.suspend"]],
  ["/admin/pos/close", ["pos.close_till"]],
  ["/admin/pos", ["pos.sell"]],
  ["/admin/orders", ["orders.view"]],
  ["/admin/products/new", ["products.edit"]],
  ["/admin/products/photos", ["products.edit"]],
  ["/admin/products/descriptions", ["products.edit"]],
  ["/admin/products", ["products.view"]],
  ["/admin/categories", ["products.view"]],
  ["/admin/inventory", ["inventory.view"]],
  ["/admin/customers/new", ["customers.lookup", "customers.manage"]],
  ["/admin/customers", ["customers.view"]],
  ["/admin/wholesale", ["wholesale.view"]],
  ["/admin/promotions/new", ["promotions.manage"]],
  ["/admin/promotions", ["promotions.view"]],
  ["/admin/payments", ["payments.view"]],
  ["/admin/reports", ["reports.view"]],
  ["/admin/retail", ["reports.view"]],
  ["/admin/insights", ["reports.view"]],
  ["/admin/invoices", ["invoices.view"]],
  ["/admin/settings/payments", ["settings.mpesa"]],
  ["/admin/settings", ["settings.content", "settings.shop"]],
  ["/admin/support", ["support.ask", "support.answer"]],
  ["/admin/search", ["orders.view", "products.view", "customers.view"]],
  ["/devCH", ["reports.view"]],
];

/** Whether these permissions open this page. */
export function allowedPath(path: string, perms: Perms): boolean {
  if (path === "/admin") return !!perms["reports.view"];
  const route = ROUTES.find(([p]) => path === p || path.startsWith(`${p}/`));
  return (route ? route[1] : ["settings.users"]).some((k) => perms[k]);
}

/** Where a person starts after signing in: the first of these they may open. Null for a customer. */
export function homeFor(perms: Perms): string | null {
  return ["/admin", "/admin/orders", "/admin/pos", "/admin/products", "/admin/inventory", "/admin/customers", "/admin/payments", "/admin/invoices"].find((p) => allowedPath(p, perms)) ?? null;
}
