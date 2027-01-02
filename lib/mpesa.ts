import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { savedIntegration, type SavedIntegration } from "@/lib/payment-integration";

// Safaricom Daraja (M-Pesa) client. Server only. The shop's details (environment, shortcode, till
// and the three keys) are the ones saved in Admin → Settings → Payment integration
// (lib/payment-integration.ts); one never saved there comes from the server's environment
// variables (none has a NEXT_PUBLIC_ prefix). Either way no key ever reaches the browser.
// docs/mpesa.md explains the set-up, the callback URLs and the KES 1 / KES 10 test.
//
// Nothing here marks an order paid. It sends requests to Safaricom and hands Safaricom's answers to
// the database (payment_stk_result / payment_c2b_record), which decides, idempotently.

const env = (name: string) => process.env[name]?.trim() || undefined;

type Config = {
  base: string; key?: string; secret?: string; passkey?: string; shortcode?: string; partyB?: string;
  transactionType: "CustomerBuyGoodsOnline" | "CustomerPayBillOnline";
};

/** Ours, not Safaricom's: where it reports to, and the secret in that address. Always from the server's environment. */
function callbackConfig() {
  return {
    callbackToken: env("MPESA_CALLBACK_TOKEN"),
    callbackBase: (env("MPESA_CALLBACK_BASE_URL") ?? "https://sparklebeauty.vercel.app").replace(/\/+$/, ""),
  };
}

const baseOf = (environment: "sandbox" | "production") => (environment === "sandbox" ? "https://sandbox.safaricom.co.ke" : "https://api.safaricom.co.ke");

/** The details in use: each is the one saved in Admin, or else the server's environment variable. */
function merge(saved: SavedIntegration): Config {
  const shortcode = saved.shortcode ?? env("MPESA_SHORTCODE");
  const transactionType = saved.transactionType ?? (env("MPESA_TRANSACTION_TYPE") === "CustomerBuyGoodsOnline" ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline");
  return {
    base: baseOf(saved.environment ?? (env("MPESA_ENV") === "sandbox" ? "sandbox" : "production")),
    key: saved.key ?? env("MPESA_CONSUMER_KEY"),
    secret: saved.secret ?? env("MPESA_CONSUMER_SECRET"),
    passkey: saved.passkey ?? env("MPESA_PASSKEY"),
    shortcode,
    // A till (Buy Goods) is paid to its till number; a paybill to the shortcode itself.
    partyB: saved.transactionType === "CustomerPayBillOnline" ? shortcode : saved.payTo ?? env("MPESA_PARTY_B") ?? shortcode,
    transactionType,
  };
}

const config = async () => merge(await savedIntegration());

/** What is set (never the values), for Admin → Settings → Payment integration. `saved`: set in Admin rather than by the engineer. */
export async function mpesaSetup() {
  const saved = await savedIntegration();
  const c = merge(saved), cb = callbackConfig();
  const checks = [
    { name: "MPESA_CONSUMER_KEY", label: "Consumer Key", ok: !!c.key, saved: !!saved.key },
    { name: "MPESA_CONSUMER_SECRET", label: "Consumer Secret", ok: !!c.secret, saved: !!saved.secret },
    { name: "MPESA_PASSKEY", label: "Passkey", ok: !!c.passkey, saved: !!saved.passkey },
    { name: "MPESA_SHORTCODE", label: "Shortcode", ok: !!c.shortcode, saved: !!saved.shortcode },
    { name: "MPESA_CALLBACK_TOKEN", label: "Callback address (engineer)", ok: (cb.callbackToken?.length ?? 0) >= 24, saved: false },
    { name: "SUPABASE_SERVICE_ROLE_KEY", label: "Server key (engineer)", ok: !!env("SUPABASE_SERVICE_ROLE_KEY"), saved: false },
  ];
  return {
    ready: checks.every((x) => x.ok),
    checks,
    environment: (c.base.includes("sandbox") ? "sandbox" : "production") as "sandbox" | "production",
    shortcode: c.shortcode ?? null,
    partyB: c.partyB ?? null,
    transactionType: c.transactionType,
    callbackBase: cb.callbackBase,
  };
}

/** The callback URLs to register with Safaricom; the secret token is masked unless `reveal`. */
export function callbackUrls(reveal = false) {
  const c = callbackConfig();
  const token = reveal ? c.callbackToken ?? "" : "<MPESA_CALLBACK_TOKEN>";
  return {
    stk: `${c.callbackBase}/api/pay/stk/callback/${token}`,
    confirmation: `${c.callbackBase}/api/pay/c2b/confirmation/${token}`,
    validation: `${c.callbackBase}/api/pay/c2b/validation/${token}`,
  };
}

/** The token in a callback URL matches MPESA_CALLBACK_TOKEN (compared in constant time). */
export function callbackTokenOk(token: string | undefined) {
  const expected = callbackConfig().callbackToken;
  if (!expected || expected.length < 24 || !token) return false;
  const a = Buffer.from(token), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** 0712 345 678, 254712345678 or +254 112 345 678 → 254712345678; anything else → null. */
export function msisdn(phone: string) {
  const d = phone.replace(/\D/g, "");
  const n = d.startsWith("254") ? d.slice(3) : d.startsWith("0") ? d.slice(1) : d;
  return /^[17]\d{8}$/.test(n) ? `254${n}` : null;
}

/** Daraja times (yyyyMMddHHmmss, Nairobi time) → Date. */
export function darajaTime(value: unknown) {
  const m = String(value ?? "").match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+03:00`).toISOString() : null;
}

const nairobiTimestamp = () => new Date(Date.now() + 3 * 3600_000).toISOString().replace(/[-:T]/g, "").slice(0, 14);

/** The request's sender, as Vercel reports it (kept in the audit trail). */
export function sourceIp(request: Request) {
  return request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

/**
 * Safaricom's published Daraja callback addresses. A callback from anywhere else is still recorded,
 * but never settles an order on its own: it waits for Safaricom's status query (the fallback).
 * Vercel sets x-real-ip / x-forwarded-for itself, so a caller can't fake them.
 */
const SAFARICOM_CALLBACK_IPS = new Set([
  "196.201.214.200", "196.201.214.206", "196.201.213.114", "196.201.214.207", "196.201.214.208", "196.201.213.44",
  "196.201.212.127", "196.201.212.138", "196.201.212.129", "196.201.212.136", "196.201.212.74", "196.201.212.69",
]);
export const fromSafaricom = (ip: string | null) => !!ip && SAFARICOM_CALLBACK_IPS.has(ip);

/**
 * A C2B notice that reached the right path with the wrong token (the address Safaricom holds is
 * registered once and can go stale): is it worth a line in the log? Only when it comes from
 * Safaricom's addresses or names our shortcode, so a stranger can't fill the log. What it carries is
 * not trusted or stored: only where it came from and which fields it had.
 */
export async function strayC2bNotice(ip: string | null, body: Record<string, unknown> | null) {
  const c = await config(), named = String(body?.BusinessShortCode ?? "");
  if (!fromSafaricom(ip) && !(named && (named === c.shortcode || named === c.partyB))) return null;
  return { note: "Reached the address with the wrong token: nothing was recorded or paid.", fromSafaricom: fromSafaricom(ip), fields: Object.keys(body ?? {}).slice(0, 20) };
}

/** The STK Push we sent, as recorded by payment_stk_record (what a success callback must match). */
export type SentPrompt = { status: string; merchant_request_id: string | null; amount: number | string; phone: string | null };

/**
 * May a success callback settle the payment by itself? Every check must pass: it came from
 * Safaricom's addresses, answers a prompt we sent that is still waiting (same CheckoutRequestID
 * and MerchantRequestID), for exactly the amount and phone we asked, with a well-formed M-Pesa
 * receipt code that isn't already in the ledger. (The token in the URL is checked before this; the database then re-checks the
 * order, the amount it owes and that the receipt code is new.) Returns which checks failed.
 */
export function callbackChecks(p: { ip: string | null; prompt: SentPrompt | null; merchantRequestId: unknown; amount: unknown; phone: unknown; receipt: unknown; receiptUsed?: boolean }) {
  const failed: string[] = [];
  if (!fromSafaricom(p.ip)) failed.push("source_ip");
  if (!p.prompt || p.prompt.status !== "pending") failed.push("prompt_not_waiting");
  else {
    if (!p.prompt.merchant_request_id || String(p.merchantRequestId ?? "") !== p.prompt.merchant_request_id) failed.push("merchant_request_id");
    if (p.amount === undefined || Number(p.amount) !== Number(p.prompt.amount)) failed.push("amount");
    if (!p.prompt.phone || String(p.phone ?? "") !== p.prompt.phone) failed.push("phone");
  }
  if (!/^[A-Z0-9]{10}$/.test(String(p.receipt ?? ""))) failed.push("receipt");
  else if (p.receiptUsed) failed.push("receipt_already_used");
  return failed;
}

let cachedToken: { value: string; expires: number; for: string } | null = null;

async function accessToken(c: Pick<Config, "base" | "key" | "secret">, fresh = false) {
  if (!c.key || !c.secret) throw new Error("M-Pesa is not set up (consumer key and secret).");
  // A token belongs to the keys and the environment it was issued for.
  const owner = `${c.base}|${c.key}|${c.secret.length}`;
  if (!fresh && cachedToken && cachedToken.for === owner && cachedToken.expires > Date.now()) return cachedToken.value;
  const res = await fetch(`${c.base}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${c.key}:${c.secret}`).toString("base64")}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: string | number } | null;
  if (!res.ok || !body?.access_token) throw new Error(`M-Pesa sign-in failed (HTTP ${res.status}).`);
  cachedToken = { value: body.access_token, expires: Date.now() + (Number(body.expires_in ?? 3599) - 120) * 1000, for: owner };
  return body.access_token;
}

/**
 * Does Safaricom accept this Consumer Key and Secret in this environment? Asked before new details
 * are saved, and by "Check connection". Given nothing, it checks the details in use.
 */
export async function keysAccepted(trial?: { environment: "sandbox" | "production"; key?: string; secret?: string }) {
  const c = await config();
  const using = trial ? { base: baseOf(trial.environment), key: trial.key ?? c.key, secret: trial.secret ?? c.secret } : c;
  try { await accessToken(using, true); return { ok: true as const }; } catch (e) { return { ok: false as const, error: (e as Error).message }; }
}

async function post(path: string, payload: Record<string, unknown>) {
  const c = await config();
  const res = await fetch(`${c.base}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(c)}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, ok: res.ok, body };
}

function stkPassword(c: Config) {
  if (!c.shortcode || !c.passkey) throw new Error("M-Pesa is not set up (shortcode and passkey).");
  const timestamp = nairobiTimestamp();
  return { timestamp, password: Buffer.from(`${c.shortcode}${c.passkey}${timestamp}`).toString("base64") };
}

export type StkPushResult =
  | { ok: true; merchantRequestId: string; checkoutRequestId: string; log: Record<string, unknown> }
  | { ok: false; error: string; log: Record<string, unknown> };

/** Sends the M-Pesa Express (STK Push) prompt to the customer's phone. */
export async function stkPush(p: { phone: string; amount: number; accountReference: string; description: string }): Promise<StkPushResult> {
  const c = await config(), cb = callbackConfig();
  // Logged in the audit trail; never the password (it contains the passkey).
  const log: Record<string, unknown> = {
    BusinessShortCode: c.shortcode, TransactionType: c.transactionType, Amount: p.amount, PartyA: p.phone, PartyB: c.partyB,
    AccountReference: p.accountReference,
  };
  try {
    if (!cb.callbackToken) throw new Error("M-Pesa is not set up (callback token).");
    const { timestamp, password } = stkPassword(c);
    const res = await post("/mpesa/stkpush/v1/processrequest", {
      BusinessShortCode: c.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: c.transactionType,
      Amount: p.amount,
      PartyA: p.phone,
      PartyB: c.partyB,
      PhoneNumber: p.phone,
      CallBackURL: callbackUrls(true).stk,
      AccountReference: p.accountReference.slice(0, 12),
      TransactionDesc: p.description.slice(0, 13),
    });
    log.response = res.body;
    log.http = res.status;
    if (res.ok && String(res.body.ResponseCode) === "0" && res.body.CheckoutRequestID) {
      return { ok: true, merchantRequestId: String(res.body.MerchantRequestID ?? ""), checkoutRequestId: String(res.body.CheckoutRequestID), log };
    }
    return { ok: false, error: String(res.body.errorMessage ?? res.body.ResponseDescription ?? "M-Pesa didn't accept the request."), log };
  } catch (e) {
    log.error = (e as Error).message;
    return { ok: false, error: "We couldn't reach M-Pesa. Please try again in a moment.", log };
  }
}

/** Asks Safaricom how an STK Push ended. resultCode null: still processing (or Safaricom couldn't say). */
export async function stkQuery(checkoutRequestId: string): Promise<{ resultCode: number | null; resultDesc: string; raw: Record<string, unknown> }> {
  try {
    const c = await config();
    const { timestamp, password } = stkPassword(c);
    const res = await post("/mpesa/stkpushquery/v1/query", {
      BusinessShortCode: c.shortcode, Password: password, Timestamp: timestamp, CheckoutRequestID: checkoutRequestId,
    });
    const code = res.body.ResultCode;
    if (res.ok && code !== undefined && code !== null && String(code) !== "") {
      return { resultCode: Number(code), resultDesc: String(res.body.ResultDesc ?? ""), raw: res.body };
    }
    return { resultCode: null, resultDesc: String(res.body.errorMessage ?? `HTTP ${res.status}`), raw: { http: res.status, ...res.body } };
  } catch (e) {
    return { resultCode: null, resultDesc: (e as Error).message, raw: { error: (e as Error).message } };
  }
}

/**
 * Confirms an STK Push with Safaricom's status query and records the answer. Called after a
 * success callback, and by the checkout's status check when no callback has arrived.
 */
export async function verifyStk(db: SupabaseClient, checkoutRequestId: string) {
  const q = await stkQuery(checkoutRequestId);
  const { data, error } = await db.rpc("payment_stk_result", {
    p_checkout_request_id: checkoutRequestId, p_kind: "stk_query", p_result_code: q.resultCode, p_result_desc: q.resultDesc,
    p_receipt: null, p_amount: null, p_phone: null, p_transaction_at: null, p_verified: q.resultCode === 0, p_payload: q.raw, p_source_ip: null,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Registers the C2B confirmation and validation URLs for the shortcode (Daraja C2B v2). */
export async function registerC2bUrls() {
  const c = await config();
  const urls = callbackUrls(true);
  if (!callbackConfig().callbackToken) throw new Error("M-Pesa is not set up (callback token).");
  const res = await post("/mpesa/c2b/v2/registerurl", {
    ShortCode: c.shortcode, ResponseType: "Completed", ConfirmationURL: urls.confirmation, ValidationURL: urls.validation,
  });
  // Safaricom answers success as "0" or, from this address, "00000000".
  const ok = res.ok && /^0+$/.test(String(res.body.ResponseCode ?? res.body.responseCode ?? ""));
  // The audit trail gets the URLs with the token masked.
  const masked = callbackUrls(false);
  return { ok, message: String(res.body.ResponseDescription ?? res.body.errorMessage ?? `HTTP ${res.status}`),
    log: { ShortCode: c.shortcode, ConfirmationURL: masked.confirmation, ValidationURL: masked.validation, http: res.status, response: res.body } };
}
