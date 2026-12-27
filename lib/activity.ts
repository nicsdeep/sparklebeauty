import { kes } from "@/lib/format";

/** One line of the staff audit trail (`activity_log`), put into plain words for the Activity page. */
export type ActivityRow = {
  id: string; action: string; entity_type: string | null; entity_id: string | null; created_at: string;
  details: Record<string, unknown> | null; actor: { full_name: string | null } | null;
};

export type ActivityGroup = "orders" | "money" | "stock" | "people";

/** The views of the Activity page and the actions each one holds (by the part before the dot). */
export const ACTIVITY_GROUPS: { key: ActivityGroup; label: string; prefixes: string[] }[] = [
  { key: "orders", label: "Orders", prefixes: ["order", "return", "pos"] },
  { key: "money", label: "Money", prefixes: ["payment", "payments", "till"] },
  { key: "stock", label: "Products and Stock", prefixes: ["product", "inventory"] },
  { key: "people", label: "People and Settings", prefixes: ["user", "customer", "settings", "demo"] },
];

const ORDER_STEP: Record<string, string> = {
  confirmed: "Confirmed order", paid: "Marked as paid order", processing: "Started preparing order", packed: "Packed order",
  dispatched: "Dispatched order", delivered: "Recorded delivery of order", completed: "Completed order",
};
const words = (s: string) => s.replace(/[._]/g, " ");
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** What happened, an optional second line of detail, and where to look at it. */
export function describeActivity(r: ActivityRow): { text: string; note: string | null; href: string | null; tone: "neutral" | "rose" | "amber" | "mint" } {
  const d = r.details ?? {};
  const order = str(d.order_number);
  const orderHref = r.entity_type === "order" && r.entity_id ? `/admin/orders/${r.entity_id}` : null;
  const [area, verb = ""] = r.action.split(".");
  if (area === "order" && verb === "cancelled") return { text: `Cancelled order ${order ?? ""}`, note: str(d.reason), href: orderHref, tone: "rose" };
  if (area === "order" && verb === "refunded")
    return { text: `Refunded ${kes(Number(d.amount) || 0)} on order ${order ?? ""}`, note: [str(d.method) && words(String(d.method)), str(d.reference), str(d.reason), str(d.credit_note)].filter(Boolean).join(" · ") || null, href: orderHref, tone: "rose" };
  if (area === "order") return { text: `${ORDER_STEP[verb] ?? `Order ${words(verb)}:`} ${order ?? ""}`, note: null, href: orderHref, tone: "neutral" };
  if (area === "return") return { text: `Return ${words(verb)} on order ${order ?? ""}`, note: str(d.note) ?? str(d.reason), href: orderHref, tone: verb === "declined" ? "rose" : "amber" };
  if (r.action === "pos.sale") return { text: `Till sale ${order ?? ""} for ${kes(Number(d.total) || 0)}`, note: d.offline ? "Made offline" : null, href: orderHref, tone: "mint" };
  if (r.action === "till.closed") {
    const diff = (Number(d.counted) || 0) - (Number(d.expected) || 0);
    return { text: `Closed the till: counted ${kes(Number(d.counted) || 0)}, expected ${kes(Number(d.expected) || 0)}`,
      note: [diff === 0 ? "Matched" : `${diff < 0 ? "Short" : "Over"} by ${kes(Math.abs(diff))}`, str(d.note)].filter(Boolean).join(" · "), href: "/admin/pos/close", tone: diff === 0 ? "mint" : "rose" };
  }
  if (r.action === "payment.linked") return { text: "Linked an M-Pesa payment to an order", note: order, href: "/admin/payments", tone: "neutral" };
  if (r.action === "payment.resolved") return { text: "Noted how an unmatched M-Pesa payment was settled", note: str(d.note), href: "/admin/payments", tone: "neutral" };
  if (area === "payments") return { text: verb.endsWith("on") ? "Switched M-Pesa to live" : "Switched M-Pesa to test", note: null, href: "/admin/payments", tone: "amber" };
  if (r.action === "inventory.adjust") return { text: `Adjusted stock by ${Number(d.delta) > 0 ? "+" : ""}${Number(d.delta) || 0}`, note: str(d.reason), href: "/admin/inventory", tone: "amber" };
  if (area === "product") return { text: `${verb === "created" ? "Added" : "Edited"} product ${str(d.name) ?? ""}`, note: null, href: r.entity_id ? `/admin/products/${r.entity_id}` : null, tone: "neutral" };
  if (r.action === "customer.created") return { text: `Added customer ${str(d.name) ?? ""}`, note: d.wholesale ? "Wholesale" : null, href: r.entity_id ? `/admin/customers/${r.entity_id}` : null, tone: "neutral" };
  if (r.action === "customer.login_set") return { text: "Set a customer's sign-in", note: null, href: r.entity_id ? `/admin/customers/${r.entity_id}` : null, tone: "amber" };
  if (area === "user") return { text: verb === "saved" ? "Saved a staff user" : verb === "activated" ? "Reactivated a staff user" : "Deactivated a staff user",
    note: [str(d.name) ?? str(d.email), str(d.role)].filter(Boolean).join(" · ") || null, href: "/admin/settings#users", tone: verb === "deactivated" ? "rose" : "amber" };
  if (r.action === "settings.updated") return { text: "Changed the shop settings", note: Array.isArray(d.changed) ? d.changed.map((c) => words(String(c))).join(", ") : null, href: "/admin/settings", tone: "amber" };
  return { text: words(r.action), note: null, href: null, tone: "neutral" };
}
