"use server";

import { loadReceipt } from "@/lib/receipt-data";
import { getStoreSettings } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";
import type { ReceiptData } from "@/lib/receipt";
import type { StoreSettings } from "@/lib/store-types";

/**
 * The receipt of one order, for "Preview Receipt". Read with the person's own sign-in, so it
 * returns only a receipt they may already open (their own order, or any for staff who see orders).
 */
export async function receiptForPreview(orderId: string): Promise<{ ok: true; data: { receipt: ReceiptData; store: StoreSettings } } | { ok: false; error: string }> {
  const [receipt, store] = await Promise.all([loadReceipt({ id: orderId }), getStoreSettings()]);
  if (!receipt) return { ok: false, error: "This receipt can't be opened." };
  return { ok: true, data: { receipt, store } };
}

/**
 * A suspended sale as a slip, for its "Preview": the same paper as the receipt, marked not paid.
 * Read with the person's own sign-in (only staff who may see suspended sales get it). Prices are
 * the ones held when it was suspended, VAT included; the sale is priced again when it is paid.
 */
export async function suspensionForPreview(reference: string): Promise<{ ok: true; data: { receipt: ReceiptData; store: StoreSettings; id: string; active: boolean } } | { ok: false; error: string }> {
  const supabase = await createClient();
  const [{ data }, store] = await Promise.all([
    supabase.from("pos_suspensions")
      .select("id, reference, customer_name, discount_pct, notes, status, expires_at, created_at, by:profiles!pos_suspensions_created_by_fkey(full_name), pos_suspension_items(name, quantity, unit_price, variant:product_variants(sku))")
      .eq("reference", reference).maybeSingle(),
    getStoreSettings(),
  ]);
  if (!data) return { ok: false, error: "This suspended sale can't be opened." };
  const s = data as unknown as { id: string; reference: string; customer_name: string | null; discount_pct: number; notes: string | null; status: string; expires_at: string; created_at: string;
    by: { full_name: string | null } | null; pos_suspension_items: { name: string; quantity: number; unit_price: number; variant: { sku: string } | null }[] };
  const lines = s.pos_suspension_items.map((i) => ({ quantity: i.quantity, name: i.name, sku: i.variant?.sku ?? null, amount: Number(i.unit_price) * i.quantity }));
  const subtotal = lines.reduce((n, l) => n + l.amount, 0);
  const discount = Math.round((subtotal * Number(s.discount_pct)) / 100);
  const active = s.status === "active";
  return { ok: true, data: { id: s.id, active, store, receipt: {
    number: s.reference, issuedAt: s.created_at, cashier: s.by?.full_name ?? null, channel: "till", customer: s.customer_name ?? "Walk-in customer",
    lines, subtotal, discount, delivery: 0, tax: 0, vatLabel: "VAT", vatIncluded: true, total: subtotal - discount, payments: [], invoiceNumber: null, token: null,
    held: { until: s.expires_at, note: s.notes, active },
  } } };
}
