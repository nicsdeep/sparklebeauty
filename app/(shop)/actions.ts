"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { mpesaSetup, msisdn, STK_NOT_SENT, stkFailureMessage, stkPush, verifyStk } from "@/lib/mpesa";
import type { PaymentMethod } from "@/lib/format";
import { toQuoteLine, type QuoteLine } from "@/lib/pricing";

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

export type MpesaState = { status: "waiting" | "paid" | "cancelled" | "expired" | "failed"; reference?: string; message?: string };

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
 * Where this order's M-Pesa payment stands, from the database. If Safaricom's callback hasn't come
 * after 20 seconds, asks Safaricom directly (at most every 15 seconds), so a lost callback still
 * completes the order.
 */
export async function checkMpesaPayment(orderId: string): Promise<ActionResult<MpesaState>> {
  const supabase = await createClient();
  const read = () => Promise.all([
    supabase.from("orders").select("payment_status, payments(provider_reference, status)").eq("id", orderId).maybeSingle(),
    supabase.from("payment_transactions").select("status, checkout_request_id, created_at, checked_at, result_code")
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
  if (order.payment_status === "paid") {
    const paid = (order.payments as { provider_reference: string | null; status: string }[] | null)?.find((p) => p.status === "paid");
    revalidatePath("/account");
    return { ok: true, data: { status: "paid", reference: paid?.provider_reference ?? undefined } };
  }
  switch (tx?.status) {
    case "cancelled": return { ok: true, data: { status: "cancelled" } };
    case "timeout": return { ok: true, data: { status: "expired" } };
    case "failed": return { ok: true, data: { status: "failed", message: tx.result_code ? stkFailureMessage(tx.result_code) : STK_NOT_SENT } };
    case "unmatched": return { ok: true, data: { status: "failed", message: "We received a payment we couldn't match to this order automatically. The shop will check it and contact you; please don't pay again." } };
    default: return { ok: true, data: { status: "waiting" } };
  }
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
