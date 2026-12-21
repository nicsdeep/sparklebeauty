// How an M-Pesa payment stands, in words a customer can read. Safe for the browser (no keys):
// the checkout pop-up reads the order and its latest prompt straight from the database (RLS lets a
// customer read their own) and turns them into one of these states. docs/mpesa.md

export type MpesaState = { status: "waiting" | "paid" | "cancelled" | "expired" | "failed"; reference?: string; message?: string };

/**
 * What the customer reads when an M-Pesa payment fails: plain words, never Safaricom's own text
 * (that stays in payment_transactions.result_desc and the audit trail for staff).
 */
export function stkFailureMessage(code: string | number | null | undefined) {
  switch (Number(code)) {
    case 1: return "Your M-Pesa balance isn't enough for this payment. No money was taken.";
    case 2001: return "The M-Pesa PIN entered was wrong. No money was taken. Please try again.";
    case 1001: return "Another M-Pesa payment is still in progress on this phone. Wait a minute, then try again. No money was taken.";
    default: return "M-Pesa couldn't complete this payment right now. No money was taken. Please try again in a few minutes, or contact the shop.";
  }
}

/** The STK Push request itself didn't reach the phone (Safaricom refused it or couldn't be reached). */
export const STK_NOT_SENT = "We couldn't send the M-Pesa request to your phone. No money was taken. Please try again in a few minutes, or contact the shop.";

/** The columns the state is worked out from. */
export const ORDER_PAYMENT_SELECT = "payment_status, payments(provider_reference, status)";
export const LATEST_PROMPT_SELECT = "status, checkout_request_id, created_at, checked_at, result_code";

type OrderRow = { payment_status: string; payments: { provider_reference: string | null; status: string }[] | null };
type PromptRow = { status: string; result_code: string | null } | null;

/** The order's payment and its latest STK prompt → the pop-up's state. */
export function mpesaState(order: OrderRow, prompt: PromptRow): MpesaState {
  if (order.payment_status === "paid") {
    return { status: "paid", reference: order.payments?.find((p) => p.status === "paid")?.provider_reference ?? undefined };
  }
  switch (prompt?.status) {
    case "cancelled": return { status: "cancelled" };
    case "timeout": return { status: "expired" };
    case "failed": return { status: "failed", message: prompt.result_code ? stkFailureMessage(prompt.result_code) : STK_NOT_SENT };
    case "unmatched": return { status: "failed", message: "We received a payment we couldn't match to this order automatically. The shop will check it and contact you; please don't pay again." };
    default: return { status: "waiting" };
  }
}
