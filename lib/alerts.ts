import { createServiceClient } from "@/lib/supabase/service";

// Error alerts (docs/PROJECT_STATE.md, Environment variables). Server-only: it uses the
// service-role client and the email key. Every failure is recorded in public.error_log; an email
// goes out when error_record() says so (once an hour per failure, six an hour in all) and
// RESEND_API_KEY and ALERT_EMAIL are set in Vercel. It never throws: reporting a failure must
// not cause another one.

const SITE = process.env.MPESA_CALLBACK_BASE_URL || "https://sparklebeauty.vercel.app";

/** True when the email part is set up (the address itself is never shown). */
export const alertEmailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL);

export async function reportError(input: { source: string; path?: string | null; message: string }): Promise<void> {
  try {
    const path = input.path?.split("?")[0] ?? null; // a query string can hold a name or a phone number
    const message = input.message.slice(0, 500);
    const { data: shouldEmail, error } = await createServiceClient().rpc("error_record", { p_source: input.source, p_path: path, p_message: message });
    if (error || !shouldEmail || !alertEmailReady()) return;
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.ALERT_FROM || "Sparkle alerts <onboarding@resend.dev>",
        to: [process.env.ALERT_EMAIL],
        subject: `Sparkle site error: ${message.slice(0, 80)}`,
        text: [`Something failed on the live site.`, ``, `What: ${message}`, `Where: ${input.source}${path ? ` ${path}` : ""}`,
          `When: ${new Date().toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} (Nairobi)`, ``,
          `The same failure is emailed at most once an hour. See them all: ${SITE}/devCH`].join("\n"),
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Nothing more can be done here; the failure is still in Vercel's logs.
  }
}
