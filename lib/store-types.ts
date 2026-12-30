// Store settings types and link helpers, safe to import from client components.

export type StorePhone = { label: string; number: string };

export type StoreSettings = {
  name: string;
  address: string;
  landmark: string | null;
  hours: string;
  phones: StorePhone[];
  /** The shop's one WhatsApp number, used by every WhatsApp link customers see (and admin support). */
  whatsapp_number: string | null;
  email: string | null;
  map_embed_url: string | null;
  directions_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  tiktok_url: string | null;
  youtube_url: string | null;
  delivery_fee_nairobi: number;
  free_delivery_threshold: number;
  free_delivery_areas: string[];
  /** Shop's KRA PIN, printed on tax invoices. */
  kra_pin: string | null;
  /** VAT registered: the VAT inside each (VAT-inclusive) price is shown on receipts and invoices. */
  vat_registered: boolean;
  /** Real M-Pesa (Daraja) at checkout; false keeps simulated payments. Switched in Admin → Payments. */
  mpesa_live: boolean;
  /** The database opens the site every 5 minutes so its server never goes to sleep. */
  keep_awake: boolean;
};

const ksh = (n: number) => "KES " + Math.round(n).toLocaleString("en-KE");

type DeliveryWording = Pick<StoreSettings, "delivery_fee_nairobi" | "free_delivery_threshold" | "free_delivery_areas">;

/**
 * The delivery promise, the same everywhere (banner, home, product, cart, footer, policy pages):
 * "Free delivery over KES 10,000 within Nairobi · Countrywide delivery available".
 * Free delivery is for Nairobi only (public.delivery_fee()); the rest of Kenya goes by courier.
 */
export function deliveryPromise(s: Pick<StoreSettings, "free_delivery_threshold">) {
  return `Free delivery over ${ksh(s.free_delivery_threshold)} within Nairobi · Countrywide delivery available`;
}

/** The fees: "Nairobi KES 300 by bike, free over KES 10,000 · rest of Kenya by your preferred courier, at its charges · free to CBD (Nairobi)" */
export function deliverySummary(s: DeliveryWording) {
  const parts = [
    s.delivery_fee_nairobi ? `Nairobi ${ksh(s.delivery_fee_nairobi)} by bike, free over ${ksh(s.free_delivery_threshold)}` : "Nairobi free by bike",
    "rest of Kenya by your preferred courier, at its charges",
  ];
  const areas = s.free_delivery_areas.filter((a) => a.trim());
  if (areas.length) parts.push(`free to ${areas.join(", ")} (Nairobi)`);
  return parts.join(" · ");
}

/** Outside Nairobi: said at checkout, on the delivery pages and in the FAQ. */
export const COURIER_NOTE = "Outside Nairobi we send your order with your preferred courier. The courier's charges apply and are not included in your order total.";

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** wa.me link; accepts 07xx…, 2547xx… or +2547xx… (0702 388 724 → wa.me/254702388724) */
export function whatsappHref(phone: string, text?: string) {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `254${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** How customers can pay, said the same on the product page and by Ask Sparkle. */
export const PAY_WITH = "M-Pesa, card, or cash when you receive it";

export type AskTopic = "delivery" | "pay" | "hours" | "health";
/** Ask Sparkle's answers about the shop. They come from Settings, word for word, never from AI. */
export function askAnswer(topic: AskTopic, s: StoreSettings): string {
  if (topic === "delivery") return `${deliverySummary(s).split(" · ").map((line) => line[0].toUpperCase() + line.slice(1)).join(".\n")}.`;
  if (topic === "pay") return `You can pay with ${PAY_WITH}.`;
  if (topic === "hours") return `${s.hours}. Find us at ${s.address}${s.landmark ? ` (${s.landmark})` : ""}.`;
  return "I can't give health advice. Our team can tell you what is written on each product's label.";
}
