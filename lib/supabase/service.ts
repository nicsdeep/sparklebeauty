import { createClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client with the service-role key, for work that has no signed-in user:
 * Safaricom's M-Pesa callbacks (app/api/pay/…), recording M-Pesa requests (lib/mpesa.ts) and
 * recording server errors (lib/alerts.ts). It calls only the payment_* and error_record database
 * functions granted to service_role; those re-check every
 * rule themselves. Never import this from a client component: SUPABASE_SERVICE_ROLE_KEY has no
 * NEXT_PUBLIC_ prefix, so it is never sent to the browser.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
