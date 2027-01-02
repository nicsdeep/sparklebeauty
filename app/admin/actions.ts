"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog-tag";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import type { PaymentMethod } from "@/lib/format";
import { KRA_PIN, type TaxType } from "@/lib/tax";
import { toQuoteLine, type PriceBreak, type PriceRule, type QuoteLine } from "@/lib/pricing";
import { ANNOUNCEMENT_ICONS } from "@/lib/announcement-types";
import { can, getProfile } from "@/lib/auth";
import { isStockPhoto } from "@/lib/images";
import { findPagePhoto as lookUpPagePhoto } from "@/lib/page-photo";
import { keysAccepted, mpesaSetup, msisdn, registerC2bUrls, stkPush, verifyStk } from "@/lib/mpesa";
import { PAYMENT_INTEGRATION_TAG, hintOf, seal } from "@/lib/payment-integration";
import { STK_NOT_SENT, stkFailureMessage } from "@/lib/mpesa-status";
import { createServiceClient } from "@/lib/supabase/service";
import { aiDescribeProduct, aiReportInsight, aiStudioPhoto, type ProductWords } from "@/lib/ai";
import { FIELDS, familyOf, fieldLabel, type FieldId, type ProductDetails } from "@/lib/product-details";
import { loadReport, reportDoc } from "@/lib/report";
import type { ReportParams } from "@/lib/report-types";
import { startMpesaPayment } from "@/app/(shop)/actions";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const fail = (e: unknown) => ({ ok: false as const, error: (e as { message?: string })?.message ?? "Something went wrong." });

// Every action calls a database function that re-checks the caller is staff (or admin).

export async function advanceOrder(orderId: string, note?: string): Promise<ActionResult<{ status: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("advance_order", { p_order_id: orderId, p_note: note || null });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: { status: data as string } };
}

/** When the order should reach the customer (shown on their tracking page); null clears it. */
export async function setDeliveryEstimate(orderId: string, at: string | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_delivery_estimate", { p_order_id: orderId, p_at: at });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** `isTest`: a test order (e.g. the checkout smoke test): no customer notification, left out of order lists. */
export async function cancelOrder(orderId: string, reason: string, isTest = false): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_order_id: orderId, p_reason: reason || null, p_is_test: isTest });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Who carries a delivery (rider's name, or courier and waybill number) and who received it; only what is given changes. */
export async function setDeliveryDetails(orderId: string, input: { deliveredBy?: string; reference?: string; receivedBy?: string }): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_delivery_details", {
    p_order_id: orderId, p_delivered_by: input.deliveredBy ?? null, p_reference: input.reference ?? null, p_received_by: input.receivedBy ?? null,
  });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Staff: approve or decline a customer's return request; the customer is told. An approved return is then refunded. */
export async function decideReturn(returnId: string, approve: boolean, note: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_return", { p_return_id: returnId, p_approve: approve, p_note: note || null });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Close the signed-in cashier's till: the cash counted, and the float they started with (close_till works out the difference). */
export async function closeTill(counted: number, float: number, note: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_till", { p_counted: counted, p_float: float, p_note: note || null });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Admin: refund some or all of an order that has left the shop (refund_order works out the money and issues the credit note). */
export async function refundOrder(orderId: string, input: {
  items: { order_item_id: string; quantity: number; restock: boolean }[]; delivery: boolean; method: PaymentMethod; reference: string; reason: string;
}): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("refund_order", {
    p_order_id: orderId, p_items: input.items, p_delivery: input.delivery, p_method: input.method, p_reference: input.reference || null, p_reason: input.reason,
  });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

export async function adjustStock(variantId: string, delta: number, reason: string): Promise<ActionResult<{ quantity: number }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("adjust_stock", { p_variant_id: variantId, p_delta: Math.trunc(delta), p_reason: reason });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: { quantity: data as number } };
}

export type PosSaleInput = {
  customerId: string | null;
  items: { variant_id: string; quantity: number }[];
  discount: number;
  /** One or more payments that together cover the total (split payment). */
  payments: PosPayment[];
  /** Unique per sale, so a retried or offline-synced sale is never recorded twice. */
  clientRef: string;
  /** Set when the sale was taken while the till was offline. */
  offlineAt?: string;
  /** Set when paying for a resumed suspended sale: its stock hold is released as the sale is recorded. */
  suspensionId?: string;
};

/** cash: amount received (change comes out of it); other methods: amount charged to them. */
/** `prompt`: the confirmed M-Pesa request this part was paid with (sendPosMpesa). */
export type PosPayment = { method: PosPaymentMethod; amount: number; phone?: string; reference?: string; prompt?: string };
export type PosPaymentMethod = Exclude<PaymentMethod, "other">;
export type PosRecordedPayment = { method: PosPaymentMethod; amount: number; reference: string };
/** lineTotal is before discount; amount is what the customer pays for the line (VAT included). */
export type PosReceiptLine = { name: string; sku: string; quantity: number; unitPrice: number; lineTotal: number; amount: number; rule: PriceRule };
export type PosSaleResult = {
  orderId: string; orderNumber: string; total: number; tax: number; change: number; payments: PosRecordedPayment[]; duplicate: boolean; lines: PosReceiptLine[];
  /** Tax invoice issued for the sale (waiting in the eTIMS queue until the KRA link is set up). */
  invoiceNumber: string | null;
  /** Private receipt link token (/r/<token>) to send the customer. */
  receiptToken: string | null;
};

/** Completes a till sale; the database prices every line with the shared engine and deducts stock atomically. */
export async function completeSale(input: PosSaleInput): Promise<ActionResult<PosSaleResult>> {
  const supabase = await createClient();
  const sale = {
    p_customer_id: input.customerId,
    p_items: input.items,
    p_discount: input.discount || 0,
    p_payments: input.payments.map((p) => ({ method: p.method, amount: p.amount, phone: p.phone || null, reference: p.reference || null, prompt: p.prompt || null })),
    p_client_ref: input.clientRef,
  };
  const { data, error } = input.suspensionId
    ? await supabase.rpc("pos_complete_suspended_sale", { p_suspension_id: input.suspensionId, ...sale })
    : await supabase.rpc("pos_complete_sale", { ...sale, p_offline_at: input.offlineAt ?? null });
  if (error) return fail(error);
  const row = (data as { order_id: string; order_number: string; total_amount: number; change_due: number; payments: PosRecordedPayment[]; duplicate: boolean }[])[0];
  const [{ data: lines }, { data: order }, { data: invoice }] = await Promise.all([
    supabase.from("order_items").select("product_name, sku, quantity, unit_price, line_total, discount_amount, tax_amount, price_rule").eq("order_id", row.order_id),
    supabase.from("orders").select("tax_amount, receipt_token, prices_include_vat").eq("id", row.order_id).single(),
    supabase.from("invoices").select("invoice_number").eq("order_id", row.order_id).eq("kind", "invoice").maybeSingle(),
  ]);
  // Nothing is revalidated here: that would draw the whole POS page again inside this answer and
  // keep the receipt waiting. Stock is never remembered, the tables broadcast the sale to every
  // open screen, and the POS re-reads when the cashier starts the next sale.
  return {
    ok: true,
    data: {
      orderId: row.order_id, orderNumber: row.order_number, total: Number(row.total_amount), change: Number(row.change_due),
      tax: Number(order?.tax_amount ?? 0), invoiceNumber: invoice?.invoice_number ?? null, receiptToken: order?.receipt_token ?? null,
      // A request confirmed by Safaricom's status query has no receipt code yet; it is added when it arrives.
      payments: row.payments.map((p) => ({ ...p, amount: Number(p.amount), reference: p.reference ?? "Confirmed by Safaricom" })), duplicate: row.duplicate,
      lines: (lines ?? []).map((l) => ({ name: l.product_name, sku: l.sku ?? "", quantity: l.quantity, unitPrice: Number(l.unit_price),
        lineTotal: Number(l.line_total), amount: Math.round((Number(l.line_total) - Number(l.discount_amount) + (order?.prices_include_vat ? 0 : Number(l.tax_amount))) * 100) / 100,
        rule: (l.price_rule ?? "retail") as PriceRule })),
    },
  };
}

// A real M-Pesa request from the POS (docs/mpesa.md, "At the POS"). The sale is recorded only after
// Safaricom confirms the money: pos_complete_sale() takes the confirmed request as the payment.

/** Where a POS M-Pesa request stands, in words a cashier can read. */
export type PosMpesaState = { id: string; status: "waiting" | "received" | "cancelled" | "expired" | "failed"; reference?: string; message?: string };

type PromptRow = { status: string; receipt: string | null; result_code: string | null; checkout_request_id: string | null; created_at: string; checked_at: string | null };
const posMpesaState = (id: string, row: PromptRow): PosMpesaState => {
  switch (row.status) {
    case "received": return { id, status: "received", reference: row.receipt ?? undefined };
    case "pending": return { id, status: "waiting" };
    case "cancelled": return { id, status: "cancelled", message: "The customer cancelled the request on their phone. No money was taken." };
    case "timeout": return { id, status: "expired", message: "The customer did not answer the request in time. No money was taken." };
    case "problem": return { id, status: "failed", message: "A payment came in that does not match this request. It is under Admin, Payments, Needs matching. Do not ask the customer to pay again; call a manager." };
    default: return { id, status: "failed", message: row.result_code ? stkFailureMessage(row.result_code) : STK_NOT_SENT };
  }
};

/**
 * Sends the M-Pesa request for one part of a POS sale to the customer's phone. `clientRef` is the
 * sale's one reference; `amount` is that part in whole shillings. If this sale already has a
 * confirmed payment of that amount, or a request still on the phone, that one is handed back
 * instead of asking the customer twice.
 */
export async function sendPosMpesa(clientRef: string, phone: string, amount: number): Promise<ActionResult<PosMpesaState>> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  if (!(await mpesaSetup()).ready) return { ok: false, error: "M-Pesa is not set up on this site yet. Take another way to pay." };
  const party = msisdn(phone);
  if (!party) return { ok: false, error: "Enter a Safaricom number, e.g. 0712 345 678." };
  const db = createServiceClient();
  const { data: check, error } = await db.rpc("payment_pos_stk_check", { p_user: user.id, p_client_ref: clientRef, p_phone: party, p_amount: amount })
    .single<{ amount: number; existing_id: string | null; existing_status: string | null }>();
  if (error) return fail(error);
  if (check.existing_id) return checkPosMpesa(check.existing_id);
  const sent = await stkPush({ phone: party, amount: Number(check.amount), accountReference: "Sparkle POS", description: "Sparkle POS" });
  const { data: id, error: recordError } = await db.rpc("payment_pos_stk_record", {
    p_user: user.id, p_client_ref: clientRef, p_phone: party, p_amount: Number(check.amount),
    p_merchant_request_id: sent.ok ? sent.merchantRequestId : null, p_checkout_request_id: sent.ok ? sent.checkoutRequestId : null,
    p_error: sent.ok ? null : sent.error, p_payload: sent.log,
  });
  if (recordError) console.error(JSON.stringify({ event: "mpesa_pos_stk_record", status: "db_error", message: recordError.message }));
  if (!sent.ok) return { ok: false, error: STK_NOT_SENT.replace("to your phone", "to the customer's phone") };
  // Sent but not recorded: the cashier cannot follow it, so say so. Safaricom's answer is still
  // kept in the audit trail, and any money shows under Needs matching.
  if (recordError || !id) return { ok: false, error: "The request went to the phone but could not be followed here. If the customer pays, the money shows under Admin, Payments. Take another way to pay for now." };
  return { ok: true, data: { id: id as string, status: "waiting" } };
}

/**
 * Where the cashier's own request stands (pos_mpesa_status). When Safaricom's answer has not come
 * 20 seconds after sending, this asks Safaricom itself, at most every 15 seconds.
 */
export async function checkPosMpesa(promptId: string): Promise<ActionResult<PosMpesaState>> {
  const supabase = await createClient();
  const read = () => supabase.rpc("pos_mpesa_status", { p_prompt: promptId }).maybeSingle<PromptRow>();
  let { data: row } = await read();
  if (!row) return { ok: false, error: "That M-Pesa request was not found. Send it again." };
  const age = (t: string | null) => (t ? Date.now() - new Date(t).getTime() : Infinity);
  if (row.status === "pending" && row.checkout_request_id && age(row.created_at) > 20_000 && age(row.checked_at) > 15_000 && (await mpesaSetup()).ready) {
    await verifyStk(createServiceClient(), row.checkout_request_id).catch(() => null);
    ({ data: row } = await read());
    if (!row) return { ok: false, error: "That M-Pesa request was not found. Send it again." };
  }
  return { ok: true, data: posMpesaState(promptId, row) };
}

// Suspended sales: held in the database with their stock for 24 hours (see migration 20261104120000).

export type PosSuspension = {
  id: string; reference: string; customerId: string | null; customerName: string | null; customerPhone: string | null;
  discountPct: number; notes: string | null; expiresAt: string; createdAt: string;
  items: { variantId: string; name: string; quantity: number; unitPrice: number }[];
};

/** Active suspended sales, newest first. Releases any whose time has run out before reading. */
export async function listSuspensions(): Promise<ActionResult<PosSuspension[]>> {
  const supabase = await createClient();
  await supabase.rpc("expire_pos_suspensions");
  const { data, error } = await supabase.from("pos_suspensions")
    .select("id, reference, customer_id, customer_name, customer_phone, discount_pct, notes, expires_at, created_at, pos_suspension_items(variant_id, name, quantity, unit_price)")
    .eq("status", "active").order("created_at", { ascending: false });
  if (error) return fail(error);
  return {
    ok: true,
    data: (data ?? []).map((s) => ({
      id: s.id, reference: s.reference, customerId: s.customer_id, customerName: s.customer_name, customerPhone: s.customer_phone,
      discountPct: Number(s.discount_pct), notes: s.notes, expiresAt: s.expires_at, createdAt: s.created_at,
      items: (s.pos_suspension_items as { variant_id: string; name: string; quantity: number; unit_price: number }[])
        .map((i) => ({ variantId: i.variant_id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) })),
    })),
  };
}

/** Suspends the cart: saves it and holds its stock (Available drops on every channel at once). */
export async function suspendSale(input: { customerId: string | null; items: { variant_id: string; quantity: number }[]; discountPct: number; notes?: string; suspensionId?: string }): Promise<ActionResult<{ reference: string; expiresAt: string }>> {
  const supabase = await createClient();
  const cart = { p_customer_id: input.customerId, p_items: input.items, p_discount_pct: input.discountPct || 0, p_notes: input.notes || null };
  // A suspended sale opened and suspended again stays the same one (same reference): never a second.
  const { data, error } = input.suspensionId
    ? await supabase.rpc("pos_resuspend_sale", { p_id: input.suspensionId, ...cart })
    : await supabase.rpc("pos_suspend_sale", cart);
  if (error) return fail(error);
  const row = (data as { reference: string; expires_at: string }[])[0];
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: { reference: row.reference, expiresAt: row.expires_at } };
}

export async function extendSuspension(id: string, expiresAt: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("pos_extend_suspension", { p_id: id, p_expires_at: expiresAt });
  if (error) return fail(error);
  return { ok: true, data: undefined };
}

/** Ends a suspension and returns its held stock to Available. */
export async function releaseSuspension(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("pos_release_suspension", { p_id: id });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Price breaks from the pricing engine for every product, for the selected customer (null = walk-in). */
export async function posPriceSheet(customerId: string | null): Promise<ActionResult<Record<string, PriceBreak[]>>> {
  const supabase = await createClient();
  const { data, error } = await fetchAll((from, to) => supabase.rpc("pos_price_sheet", { p_customer_id: customerId }).order("variant_id").order("min_qty").range(from, to));
  if (error) return fail(error);
  const sheet: Record<string, PriceBreak[]> = {};
  for (const r of (data ?? []) as { variant_id: string; min_qty: number; unit_price: number; rule: PriceRule }[]) {
    (sheet[r.variant_id] ??= []).push({ min_qty: Number(r.min_qty), unit_price: Number(r.unit_price), rule: r.rule });
  }
  return { ok: true, data: sheet };
}

/** Server confirmation of a till cart: engine prices plus live availability per line. */
export async function posQuote(customerId: string | null, items: { variant_id: string; quantity: number }[]): Promise<ActionResult<QuoteLine[]>> {
  if (!items.length) return { ok: true, data: [] };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("pos_quote", { p_customer_id: customerId, p_items: items });
  if (error) return fail(error);
  return { ok: true, data: ((data ?? []) as Record<string, unknown>[]).map(toQuoteLine) };
}

// Settings (admins only: enforced by RLS on store_settings and by the user functions) -------

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const money = (f: FormData, k: string) => {
  const n = Number(text(f, k).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : NaN;
};

export async function saveStoreSettings(formData: FormData): Promise<ActionResult> {
  const name = text(formData, "name");
  const address = text(formData, "address");
  const hours = text(formData, "hours");
  if (!name || !address || !hours) return { ok: false, error: "Shop name, address and opening hours are required." };

  const labels = formData.getAll("phone_label").map(String);
  const phones = formData.getAll("phone_number").map(String)
    .map((number, i) => ({ label: (labels[i] ?? "").trim() || `Line ${i + 1}`, number: number.trim() }))
    .filter((p) => p.number);
  if (phones.some((p) => p.number.replace(/\D/g, "").length < 9)) return { ok: false, error: "Each phone number needs at least 9 digits." };

  const whatsapp = text(formData, "whatsapp_number");
  if (whatsapp && whatsapp.replace(/\D/g, "").length < 9) return { ok: false, error: "The WhatsApp number needs at least 9 digits." };
  const email = text(formData, "email");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };

  // Accept either the embed URL or the full <iframe> snippet Google gives you.
  const mapRaw = text(formData, "map_embed_url");
  const map = mapRaw.match(/src="([^"]+)"/)?.[1] ?? mapRaw;
  if (map && !map.startsWith("https://www.google.com/maps/embed")) return { ok: false, error: "The map must be a Google Maps embed link (Share → Embed a map)." };
  const directions = text(formData, "directions_url");
  if (directions && !directions.startsWith("https://")) return { ok: false, error: "The directions link must start with https://" };
  const facebook = text(formData, "facebook_url");
  const instagram = text(formData, "instagram_url");
  const tiktok = text(formData, "tiktok_url");
  const youtube = text(formData, "youtube_url");
  if ([facebook, instagram, tiktok, youtube].some((u) => u && !u.startsWith("https://"))) return { ok: false, error: "Social media links must start with https://" };

  const kraPin = text(formData, "kra_pin").toUpperCase();
  if (kraPin && !KRA_PIN.test(kraPin)) return { ok: false, error: "A KRA PIN is a letter, 9 digits and a letter, e.g. P051234567X." };

  const fees = { nairobi: money(formData, "delivery_fee_nairobi"), free: money(formData, "free_delivery_threshold") };
  if (Object.values(fees).some(Number.isNaN)) return { ok: false, error: "Delivery fees must be numbers of 0 or more." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("store_settings").update({
    name, address, hours, phones,
    landmark: text(formData, "landmark") || null,
    whatsapp_number: whatsapp || null,
    email: email || null,
    map_embed_url: map || null,
    directions_url: directions || null,
    facebook_url: facebook || null,
    instagram_url: instagram || null,
    tiktok_url: tiktok || null,
    youtube_url: youtube || null,
    delivery_fee_nairobi: fees.nairobi,
    free_delivery_threshold: fees.free,
    free_delivery_areas: text(formData, "free_delivery_areas").split(",").map((a) => a.trim()).filter(Boolean),
    kra_pin: kraPin || null,
    vat_registered: formData.get("vat_registered") === "on",
    updated_at: new Date().toISOString(),
    updated_by: user?.id ?? null,
  }).eq("id", true).select("id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: "Only an admin can change shop settings." };
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

export async function saveStaffUser(formData: FormData): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_save_staff_user", {
    p_email: text(formData, "email"),
    p_full_name: text(formData, "full_name"),
    p_phone: text(formData, "phone") || null,
    p_role_id: text(formData, "role"),
    p_password: String(formData.get("password") ?? "") || null,
    p_username: text(formData, "username") || null,
  });
  if (error) return fail(error);
  revalidatePath("/admin/team");
  return { ok: true, data: data as string };
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_active", { p_user_id: userId, p_active: active });
  if (error) return fail(error);
  revalidatePath("/admin/team");
  return { ok: true, data: undefined };
}

/** Ticks or unticks one permission for a role. The database refuses anyone but an admin. */
export async function setRolePermission(roleId: string, permission: string, allowed: boolean, limit: number | null): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_role_permission", { p_role_id: roleId, p_permission: permission, p_allowed: allowed, p_limit: limit });
  if (error) return fail(error);
  revalidatePath("/admin/team/roles", "layout");
  return { ok: true, data: undefined };
}

/** Adds a role, or renames one the Admin made. Returns the role's id. */
export async function saveRole(name: string, id: string | null): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("role_save", { p_name: name, p_id: id });
  if (error) return fail(error);
  revalidatePath("/admin/team", "layout");
  return { ok: true, data: data as string };
}

/** Deletes a role the Admin made. The database refuses while anyone is on it. */
export async function deleteRole(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("role_delete", { p_id: id });
  if (error) return fail(error);
  revalidatePath("/admin/team", "layout");
  return { ok: true, data: undefined };
}

// Homepage hero (admins only: enforced by RLS on hero_banners) ------------------------------

const safeHref = (v: string) => (v.startsWith("/") || v.startsWith("https://") ? v : "");

export async function saveHeroBanner(formData: FormData): Promise<ActionResult> {
  const title = text(formData, "title");
  const imageUrl = text(formData, "image_url");
  if (!title) return { ok: false, error: "The heading is required." };
  if (!imageUrl || !(imageUrl.startsWith("/") || imageUrl.startsWith("https://"))) {
    return { ok: false, error: "The banner image must be a site path (e.g. /brand/hero-banner.jpg) or an https:// link." };
  }
  const primaryHref = safeHref(text(formData, "primary_href"));
  const secondaryHref = safeHref(text(formData, "secondary_href"));
  if (!primaryHref) return { ok: false, error: "Button links must start with / or https://" };

  const row = {
    image_url: imageUrl,
    image_alt: text(formData, "image_alt"),
    image_focus: ["25% center", "50% center", "72% center", "90% center"].includes(text(formData, "image_focus")) ? text(formData, "image_focus") : "72% center",
    eyebrow: text(formData, "eyebrow") || null,
    title,
    title_accent: text(formData, "title_accent") || null,
    body: text(formData, "body") || null,
    primary_label: text(formData, "primary_label") || "Shop Now",
    primary_href: primaryHref,
    secondary_label: text(formData, "secondary_label") || null,
    secondary_href: secondaryHref || null,
    trust_text: text(formData, "trust_text") || null,
    show_logo: formData.get("show_logo") === "on",
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const id = text(formData, "id");
  const res = id
    ? await supabase.from("hero_banners").update({ ...row, updated_by: user?.id ?? null }).eq("id", id).select("id")
    : await supabase.from("hero_banners").insert({ ...row, updated_by: user?.id ?? null }).select("id");
  if (res.error) return fail(res.error);
  if (!res.data?.length) return { ok: false, error: "Only an admin can change the homepage banner." };
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

export type AnnouncementInput = { id: string | null; text: string; mobile_text: string; icon: string; href: string; is_active: boolean };

/** Saves the announcement bar: the list as shown (its order becomes sort_order); rows left out are deleted. */
export async function saveAnnouncements(rows: AnnouncementInput[]): Promise<ActionResult<{ ids: string[] }>> {
  if (rows.length > 8) return { ok: false, error: "Up to 8 announcements." };
  for (const [i, r] of rows.entries()) {
    const n = `Announcement ${i + 1}`;
    if (!r.text.trim()) return { ok: false, error: `${n} needs its text.` };
    if (r.text.trim().length > 120) return { ok: false, error: `${n}: keep the text under 120 characters.` };
    if (r.mobile_text.trim().length > 60) return { ok: false, error: `${n}: keep the phone text under 60 characters so it fits on one line.` };
    if (!(ANNOUNCEMENT_ICONS as readonly string[]).includes(r.icon)) return { ok: false, error: `${n}: choose an icon.` };
    if (r.href.trim() && !safeHref(r.href.trim())) return { ok: false, error: `${n}: links must start with / or https://` };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const now = new Date().toISOString();
  const keep = rows.map((r) => r.id).filter((id): id is string => !!id);
  const { data: existing, error: readError } = await supabase.from("announcements").select("id");
  if (readError) return fail(readError);
  const gone = (existing ?? []).map((e) => e.id).filter((id) => !keep.includes(id));
  if (gone.length) {
    const { data, error } = await supabase.from("announcements").delete().in("id", gone).select("id");
    if (error) return fail(error);
    if (data.length !== gone.length) return { ok: false, error: "Only an admin can change the announcement bar." };
  }
  const ids: string[] = [];
  for (const [i, r] of rows.entries()) {
    const row = { text: r.text.trim(), mobile_text: r.mobile_text.trim() || null, icon: r.icon, href: r.href.trim() || null,
      is_active: r.is_active, sort_order: i + 1, updated_at: now, updated_by: user?.id ?? null };
    const res = r.id ? await supabase.from("announcements").update(row).eq("id", r.id).select("id")
      : await supabase.from("announcements").insert(row).select("id");
    if (res.error) return fail(res.error);
    if (!res.data?.length) return { ok: false, error: "Only an admin can change the announcement bar." };
    ids.push(res.data[0].id);
  }
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: { ids } };
}

// Quick-action create flows ----------------------------------------------------------------

export async function createCustomer(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const wholesale = formData.get("type") === "wholesale";
  if (wholesale && !text(formData, "business_name")) return { ok: false, error: "Enter the business name for a wholesale customer." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_create_customer", {
    p_full_name: text(formData, "full_name"),
    p_phone: text(formData, "phone"),
    p_email: text(formData, "email") || null,
    p_business_name: wholesale ? text(formData, "business_name") || null : null,
    p_business_location: wholesale ? text(formData, "business_location") || null : null,
  });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: { id: data as string } };
}

export type ProductInput = {
  product: {
    name: string; category_slug: string; brand: string; description: string; images: string[]; is_featured: boolean; is_active: boolean;
    benefits: string[]; how_to_use: string; ingredients: string; option_type: string; hair_texture: string; hair_type: string;
    /** The category's extra facts (lib/product-details.ts), saved to products.details. */
    details: ProductDetails;
    /** KRA eTIMS tax type (B = VAT 16%). Saved with the product, in the same database call. */
    tax_type: TaxType;
  };
  /** option2: the second part of a two-part option (colour_length, colour_size); barcode is optional. */
  variants: { id?: string; option: string; option2?: string; sku: string; barcode?: string; retail: string; wholesale: string; stock: string; reorder_level: string; active: boolean }[];
};

export async function createProduct(input: ProductInput): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const { data: slug, error } = await supabase.rpc("admin_create_product", { p_product: input.product, p_variants: input.variants });
  if (error) return fail(error);
  const { data } = await supabase.from("products").select("id").eq("slug", slug as string).single();
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: { id: data!.id } };
}

const PHOTO_PREFIX = "/storage/v1/object/public/product-images/";

/**
 * Makes a studio picture of a product from one of its own photos and stores it in the shop's photo
 * bucket. lib/ai.ts opens the request (switch, permission, limits, spending) and records how it
 * ended. The picture is only offered: it joins the product when the person saves the form, beside
 * the original, which is never changed.
 */
export async function makeStudioPhoto(photoUrl: string, folder: string): Promise<ActionResult<{ photo: string }>> {
  const supabase = await createClient();
  const own = `${process.env.NEXT_PUBLIC_SUPABASE_URL}${PHOTO_PREFIX}`;
  // Only a photo already uploaded to the shop's own storage is sent out, never an arbitrary link.
  if (!photoUrl.startsWith(own) || /[?#\s]/.test(photoUrl)) return { ok: false, error: "Upload the product's own photo first; a studio picture is made from that." };
  if (!/^products\/[a-z0-9-]+$/.test(folder)) return { ok: false, error: "Save the product first, then try again." };
  const made = await aiStudioPhoto(photoUrl, photoUrl.slice(own.length));
  if (!made.ok) return made;
  const path = `${folder}/studio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from("product-images").upload(path, made.value, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) return { ok: false, error: "The studio picture was made but could not be stored. Try again." };
  return { ok: true, data: { photo: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl } };
}

/**
 * Writes a product's short description and "About this product" from what staff have typed
 * (lib/ai.ts). The words are only offered: staff read them, change them and save the form.
 * Health and wellness products are left out: their wording is typed from the label.
 */
export async function writeDescription(input: { name: string; brand: string; category_slug: string; facts: Record<string, string> }): Promise<ActionResult<ProductWords>> {
  if (!(await can("products.edit"))) return { ok: false, error: "You do not have permission to edit products." };
  const name = input.name.trim().slice(0, 200);
  if (name.length < 3) return { ok: false, error: "Type the product's name first." };
  const supabase = await createClient();
  const { data: cat } = await supabase.from("categories").select("slug, name, parent:parent_id(slug, name)").eq("slug", input.category_slug).maybeSingle();
  if (!cat) return { ok: false, error: "Choose the product's category first." };
  const parent = cat.parent as unknown as { slug: string; name: string } | null;
  const family = familyOf(cat.slug, parent?.slug);
  if (family === "wellness") return { ok: false, error: "Health and wellness wording is typed from the product's label, not written by AI." };
  // Only the fields this form knows, labelled as staff see them; nothing else from the browser is passed on.
  const facts = Object.entries(input.facts ?? {})
    .filter(([k, v]) => k in FIELDS && k !== "short_description" && k !== "description" && typeof v === "string" && v.trim())
    .map(([k, v]): [string, string] => [fieldLabel(family, k as FieldId), v.trim().slice(0, 600)]);
  const res = await aiDescribeProduct({ name, brand: input.brand.trim().slice(0, 80) || null, category: parent ? `${parent.name}, ${cat.name}` : cat.name, facts });
  return res.ok ? { ok: true, data: res.value } : res;
}

const WELLNESS_SLUG = "health-wellness";
const isWellness = (cat: { slug: string; parent: unknown } | null) => !cat || cat.slug === WELLNESS_SLUG || (cat.parent as { slug: string } | null)?.slug === WELLNESS_SLUG;

/**
 * Drafts the line under a product's name on its card (Admin, Products, Card descriptions), from
 * the product's own record read here, never from the browser (lib/ai.ts). The draft is only
 * offered: nothing is saved until staff tick it and publish. Health and wellness products are
 * refused: their wording is typed from the label.
 */
export async function draftCardLine(productId: string): Promise<ActionResult<string>> {
  if (!(await can("products.edit"))) return { ok: false, error: "You do not have permission to edit products." };
  const supabase = await createClient();
  const { data: p } = await supabase.from("products")
    .select("name, description, benefits, details, brand:brands(name), category:categories(slug, name, parent:parent_id(slug, name))").eq("id", productId).maybeSingle();
  if (!p) return { ok: false, error: "Product not found." };
  const brand = (p.brand as unknown as { name: string } | null)?.name ?? null;
  const cat = p.category as unknown as { slug: string; name: string; parent: { slug: string; name: string } | null } | null;
  if (isWellness(cat)) return { ok: false, error: "Health and wellness wording is typed from the product's label, not written by AI." };
  const family = familyOf(cat!.slug, cat!.parent?.slug);
  const facts = Object.entries((p.details ?? {}) as Record<string, unknown>)
    .filter(([k, v]) => k in FIELDS && k !== "short_description" && k !== "description" && typeof v === "string" && v.trim())
    .map(([k, v]): [string, string] => [fieldLabel(family, k as FieldId), (v as string).trim().slice(0, 600)]);
  const benefits = ((p.benefits ?? []) as string[]).filter(Boolean).join("; ");
  if (benefits) facts.push([fieldLabel(family, "benefits"), benefits.slice(0, 600)]);
  if (p.description?.trim()) facts.push(["About this product", p.description.trim().slice(0, 600)]);
  const res = await aiDescribeProduct({ name: p.name, brand, category: cat!.parent ? `${cat!.parent.name}, ${cat!.name}` : cat!.name, facts });
  if (!res.ok) return res;
  const line = res.value.short_description.replace(/&/g, "and").trim().slice(0, 150);
  return line.length >= 3 ? { ok: true, data: line } : { ok: false, error: "Sparkle AI gave no line for this product. Try again, or type one." };
}

/**
 * Publishes the card lines staff ticked: each becomes the product's short description
 * (`products.details.short_description`) and the product is marked checked. Returns how many.
 */
export async function publishCardLines(items: { id: string; text: string }[]): Promise<ActionResult<number>> {
  if (!(await can("products.edit"))) return { ok: false, error: "You do not have permission to edit products." };
  const lines = (Array.isArray(items) ? items : []).slice(0, 50)
    .map((i) => ({ id: String(i?.id ?? ""), text: String(i?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 150) })).filter((i) => i.id && i.text.length >= 3);
  if (!lines.length) return { ok: false, error: "Tick at least one line first." };
  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("products").select("id, details, category:categories(slug, parent:parent_id(slug))").in("id", lines.map((l) => l.id));
  if (error) return fail(error);
  let saved = 0;
  for (const line of lines) {
    const row = rows?.find((r) => r.id === line.id);
    if (!row || isWellness(row.category as unknown as { slug: string; parent: unknown } | null)) continue;
    const { error: failed } = await supabase.from("products")
      .update({ details: { ...((row.details ?? {}) as ProductDetails), short_description: line.text }, words_checked_at: new Date().toISOString() }).eq("id", line.id);
    if (failed) return saved ? { ok: false, error: `${saved} published, then one could not be saved: ${failed.message}` } : fail(failed);
    saved += 1;
  }
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return saved ? { ok: true, data: saved } : { ok: false, error: "None of those products could be changed." };
}

/** Marks products checked with their words left as they are (Card descriptions, "Keep as it is"). */
export async function keepCardLines(ids: string[]): Promise<ActionResult> {
  if (!(await can("products.edit"))) return { ok: false, error: "You do not have permission to edit products." };
  const supabase = await createClient();
  const { error } = await supabase.from("products").update({ words_checked_at: new Date().toISOString() }).in("id", (Array.isArray(ids) ? ids : []).slice(0, 50).map(String));
  if (error) return fail(error);
  revalidatePath("/admin/products/descriptions");
  return { ok: true, data: undefined };
}

/**
 * The report on screen, in plain words (lib/ai.ts). The figures are read again here from the same
 * report as the page (loadReport), never taken from the browser. `detailed` uses the dearer model
 * and is for the Admin only; the database refuses it for anyone else.
 */
export async function summariseReport(params: ReportParams, detailed: boolean): Promise<ActionResult<{ points: string[]; fromCache: boolean }>> {
  if (!(await can("reports.view"))) return { ok: false, error: "You do not have permission to see reports." };
  const doc = reportDoc(await loadReport(params));
  const figures = [
    `${doc.title}. ${doc.rangeLabel}.${doc.filters.map(([l, v]) => ` ${l}: ${v}.`).join("")}`,
    ...doc.kpis.map((k) => `${k.label}: ${k.value}${k.change != null ? ` (${k.change === 0 ? "the same as" : `${k.change > 0 ? "up" : "down"} ${Math.abs(k.change)}% against`} the period before)` : ""}`),
    ...doc.sections.map((sec) => `${sec.title} (${sec.columns.map((c) => c.label).join(" | ")}):\n${sec.rows.slice(0, 6).map((r) => r.map((v, i) => (typeof v !== "number" ? v : sec.columns[i]?.kind === "kes" ? `KES ${v.toLocaleString("en-KE")}` : sec.columns[i]?.kind === "pct" ? `${v}%` : v.toLocaleString("en-KE"))).join(" | ")).join("\n")}`),
  ].join("\n");
  const res = await aiReportInsight(figures, `${doc.title}, ${doc.rangeLabel}`, detailed);
  if (!res.ok) return res;
  const points = res.value.split("\n").map((l) => l.replace(/^[-•*\s]+/, "").trim()).filter(Boolean).slice(0, 6);
  return { ok: true, data: { points, fromCache: res.fromCache } };
}

/** Settings: the AI's switches, models and monthly spending limit. The database lets only the Admin save. */
export async function saveAiSettings(form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const { error } = await supabase.rpc("ai_settings_save", {
    p_enabled: form.get("enabled") === "on", p_default_model: text("default_model"), p_complex_model: text("complex_model"), p_image_model: text("image_model"),
    p_monthly_limit_usd: Number(text("monthly_limit_usd")), p_describe_on: form.get("describe_on") === "on", p_studio_on: form.get("studio_on") === "on",
    p_insights_on: form.get("insights_on") === "on", p_assistant_on: form.get("assistant_on") === "on",
  });
  if (error) return fail(error);
  revalidatePath("/admin/settings");
  return { ok: true, data: undefined };
}

/**
 * Adds uploaded photos to a product (Admin → Products → More → Bulk add photos). Only files in our bucket are
 * accepted; existing photos stay first, duplicates are skipped, and a product keeps at most 10.
 */
const PAGE_PHOTO_PROBLEM = {
  invalid: "That link can't be used. Paste a web address that starts with https://.",
  blocked: "That website blocks other sites from reading it, so its photo can't be fetched. Save the photo to your phone or computer, then tap Add product photos and pick it.",
  none: "No photo was found on that page. Open the page, save the photo, then tap Add product photos and pick it.",
  unreachable: "That page didn't open. Check the link, or save the photo and upload it instead.",
};

/**
 * The main photo behind a pasted link that isn't itself a picture: a shop's product page, or a
 * Google ad or Google Images link (lib/page-photo.ts). Staff only, as it makes the server fetch a page.
 */
export async function findPagePhoto(link: string): Promise<ActionResult<{ photo: string }>> {
  const profile = await getProfile();
  if (!profile || profile.role === "customer") return { ok: false, error: "Only staff can add product photos." };
  const res = await lookUpPagePhoto(link);
  return res.ok ? { ok: true, data: { photo: res.photo } } : { ok: false, error: PAGE_PHOTO_PROBLEM[res.reason] };
}

/**
 * Adds uploaded photos to a product, in place of any stock photo it had. `optionPhotos` names photos that were matched to one option (by its SKU or
 * shelf code, e.g. the 400 ml bottle): each also becomes that option's own photo, if it has none yet.
 */
export async function addProductPhotos(productId: string, urls: string[], optionPhotos: { sku: string; url: string }[] = []): Promise<ActionResult<{ count: number }>> {
  const prefix = process.env.NEXT_PUBLIC_SUPABASE_URL + PHOTO_PREFIX;
  if (!urls.length || urls.some((u) => !u.startsWith(prefix))) return { ok: false, error: "Only photos uploaded here can be added." };
  const supabase = await createClient();
  const { data: product, error } = await supabase.from("products").select("image_urls").eq("id", productId).maybeSingle();
  if (error) return fail(error);
  if (!product) return { ok: false, error: "Product not found." };
  // The product's own photos replace a stock photo that was standing in for them.
  const own = ((product.image_urls ?? []) as string[]).filter((u) => !isStockPhoto(u));
  const photos = [...new Set([...own, ...urls])].slice(0, 10);
  const { data, error: saveError } = await supabase.from("products").update({ image_urls: photos, updated_at: new Date().toISOString() }).eq("id", productId).select("id");
  if (saveError) return fail(saveError);
  if (!data?.length) return { ok: false, error: "Only staff can add product photos." };
  for (const { sku, url } of optionPhotos.filter((o) => photos.includes(o.url))) {
    const { error: optionError } = await supabase.from("product_variants").update({ image_url: url })
      .eq("product_id", productId).eq("sku", sku).is("image_url", null);
    if (optionError) return fail(optionError);
  }
  return { ok: true, data: { count: photos.length } };
}

/** Saves a product; afterwards deletes uploaded photos that were removed from it (only files in our bucket). */
export async function updateProduct(id: string, input: ProductInput, previousPhotos: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_product", { p_id: id, p_product: input.product, p_variants: input.variants });
  if (error) return fail(error);
  const removed = previousPhotos.filter((u) => !input.product.images.includes(u) && u.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL + PHOTO_PREFIX))
    .map((u) => decodeURIComponent(u.slice((process.env.NEXT_PUBLIC_SUPABASE_URL + PHOTO_PREFIX).length)));
  if (removed.length) await supabase.storage.from("product-images").remove(removed);
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Sets (or clears) a customer's KRA PIN for their tax invoices. */
export async function setCustomerKraPin(customerId: string, pin: string): Promise<ActionResult> {
  const value = pin.trim().toUpperCase();
  if (value && !KRA_PIN.test(value)) return { ok: false, error: "A KRA PIN is a letter, 9 digits and a letter, e.g. A012345678Z." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ kra_pin: value || null }).eq("id", customerId).eq("role", "customer").select("id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: "Customer not found." };
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, data: undefined };
}

/** Gives a customer online access: their email plus a temporary password that staff share privately. */
export async function setCustomerLogin(customerId: string, formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_customer_login", {
    p_customer_id: customerId, p_email: text(formData, "email"), p_password: String(formData.get("password") ?? ""),
  });
  if (error) return fail(error);
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, data: undefined };
}

export async function createPromotion(formData: FormData): Promise<ActionResult> {
  const name = text(formData, "name");
  const code = text(formData, "code").toUpperCase().replace(/\s+/g, "");
  const type = formData.get("discount_type") === "fixed" ? "fixed" : "percentage";
  const value = Number(formData.get("discount_value"));
  const minimum = Number(formData.get("minimum_order_amount") || 0);
  const starts = text(formData, "starts_at");
  const ends = text(formData, "ends_at");
  if (!name) return { ok: false, error: "Enter a name for the promotion." };
  if (!/^[A-Z0-9]{3,20}$/.test(code)) return { ok: false, error: "The code needs 3 to 20 letters or numbers, e.g. SPARKLE10." };
  if (!(value > 0) || (type === "percentage" && value > 90)) return { ok: false, error: type === "percentage" ? "Enter a discount between 1% and 90%." : "Enter a discount amount in KES." };
  if (!(minimum >= 0)) return { ok: false, error: "The minimum order can't be negative." };
  // Dates are entered as Nairobi calendar days: from the start of the first day to the end of the last.
  const startsAt = starts ? new Date(`${starts}T00:00:00+03:00`) : new Date();
  const endsAt = ends ? new Date(`${ends}T23:59:59+03:00`) : null;
  if (endsAt && endsAt <= startsAt) return { ok: false, error: "The end date must be after the start date." };

  const supabase = await createClient();
  const { error } = await supabase.from("promotions").insert({
    name, code, description: text(formData, "description") || null, discount_type: type, discount_value: value,
    minimum_order_amount: minimum, starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() ?? null,
    is_active: formData.get("is_active") === "on",
  });
  if (error) return error.code === "23505" ? { ok: false, error: `The code ${code} is already used by another promotion.` } : fail(error);
  revalidatePath("/admin/promotions");
  return { ok: true, data: undefined };
}

/** Saves a negotiated price for one customer and product code (RLS: staff only). */
export async function setCustomerPrice(customerId: string, formData: FormData): Promise<ActionResult> {
  const sku = text(formData, "sku").toUpperCase();
  const amount = Number(formData.get("amount"));
  if (!(amount > 0)) return { ok: false, error: "Enter a price in KES." };
  const supabase = await createClient();
  const { data: variant } = await supabase.from("product_variants").select("id").eq("sku", sku).maybeSingle();
  if (!variant) return { ok: false, error: `No product with code ${sku}.` };
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("customer_prices").upsert({
    customer_id: customerId, variant_id: variant.id, amount, note: text(formData, "note") || null, created_by: user?.id ?? null, updated_at: new Date().toISOString(),
  });
  if (error) return fail(error);
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, data: undefined };
}

export async function removeCustomerPrice(customerId: string, variantId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("customer_prices").delete().eq("customer_id", customerId).eq("variant_id", variantId);
  if (error) return fail(error);
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, data: undefined };
}

// M-Pesa (Admin → Payments, docs/mpesa.md) ---------------------------------------------------

export type IntegrationForm = {
  environment: "sandbox" | "production"; kind: "till" | "paybill"; shortcode: string; payTo: string;
  /** Blank: keep the one already in use. */
  key: string; secret: string; passkey: string;
};

/**
 * Settings, Payment integration: saves the shop's M-Pesa details. The Consumer Key and Secret are
 * tried with Safaricom first, so a mistyped key never replaces one that works. The three keys are
 * encrypted here and never sent back to the browser.
 */
export async function savePaymentIntegration(form: IntegrationForm): Promise<ActionResult> {
  if (!(await can("settings.mpesa"))) return { ok: false, error: "You are not allowed to change M-Pesa settings." };
  const digits = (v: string) => v.replace(/\s/g, "");
  const shortcode = digits(form.shortcode), payTo = digits(form.payTo);
  const key = form.key.trim(), secret = form.secret.trim(), passkey = form.passkey.trim();
  if (form.environment !== "sandbox" && form.environment !== "production") return { ok: false, error: "Choose Live or Sandbox." };
  if (!/^\d{4,10}$/.test(shortcode)) return { ok: false, error: form.kind === "till" ? "Enter the store number: digits only." : "Enter the paybill number: digits only." };
  if (form.kind === "till" && !/^\d{4,10}$/.test(payTo)) return { ok: false, error: "Enter the till number: digits only." };
  const accepted = await keysAccepted({ environment: form.environment, key: key || undefined, secret: secret || undefined });
  if (!accepted.ok) {
    return { ok: false, error: `Safaricom did not accept the Consumer Key and Secret for ${form.environment === "sandbox" ? "Sandbox" : "Live"}. Nothing was changed. Check them and try again.` };
  }
  const changes: Record<string, string> = {
    environment: form.environment, shortcode, pay_to: form.kind === "till" ? payTo : "",
    transaction_type: form.kind === "till" ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
  };
  try {
    if (key) { changes.consumer_key_enc = seal(key); changes.consumer_key_hint = hintOf(key); }
    if (secret) { changes.consumer_secret_enc = seal(secret); changes.consumer_secret_hint = hintOf(secret); }
    if (passkey) { changes.passkey_enc = seal(passkey); changes.passkey_hint = hintOf(passkey); }
  } catch (e) {
    return fail(e);
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_integration_save", { p_changes: changes });
  if (error) return fail(error);
  revalidateTag(PAYMENT_INTEGRATION_TAG); revalidatePath("/admin", "layout");
  return { ok: true, data: undefined };
}

/** Settings, Payment integration: does Safaricom accept the keys in use, right now? */
export async function checkMpesaConnection(): Promise<ActionResult> {
  if (!(await can("settings.mpesa"))) return { ok: false, error: "You are not allowed to change M-Pesa settings." };
  const accepted = await keysAccepted();
  return accepted.ok ? { ok: true, data: undefined } : { ok: false, error: `Safaricom did not accept the keys: ${accepted.error}` };
}

/** Settings, Payment integration: has Safaricom reported a payment with this M-Pesa code to us? Only reads. */
export async function checkMpesaCode(code: string): Promise<ActionResult<{ found: boolean; amount?: number; status?: string; at?: string }>> {
  if (!(await can("settings.mpesa"))) return { ok: false, error: "You are not allowed to change M-Pesa settings." };
  const receipt = code.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]{9}$/.test(receipt)) return { ok: false, error: "An M-Pesa code is 10 letters and numbers, e.g. VA1BX8X1S6." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("payment_transactions").select("amount, status, created_at").eq("mpesa_receipt", receipt).maybeSingle();
  if (error) return fail(error);
  return { ok: true, data: data ? { found: true, amount: Number(data.amount), status: data.status, at: data.created_at } : { found: false } };
}

/** Admins: a real KES 1 or KES 10 M-Pesa payment for a test order (orders.is_test), sent to `phone`. */
export async function startPaymentTest(amount: number, phone: string): Promise<ActionResult<{ orderId: string; orderNumber: string }>> {
  if (!(await can("settings.mpesa"))) return { ok: false, error: "You are not allowed to change M-Pesa settings." };
  if (!(await mpesaSetup()).ready) return { ok: false, error: "M-Pesa isn't set up yet. Finish Settings, Payment integration first." };
  if (!msisdn(phone)) return { ok: false, error: "Enter a Safaricom number, e.g. 0712 345 678." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("payment_create_test_order", { p_amount: amount, p_phone: phone })
    .single<{ order_id: string; order_number: string }>();
  if (error) return fail(error);
  const sent = await startMpesaPayment(data.order_id, phone);
  revalidatePath("/admin/payments");
  if (!sent.ok) return { ok: false, error: `${data.order_number}: ${sent.error}` };
  return { ok: true, data: { orderId: data.order_id, orderNumber: data.order_number } };
}

/** Admins: real M-Pesa at checkout on or off. On needs the set-up complete and one successful test. */
export async function setMpesaLive(on: boolean): Promise<ActionResult> {
  if (!(await can("settings.mpesa"))) return { ok: false, error: "You are not allowed to change M-Pesa settings." };
  if (on && !(await mpesaSetup()).ready) return { ok: false, error: "M-Pesa isn't set up yet." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_set_live", { p_on: on });
  if (error) return fail(error);
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Settings: the automatic visit that keeps the site's server awake, on or off (store_settings.keep_awake). */
export async function setKeepAwake(on: boolean): Promise<ActionResult> {
  if (!(await can("settings.shop"))) return { ok: false, error: "Only an admin can change this." };
  const supabase = await createClient();
  // Row level security lets only the Admin update the settings row.
  const { data, error } = await supabase.from("store_settings").update({ keep_awake: on }).not("id", "is", null).select("id");
  if (error) return fail(error);
  if (!data?.length) return { ok: false, error: "Only an admin can change this." };
  revalidatePath("/", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Admins: registers the C2B confirmation/validation URLs for the shortcode with Safaricom. */
export async function registerC2b(): Promise<ActionResult<{ message: string }>> {
  if (!(await can("settings.mpesa"))) return { ok: false, error: "You are not allowed to change M-Pesa settings." };
  if (!(await mpesaSetup()).ready) return { ok: false, error: "M-Pesa isn't set up yet." };
  try {
    const res = await registerC2bUrls();
    await createServiceClient().rpc("payment_log", { p_kind: "c2b_register", p_outcome: res.ok ? "registered" : "failed", p_payload: res.log, p_source_ip: null });
    return res.ok ? { ok: true, data: { message: res.message } } : { ok: false, error: `Safaricom said: ${res.message}` };
  } catch (e) {
    return fail(e);
  }
}

/** Staff: a received M-Pesa payment that matched nothing pays this order. */
export async function linkPayment(transactionId: string, orderNumber: string, note?: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_link", { p_transaction_id: transactionId, p_order_number: orderNumber, p_note: note || null });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/** Staff: an unmatched payment was dealt with another way (e.g. refunded); the note says how. */
export async function resolvePayment(transactionId: string, note: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("payment_resolve", { p_transaction_id: transactionId, p_note: note });
  if (error) return fail(error);
  revalidatePath("/admin", "layout"); revalidateTag(CATALOG_TAG);
  return { ok: true, data: undefined };
}

/**
 * Names already in the catalogue that match what is being typed in Add Product (ten at most), so
 * staff can pick one to start from and can see when the product is already there. A plain query:
 * no AI is asked for this (AGENTS §10 rule 20).
 */
export async function suggestProductNames(typed: string, exceptId?: string): Promise<ActionResult<{ id: string; name: string; category: string }[]>> {
  if (!(await can("products.edit"))) return { ok: false, error: "You do not have permission to edit products." };
  const q = typed.trim().slice(0, 60).replace(/[%_\\,()]/g, " ").trim();
  if (q.length < 2) return { ok: true, data: [] };
  const supabase = await createClient();
  const find = (pattern: string) => {
    const query = supabase.from("products").select("id, name, category:categories(name)").ilike("name", pattern).order("name").limit(10);
    return exceptId ? query.neq("id", exceptId) : query;
  };
  // Names that start with what was typed come first, then names that hold it anywhere.
  const [starts, holds] = await Promise.all([find(`${q}%`), find(`%${q}%`)]);
  if (starts.error || holds.error) return { ok: false, error: "The names could not be loaded." };
  const seen = new Set<string>();
  const data = [...(starts.data ?? []), ...(holds.data ?? [])]
    .filter((r) => !seen.has(r.id) && seen.add(r.id)).slice(0, 10)
    .map((r) => ({ id: r.id, name: r.name, category: (r.category as unknown as { name: string } | null)?.name ?? "" }));
  return { ok: true, data };
}
