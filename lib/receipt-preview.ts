"use server";

import { loadReceipt } from "@/lib/receipt-data";
import { getStoreSettings } from "@/lib/store";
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
