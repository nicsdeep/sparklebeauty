import { createServiceClient } from "@/lib/supabase/service";
import { callbackTokenOk, sourceIp, strayC2bNotice } from "@/lib/mpesa";

// Safaricom's C2B validation (only called if Safaricom turned validation on for the shortcode).
// Every payment is accepted: an unknown account number is still the customer's money, so it is
// received and matched by staff later instead of being bounced. Logged for the audit trail.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!callbackTokenOk((await params).token)) {
    // Still refused, but a notice from Safaricom that used an old address leaves a trace, so it can be found.
    const stray = await strayC2bNotice(sourceIp(request), body);
    if (stray) await createServiceClient().rpc("payment_log", { p_kind: "c2b_validation", p_outcome: "wrong_address", p_payload: stray, p_source_ip: sourceIp(request) });
    return new Response("Not found", { status: 404 });
  }
  await createServiceClient().rpc("payment_log", { p_kind: "c2b_validation", p_outcome: "accepted", p_payload: body ?? {}, p_source_ip: sourceIp(request) });
  return Response.json({ ResultCode: "0", ResultDesc: "Accepted" });
}
