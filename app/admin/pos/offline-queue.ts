import type { PosPaymentMethod } from "../actions";

// Offline POS sales (cash, and M-Pesa with the code the customer was sent) waiting to reach the server. They live only in this browser until synced.
// Each has a unique clientRef, so pos_complete_sale records it at most once even if a sync is
// retried after a dropped connection. The server re-checks stock and prices when it syncs;
// a sale that no longer fits the stock is kept here as a "conflict" for a manager to resolve,
// never forced through.

export type QueuedSale = {
  clientRef: string;
  offlineAt: string;
  customerId: string | null;
  customerName: string | null;
  items: { variant_id: string; quantity: number; name: string }[];
  discount: number;
  amountTendered: number;
  /** How it was paid, as the server takes it: cash is what was handed over; M-Pesa carries its code. Older entries have only `amountTendered` (cash). */
  payments?: { method: PosPaymentMethod; amount: number; phone?: string; reference?: string }[];
  /** Who took it. It is sent only under that person's sign-in. */
  by?: string;
  /** What the customer was charged at the till (from the server's price breaks). */
  chargedTotal: number;
  status: "pending" | "conflict";
  error?: string;
};

const KEY = "sparkle-pos-offline-v1";

export function loadQueue(): QueuedSale[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as QueuedSale[];
  } catch {
    return [];
  }
}

export function saveQueue(queue: QueuedSale[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(queue));
  } catch {
    // Storage full or blocked: the queue still lives in memory for this session.
  }
}
