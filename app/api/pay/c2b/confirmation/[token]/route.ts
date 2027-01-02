import { createServiceClient } from "@/lib/supabase/service";
import { callbackTokenOk, darajaTime, sourceIp, strayC2bNotice } from "@/lib/mpesa";

// Safaricom's C2B confirmation: a customer paid the shortcode directly. Recorded once per M-Pesa
// code; it pays an order only when the account number is that order's number and the amount is
// exactly what it owes, otherwise it waits under Admin → Payments (payment_c2b_record). docs/mpesa.md

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!callbackTokenOk((await params).token)) {
    // Still refused, but a notice from Safaricom that used an old address leaves a trace, so it can be found.
    const stray = await strayC2bNotice(sourceIp(request), body);
    if (stray) await createServiceClient().rpc("payment_log", { p_kind: "c2b_confirmation", p_outcome: "wrong_address", p_payload: stray, p_source_ip: sourceIp(request) });
    return new Response("Not found", { status: 404 });
  }
  const db = createServiceClient();
  const name = [body?.FirstName, body?.MiddleName, body?.LastName].filter((x) => typeof x === "string" && x.trim()).join(" ");
  const { error } = await db.rpc("payment_c2b_record", {
    p_trans_id: body?.TransID ? String(body.TransID) : null,
    p_amount: body?.TransAmount !== undefined ? Number(body.TransAmount) : null,
    p_bill_ref: body?.BillRefNumber ? String(body.BillRefNumber) : null,
    p_phone: body?.MSISDN ? String(body.MSISDN) : null,
    p_name: name || null,
    p_transaction_at: darajaTime(body?.TransTime),
    p_payload: body ?? {},
    p_source_ip: sourceIp(request),
  });
  if (error) {
    console.error(JSON.stringify({ event: "mpesa_c2b_confirmation", status: "db_error", message: error.message }));
    return Response.json({ ResultCode: 1, ResultDesc: "Try again" }, { status: 500 });
  }
  return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
