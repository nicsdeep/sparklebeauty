"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { mpesaSetup, msisdn, stkPush, verifyStk } from "@/lib/mpesa";
import { LATEST_PROMPT_SELECT, mpesaState, ORDER_PAYMENT_SELECT, STK_NOT_SENT, type MpesaState } from "@/lib/mpesa-status";
import type { PaymentMethod } from "@/lib/format";
import { toQuoteLine, type QuoteLine } from "@/lib/pricing";
import { createHash, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { aiAssistant, type AskTurn } from "@/lib/ai";
import { getStock, inStockOnly, listProducts, searchShop, type Product, type Stock } from "@/lib/catalog";
import { familyOf } from "@/lib/product-details";
import { getStoreSettings } from "@/lib/store";
import { askAnswer } from "@/lib/store-types";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const fail = (error: unknown): { ok: false; error: string } => ({
  ok: false,
  error: (error as { message?: string })?.message ?? "Something went wrong. Please try again.",
});

/**
 * Prices and live availability for cart lines from the database pricing engine (quote_cart),
 * for the signed-in customer: negotiated price, wholesale account, 10+ units, then retail.
 */
export async function quoteCart(items: { variant_id: string; quantity: number }[]): Promise<QuoteLine[]> {
  if (!items.length) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_cart", { p_items: items });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(toQuoteLine);
}

/** Checks a promo code against the subtotal; the database re-checks it when the order is placed. */
export async function checkPromo(code: string, subtotal: number): Promise<ActionResult<{ code: string; discount: number; label: string }>> {
  const supabase = await createClient();
  const { data } = await supabase.from("promotions").select("code, name, discount_type, discount_value, minimum_order_amount")
    .ilike("code", code.trim()).maybeSingle();
  if (!data) return { ok: false, error: `Promo code ${code.trim().toUpperCase()} is not valid.` };
  if (subtotal < Number(data.minimum_order_amount)) {
    return { ok: false, error: `${data.code} needs a minimum order of KES ${Number(data.minimum_order_amount).toLocaleString("en-KE")}.` };
  }
  const discount = Math.min(subtotal, data.discount_type === "percentage" ? Math.round((subtotal * Number(data.discount_value)) / 100) : Number(data.discount_value));
  return { ok: true, data: { code: data.code!, discount, label: data.name } };
}

export type PlaceOrderInput = {
  items: { variant_id: string; quantity: number }[];
  contact: { full_name: string; phone: string; email: string };
  delivery: { method: "delivery" | "pickup"; address_line1?: string; address_line2?: string; city?: string; county?: string; notes?: string; courier?: string; save?: boolean };
  paymentMethod: PaymentMethod;
  promoCode?: string;
  /** Made once per checkout and sent with every attempt, so a retry after a lost reply returns the same order. */
  clientRef?: string;
};

export async function placeOrder(input: PlaceOrderInput): Promise<ActionResult<{ orderId: string; orderNumber: string; total: number }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_order", {
    p_items: input.items,
    p_contact: input.contact,
    p_delivery: input.delivery,
    p_payment_method: input.paymentMethod,
    p_promo_code: input.promoCode || null,
    p_client_ref: input.clientRef || null,
  });
  if (error) return fail(error);
  const row = (data as { order_id: string; order_number: string; total_amount: number }[])[0];
  revalidatePath("/account");
  return { ok: true, data: { orderId: row.order_id, orderNumber: row.order_number, total: Number(row.total_amount) } };
}

export async function payOrder(orderId: string, phone?: string): Promise<ActionResult<{ reference: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pay_order", { p_order_id: orderId, p_phone: phone || null });
  if (error) return fail(error);
  revalidatePath("/account");
  return { ok: true, data: { reference: data as string } };
}

// Real M-Pesa (Daraja). The browser only asks; the server sends the STK Push and Safaricom's
// confirmation marks the order paid (docs/mpesa.md). Also used by Admin → Payments' KES 1/10 test.

/** Sends the M-Pesa prompt for this order to the phone. An order that is already paid says so instead. */
export async function startMpesaPayment(orderId: string, phone: string): Promise<ActionResult<MpesaState>> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again to pay." };
  if (!mpesaSetup().ready) return { ok: false, error: "M-Pesa payments aren't available right now. Please choose another way to pay or contact the shop." };
  const party = msisdn(phone);
  if (!party) return { ok: false, error: "Enter a Safaricom number, e.g. 0712 345 678." };
  const db = createServiceClient();
  const { data, error } = await db.rpc("payment_stk_check", { p_order_id: orderId, p_user: user.id })
    .single<{ order_number: string; amount: number; is_test: boolean }>();
  if (error) {
    if (error.code === "P0002") return checkMpesaPayment(orderId);
    return fail(error);
  }
  const sent = await stkPush({ phone: party, amount: Number(data.amount), accountReference: data.order_number, description: data.order_number });
  const { error: recordError } = await db.rpc("payment_stk_record", {
    p_order_id: orderId, p_user: user.id, p_phone: party, p_amount: Number(data.amount),
    p_merchant_request_id: sent.ok ? sent.merchantRequestId : null, p_checkout_request_id: sent.ok ? sent.checkoutRequestId : null,
    p_error: sent.ok ? null : sent.error, p_payload: sent.log,
  });
  if (recordError) console.error(JSON.stringify({ event: "mpesa_stk_record", status: "db_error", message: recordError.message }));
  if (!sent.ok) return { ok: false, error: STK_NOT_SENT }; // Safaricom's own reason is kept for staff (Admin → Payments)
  return { ok: true, data: { status: "waiting" } };
}

/**
 * Where this order's M-Pesa payment stands. The pop-up reads the database itself every second;
 * it calls this only when no answer has come for a while: if Safaricom's callback hasn't arrived
 * 20 seconds after the prompt, this asks Safaricom directly (at most every 15 seconds), so a lost
 * callback still completes the order.
 */
export async function checkMpesaPayment(orderId: string): Promise<ActionResult<MpesaState>> {
  const supabase = await createClient();
  const read = () => Promise.all([
    supabase.from("orders").select(ORDER_PAYMENT_SELECT).eq("id", orderId).maybeSingle(),
    supabase.from("payment_transactions").select(LATEST_PROMPT_SELECT)
      .eq("order_id", orderId).eq("source", "stk").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  let [{ data: order }, { data: tx }] = await read();
  if (!order) return { ok: false, error: "Order not found." };
  const age = (t: string | null) => (t ? Date.now() - new Date(t).getTime() : Infinity);
  if (order.payment_status !== "paid" && tx?.status === "pending" && tx.checkout_request_id
      && age(tx.created_at) > 20_000 && age(tx.checked_at) > 15_000 && mpesaSetup().ready) {
    await verifyStk(createServiceClient(), tx.checkout_request_id).catch(() => null);
    [{ data: order }, { data: tx }] = await read();
    if (!order) return { ok: false, error: "Order not found." };
  }
  return { ok: true, data: mpesaState(order, tx) };
}

/** The customer asks to return items from their delivered order (request_return checks it is theirs and what can still go back). */
export async function requestReturn(orderId: string, items: { order_item_id: string; quantity: number }[], reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_return", { p_order_id: orderId, p_items: items, p_reason: reason });
  if (error) return fail(error);
  revalidatePath("/order", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true, data: undefined };
}

export async function toggleWishlist(productId: string): Promise<ActionResult<{ saved: boolean }>> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "signin" };
  let { data: list } = await supabase.from("wishlists").select("id").eq("user_id", user.id).maybeSingle();
  if (!list) {
    const created = await supabase.from("wishlists").insert({ user_id: user.id }).select("id").single();
    if (created.error) return fail(created.error);
    list = created.data;
  }
  const { data: existing } = await supabase.from("wishlist_items").select("product_id").eq("wishlist_id", list.id).eq("product_id", productId).maybeSingle();
  const res = existing
    ? await supabase.from("wishlist_items").delete().eq("wishlist_id", list.id).eq("product_id", productId)
    : await supabase.from("wishlist_items").insert({ wishlist_id: list.id, product_id: productId });
  if (res.error) return fail(res.error);
  revalidatePath("/account");
  return { ok: true, data: { saved: !existing } };
}

export async function markNotificationsRead(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/account");
}

export async function updatePreferences(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("profiles").update({
    full_name: String(formData.get("full_name") ?? "").trim() || null,
    phone: String(formData.get("phone") ?? "").trim() || null,
    notify_email: formData.get("notify_email") === "on",
    notify_sms: formData.get("notify_sms") === "on",
    notify_whatsapp: formData.get("notify_whatsapp") === "on",
    marketing_consent: formData.get("marketing_consent") === "on",
  }).eq("id", user.id);
  revalidatePath("/account");
}

/** Saves a review; submit_review() checks the customer bought the product and updates its rating. */
export async function submitReview(productId: string, slug: string, rating: number, body: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", { p_product_id: productId, p_rating: rating, p_body: body });
  if (error) return fail(error);
  revalidatePath(`/product/${slug}`);
  return { ok: true, data: undefined };
}

/** Changes the signed-in customer's password after checking the current one. */
export async function changePassword(formData: FormData): Promise<ActionResult> {
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  if (next.length < 8) return { ok: false, error: "Choose a new password of at least 8 characters." };
  if (next !== String(formData.get("confirm") ?? "")) return { ok: false, error: "The new passwords don't match." };
  if (next === current) return { ok: false, error: "Choose a password different from the current one." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, error: "Please sign in again." };
  const check = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (check.error) return { ok: false, error: "Your current password is not correct." };
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return fail(error);
  return { ok: true, data: undefined };
}

export type AskReply = { text: string; products?: Product[]; stock?: Record<string, Stock>; search?: string };

/** What the assistant may know about a product on screen. Wellness products give their name and price only: their wording is the label's. */
function askFacts(p: Product): string {
  const prices = p.variants.map((v) => v.price);
  const options = (pick: (v: Product["variants"][number]) => string | null) => [...new Set(p.variants.map(pick).filter(Boolean))].slice(0, 6).join(", ");
  const plain = familyOf(p.category.slug, p.category.parentSlug) !== "wellness";
  return [
    p.name, p.brand && `brand ${p.brand}`, p.category.name,
    `price KES ${Math.min(...prices)}${Math.max(...prices) > Math.min(...prices) ? ` to ${Math.max(...prices)}` : ""}`,
    options((v) => v.hair_length) && `lengths ${options((v) => v.hair_length)}`, options((v) => v.color ?? v.shade) && `colours ${options((v) => v.color ?? v.shade)}`,
    options((v) => v.size) && `sizes ${options((v) => v.size)}`, options((v) => v.hair_texture) && `texture ${options((v) => v.hair_texture)}`,
    plain && p.description && p.description.replace(/\s+/g, " ").slice(0, 220), plain && p.benefits.length > 0 && `good for: ${p.benefits.slice(0, 3).join("; ").slice(0, 200)}`,
  ].filter(Boolean).join(" | ");
}

/**
 * "Ask Sparkle": answers a visitor's typed question. The AI reads the conversation and says what
 * the visitor wants (lib/ai.ts); the products (in stock only), their prices and every shop fact
 * are read here from the database and Settings. `shown` is the ids of the products on the
 * visitor's screen: they are read again here, so a follow-up ("which is best?") is answered from
 * the shop's own facts, in words, with the same products beside it. The visitor is known only by
 * a random cookie and a hashed network address, for the hourly limits; no name, phone or order is
 * read or sent.
 */
export async function askSparkle(question: string, earlier: AskTurn[], shown: string[] = []): Promise<ActionResult<AskReply>> {
  const q = String(question ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (q.length < 2) return { ok: false, error: "Please type your question." };
  const turns = (Array.isArray(earlier) ? earlier : []).filter((t) => (t?.role === "user" || t?.role === "assistant") && typeof t.content === "string").slice(-6);
  const ids = (Array.isArray(shown) ? shown : []).filter((id) => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id)).slice(0, 3);
  const listed = ids.length ? await listProducts({ ids }) : [];
  const listedStock = await getStock(listed.flatMap((p) => p.variants.map((v) => v.id)));
  const onScreen = ids.map((id) => inStockOnly(listed, listedStock).find((p) => p.id === id)).filter((p): p is Product => !!p);
  const jar = await cookies();
  let id = jar.get("ask_id")?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    id = randomUUID();
    jar.set("ask_id", id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30, path: "/" });
  }
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  const plan = await aiAssistant(q, turns, onScreen.map(askFacts), { id, ipHash: ip ? createHash("sha256").update(ip).digest("hex").slice(0, 32) : null });
  if (!plan.ok) return plan;
  const { intent, search, reply, sort, more, picks } = plan.value;
  // The price is the shop's to state, beside each product: an answer that names money is not shown.
  if (intent === "about" && onScreen.length && reply && !/kes|ksh|shilling|\bbob\b/i.test(reply)) {
    const chosen = [...new Set(picks)].map((n) => onScreen[n - 1]).filter((p): p is Product => !!p);
    return { ok: true, data: { text: reply, products: chosen.length ? chosen : onScreen, stock: listedStock } };
  }
  if ((intent === "products" || intent === "about") && (search || onScreen.length)) {
    if (!search) return { ok: true, data: { text: "Here they are again. Tell me what matters most to you (colour, length, size or budget) and I will point you to one.", products: onScreen, stock: listedStock } };
    const found = (await searchShop({ q: search, sort: sort || undefined }, 0, more ? 3 + ids.length : 3)).products;
    const products = (more ? found.filter((p) => !ids.includes(p.id)) : found).slice(0, 3);
    if (!products.length) {
      return { ok: true, data: { text: more && found.length ? `Those are all the "${search}" we have in stock right now. Our team on WhatsApp can tell you what is coming.` : `I could not find "${search}" in stock right now. Try other words, or ask our team on WhatsApp.` } };
    }
    const stock = await getStock(products.flatMap((p) => p.variants.map((v) => v.id)));
    const lead = more ? "Here are other" : sort === "price-asc" ? "The lowest priced" : sort === "price-desc" ? "The highest priced" : "";
    const text = products.length === 1 ? (more ? "Here is one more in stock:" : "This one is in stock now:")
      : lead ? `${lead} ${products.length} in stock now:` : `These ${products.length} are in stock now:`;
    return { ok: true, data: { text, products, stock, search } };
  }
  if (intent === "delivery" || intent === "pay" || intent === "hours" || intent === "health") return { ok: true, data: { text: askAnswer(intent, await getStoreSettings()) } };
  return { ok: true, data: { text: reply || "I can help you find a product, or answer questions about delivery, paying and opening hours." } };
}
