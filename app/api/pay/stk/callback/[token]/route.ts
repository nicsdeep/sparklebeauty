import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { callbackTokenOk, darajaTime, sourceIp, verifyStk } from "@/lib/mpesa";

// Safaricom's M-Pesa Express (STK Push) result. The callback alone never marks an order paid: its
// result is recorded (receipt code, phone, time), then, after answering Safaricom, its status query confirms it and the
// database settles the order (payment_stk_result: idempotent, a repeat changes nothing).
// docs/mpesa.md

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

  const { error } = await db.rpc("payment_stk_result", {
    p_checkout_request_id: checkoutRequestId,
    p_kind: "stk_callback",
    p_result_code: resultCode,
    p_result_desc: String(cb.ResultDesc ?? ""),
    p_receipt: value("MpesaReceiptNumber") ? String(value("MpesaReceiptNumber")) : null,
    p_amount: value("Amount") !== undefined ? Number(value("Amount")) : null,
    p_phone: value("PhoneNumber") ? String(value("PhoneNumber")) : null,
    p_transaction_at: darajaTime(value("TransactionDate")),
    p_verified: false,
    p_payload: body,
    p_source_ip: ip,
  });
  if (error) {
    console.error(JSON.stringify({ event: "mpesa_stk_callback", status: "db_error", message: error.message }));
    return Response.json({ ResultCode: 1, ResultDesc: "Try again" }, { status: 500 });
  }
  // Answer Safaricom at once (a slow answer makes it send the callback again), then confirm with its
  // status query. Safaricom may still be finishing the payment, so ask a few times; if it still
  // can't say, the checkout's status check or Admin → Payments asks later.
  if (resultCode === 0) {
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
