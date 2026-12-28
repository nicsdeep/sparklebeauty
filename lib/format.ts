import type { StoreSettings } from "@/lib/store-types";

export type Tone = "mint" | "amber" | "rose" | "info" | "teal" | "neutral" | "brand";

export type OrderStatus =
  | "pending" | "confirmed" | "paid" | "processing" | "packed" | "dispatched" | "delivered" | "completed"
  | "cancelled" | "refunded" | "ready_for_delivery" | "out_for_delivery";

export type PaymentMethod = "mpesa" | "cash" | "card" | "bank_transfer" | "other";

const TZ = "Africa/Nairobi";

/** KES amount; cents are shown only when there are any (VAT can add them). */
export const kes = (n: number | string | null | undefined) => {
  const v = Math.round(Number(n ?? 0) * 100) / 100;
  return "KES " + v.toLocaleString("en-KE", Number.isInteger(v) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/** How far a price is below its previous price, as a whole percent (20 for "-20%"); null when it isn't lower. */
export const discountPercent = (price: number, compareAt: number | null | undefined) => {
  if (!compareAt || compareAt <= price) return null;
  return Math.round((1 - price / compareAt) * 100) || null;
};

export const formatDate = (d: string | Date) =>
  new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });

export const formatDateTime = (d: string | Date) =>
  new Date(d).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });

/** Full date and time with the year, for documents such as tax invoices. */
export const formatDateTimeFull = (d: string | Date) =>
  new Date(d).toLocaleString("en-KE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ });

/** Start of today in Nairobi, as an ISO string, for "today" queries. */
export function startOfTodayNairobi() {
  const now = new Date();
  const ymd = now.toLocaleDateString("en-CA", { timeZone: TZ });
  return new Date(`${ymd}T00:00:00+03:00`).toISOString();
}

export const ORDER_FLOW: OrderStatus[] = ["pending", "confirmed", "paid", "processing", "packed", "dispatched", "delivered", "completed"];

export const STATUS_META: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending: { label: "To prepare", tone: "amber" },
  confirmed: { label: "Confirmed", tone: "info" },
  paid: { label: "Paid", tone: "info" },
  processing: { label: "Being prepared", tone: "info" },
  packed: { label: "Packed", tone: "info" },
  dispatched: { label: "On the way", tone: "info" },
  delivered: { label: "Delivered", tone: "teal" },
  completed: { label: "Completed", tone: "teal" },
  cancelled: { label: "Cancelled", tone: "rose" },
  refunded: { label: "Refunded", tone: "rose" },
  ready_for_delivery: { label: "Ready to send", tone: "info" },
  out_for_delivery: { label: "On the way", tone: "info" },
};

/**
 * The short note beside an order's payment in the team's lists: what the shop still has to do.
 * Nothing for a finished order, so most rows show the payment alone.
 */
export function stageNote(status: OrderStatus): string | null {
  if (status === "completed" || status === "refunded") return null;
  return status === "paid" ? STATUS_META.pending.label : STATUS_META[status]?.label ?? status;
}

/** Button label for moving an order to its next lifecycle step (see nextAction). */
const NEXT_ACTION: Partial<Record<OrderStatus, string>> = {
  pending: "Confirm Order",
  confirmed: "Mark as Paid",
  paid: "Start Processing",
  processing: "Mark as Packed",
  packed: "Dispatch Order",
  dispatched: "Mark as Delivered",
  delivered: "Complete Order",
};

/**
 * The button for an order's next step. An order paid at checkout skips "Confirm Order" and
 * "Mark as Paid" (advance_order() does the same), so its first step is "Start Processing".
 */
export function nextAction(status: OrderStatus, paid: boolean): string | undefined {
  if (paid && (status === "pending" || status === "confirmed")) return NEXT_ACTION.paid;
  return NEXT_ACTION[status];
}

export type Channel = "online" | "pos" | "wholesale";

/** Where a sale came from: the website, the shop till, or a wholesale account (any device). */
export const CHANNEL_META: Record<Channel, { label: string; tone: Tone }> = {
  online: { label: "Online", tone: "info" },
  pos: { label: "POS", tone: "brand" },
  wholesale: { label: "Wholesale", tone: "teal" },
};
export const channelMeta = (c: string) => CHANNEL_META[c as Channel] ?? { label: c, tone: "neutral" as Tone };

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  mpesa: "M-Pesa",
  cash: "Cash",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
};

export type ReturnStatus = "requested" | "approved" | "declined" | "refunded";
export type ReturnRequestRow = { id: string; status: ReturnStatus; reason: string; staff_note: string | null; created_at: string; items: { order_item_id: string; product_name: string; quantity: number }[] };
/** A customer's return request (public.return_requests). */
export const RETURN_STATUS_META: Record<ReturnStatus, { label: string; tone: Tone }> = {
  requested: { label: "Return requested", tone: "amber" },
  approved: { label: "Return approved", tone: "info" },
  declined: { label: "Return declined", tone: "rose" },
  refunded: { label: "Returned and refunded", tone: "teal" },
};

export const PAYMENT_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "teal" },
  pending: { label: "Awaiting payment", tone: "amber" },
  failed: { label: "Failed", tone: "rose" },
  refunded: { label: "Refunded", tone: "rose" },
  partially_refunded: { label: "Part refunded", tone: "rose" },
};

/** "0712 345 678" -> "0712 XXX XXX" */
export function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 4 ? `${digits.slice(0, 4)} XXX XXX` : phone;
}

export type DeliveryRules = Pick<StoreSettings, "delivery_fee_nairobi" | "free_delivery_threshold" | "free_delivery_areas">;

/**
 * A Nairobi address. The county (picked at checkout) decides; the town counts only when there is
 * no county (older saved addresses), so "Westlands, Nairobi" is Nairobi and "Nairobi, Uasin Gishu"
 * (a town left at its default) is not. Mirrors public.in_nairobi().
 */
export function inNairobi(address: { city?: string; county?: string }) {
  const county = address.county?.trim().toLowerCase();
  return county ? county === "nairobi" : address.city?.trim().toLowerCase() === "nairobi";
}

/**
 * Mirrors public.delivery_fee(), which sets the real fee when the order is placed. Within Nairobi
 * the shop delivers by bike: the Nairobi fee, free over the threshold or to a free area. The rest
 * of Kenya goes by the customer's preferred courier at the courier's charges, so the shop adds 0.
 */
export function deliveryFee(
  method: "delivery" | "pickup",
  address: { city?: string; county?: string; address_line1?: string; address_line2?: string },
  amountAfterDiscount: number,
  rules: DeliveryRules,
) {
  if (method === "pickup" || amountAfterDiscount === 0) return 0;
  if (!inNairobi(address)) return 0;
  if (amountAfterDiscount >= rules.free_delivery_threshold) return 0;
  const where = [address.address_line1, address.address_line2, address.city].filter(Boolean).join(" ").toLowerCase();
  if (rules.free_delivery_areas.some((a) => a.trim() && where.includes(a.trim().toLowerCase()))) return 0;
  return rules.delivery_fee_nairobi;
}
/** The delivery line of a cart, checkout or order: the fee, "Courier's charges" outside Nairobi, or "Free". */
export function deliveryLabel(method: string | null | undefined, address: { city?: string; county?: string } | null | undefined, fee: number) {
  if (fee > 0) return kes(fee);
  return method === "delivery" && address && !inNairobi(address) ? "Courier's charges" : "Free";
}

