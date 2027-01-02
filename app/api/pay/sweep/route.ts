import { mpesaSetup, verifyStk } from "@/lib/mpesa";
import { createServiceClient } from "@/lib/supabase/service";

// Settles M-Pesa prompts whose confirmation was lost (docs/mpesa.md). The database calls this
// every minute while a prompt has been waiting for more than a minute (payment_sweep_tick), with a
// one-time ticket only it can make. For each waiting prompt it asks Safaricom how it ended and
// records the answer through payment_stk_result(), like every other M-Pesa result: nothing is
// marked paid here unless Safaricom says so.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const ticket = new URL(request.url).searchParams.get("ticket") ?? "";
  if (!UUID.test(ticket)) return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const db = createServiceClient();
  const { data: valid } = await db.rpc("payment_sweep_ticket_use", { p_ticket: ticket });
  if (valid !== true) return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!(await mpesaSetup()).ready) return Response.json({ ok: true, checked: 0, note: "M-Pesa is not set up" });

  const { data: waiting } = await db.rpc("payment_sweep_pending");
  const ids = (waiting ?? []) as string[];
  const results = await Promise.all(ids.map((id) => verifyStk(db, id).catch(() => "error")));
  console.info(JSON.stringify({ event: "mpesa_sweep", checked: ids.length, results }));
  return Response.json({ ok: true, checked: ids.length }, { headers: { "Cache-Control": "no-store" } });
}
