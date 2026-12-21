import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { callbackChecks, callbackTokenOk, darajaTime, sourceIp, verifyStk, type SentPrompt } from "@/lib/mpesa";

// Safaricom's M-Pesa Express (STK Push) result. A success callback settles the payment at once when
// it passes every check (secret token in the URL, Safaricom's callback IPs, the CheckoutRequestID and
// MerchantRequestID of a prompt we sent that is still waiting, the exact amount and phone, a
// well-formed receipt code not already in the ledger): payment_stk_result(p_verified => true). The database re-checks the
// order and the amount owed, and is idempotent (a repeat or a reused receipt code changes nothing).
// A success callback that fails any check is only recorded, and Safaricom's status query, run
// after answering, decides (the fallback). docs/mpesa.md

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Item = { Name?: string; Value?: unknown };

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!callbackTokenOk((await params).token)) return new Response("Not found", { status: 404 });
  const ip = sourceIp(request);
  const body = (await request.json().catch(() => null)) as { Body?: { stkCallback?: Record<string, unknown> } } | null;
  const cb = body?.Body?.stkCallback;
  const db = createServiceClient();
  const checkoutRequestId = typeof cb?.CheckoutRequestID === "string" ? cb.CheckoutRequestID : null;

  if (!cb || !checkoutRequestId || cb.ResultCode === undefined) {
    await db.rpc("payment_log", { p_kind: "stk_callback", p_outcome: "invalid", p_payload: body ?? {}, p_source_ip: ip });
    return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }
  const items = ((cb.CallbackMetadata as { Item?: Item[] } | undefined)?.Item ?? []);
  const value = (name: string) => items.find((i) => i.Name === name)?.Value;
  const resultCode = Number(cb.ResultCode);
  const receipt = value("MpesaReceiptNumber") ? String(value("MpesaReceiptNumber")) : null;

  // Only a success can settle; compare it with the prompt we sent.
  let failedChecks: string[] = ["not_success"];
  if (resultCode === 0) {
    const [{ data: prompt }, { count: receiptUses }] = await Promise.all([
      db.from("payment_transactions").select("status, merchant_request_id, amount, phone")
        .eq("checkout_request_id", checkoutRequestId).eq("source", "stk").maybeSingle<SentPrompt>(),
      db.from("payment_transactions").select("id", { count: "exact", head: true }).eq("mpesa_receipt", (receipt ?? "").toUpperCase()),
    ]);
    failedChecks = callbackChecks({ ip, prompt: prompt ?? null, merchantRequestId: cb.MerchantRequestID,
      amount: value("Amount"), phone: value("PhoneNumber"), receipt, receiptUsed: (receiptUses ?? 0) > 0 });
  }
  const verified = failedChecks.length === 0;

  const { data, error } = await db.rpc("payment_stk_result", {
    p_checkout_request_id: checkoutRequestId,
    p_kind: "stk_callback",
    p_result_code: resultCode,
    p_result_desc: String(cb.ResultDesc ?? ""),
    p_receipt: receipt,
    p_amount: value("Amount") !== undefined ? Number(value("Amount")) : null,
    p_phone: value("PhoneNumber") ? String(value("PhoneNumber")) : null,
    p_transaction_at: darajaTime(value("TransactionDate")),
    p_verified: verified,
    // Safaricom's message as received, plus which of our checks failed (kept for the audit trail).
    p_payload: resultCode === 0 ? { ...body, sparkle_checks: { verified, failed: failedChecks } } : body,
    p_source_ip: ip,
  });
  if (error) {
    console.error(JSON.stringify({ event: "mpesa_stk_callback", status: "db_error", message: error.message }));
    return Response.json({ ResultCode: 1, ResultDesc: "Try again" }, { status: 500 });
  }
  // Not settled by the callback itself (a check failed): answer Safaricom at once (a slow answer
  // makes it send the callback again), then confirm with its status query. Safaricom may still be
  // finishing the payment, so ask a few times; if it still can't say, the checkout's status check
  // or Admin → Payments asks later.
  if (resultCode === 0 && data !== "paid" && data !== "unmatched") {
    after(async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 2000));
        const status = await verifyStk(db, checkoutRequestId).catch((e: Error) => {
          console.error(JSON.stringify({ event: "mpesa_stk_verify", status: "failed", message: e.message }));
          return "error";
        });
        if (status !== "pending" && status !== "error") break;
      }
    });
  }
  return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
