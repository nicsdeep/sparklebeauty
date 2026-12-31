/**
 * The developer's WhatsApp (Nicholas), for the Admin's "Contact support" in the staff menu only.
 * Customers never see it: every customer-facing link uses the shop's own number
 * (`store_settings.whatsapp_number`, AGENTS §10 rule 6).
 */
export const DEVELOPER_WHATSAPP = "0727939626";

/** What a problem is about (`support_requests.topic`). */
export const SUPPORT_TOPICS = [["payment", "Payment"], ["product", "A product or price"], ["screen", "The screen or printer"], ["other", "Something else"]] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number][0];
export const topicLabel = (topic: string) => SUPPORT_TOPICS.find(([k]) => k === topic)?.[1] ?? "Something else";

// Most specific first.
const PAGES: [string, string][] = [
  ["/admin/pos/suspended", "Suspended Sales"], ["/admin/pos/sales", "POS sales"], ["/admin/pos/close", "Close Shift"], ["/admin/pos", "POS"],
  ["/admin/orders", "Orders"], ["/admin/products", "Products"], ["/admin/inventory", "Inventory"], ["/admin/customers", "Customers"],
  ["/admin/wholesale", "Wholesale"], ["/admin/promotions", "Promotions"], ["/admin/payments", "Payments"], ["/admin/reports", "Reports"],
  ["/admin/invoices", "Invoices"], ["/admin/insights", "Suggestions"], ["/admin/settings", "Settings"], ["/admin/team", "Team"], ["/admin", "Dashboard"],
];
/** The screen a person was on, in the menu's words (`support_requests.page` holds the address). */
export const pageName = (path: string | null) => (path ? PAGES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? path : "Not recorded");
