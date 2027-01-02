import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { unstable_cache } from "next/cache";
import { createServiceClient } from "@/lib/supabase/service";

// The shop's M-Pesa details as saved in Admin → Settings → Payment integration (the
// payment_integration table). Server only. The three Daraja keys are encrypted here before they
// are stored and decrypted here when the server talks to Safaricom; they are never sent to a
// browser. The encryption key is derived from the server's SUPABASE_SERVICE_ROLE_KEY, so a copy of
// the database alone does not reveal them (and if that key is ever replaced, the three keys are
// typed in again). docs/mpesa.md

export const PAYMENT_INTEGRATION_TAG = "payment-integration";

export type TransactionType = "CustomerBuyGoodsOnline" | "CustomerPayBillOnline";
export type SavedIntegration = {
  environment?: "sandbox" | "production"; shortcode?: string; payTo?: string; transactionType?: TransactionType;
  key?: string; secret?: string; passkey?: string;
};
type Row = {
  environment?: string | null; shortcode?: string | null; pay_to?: string | null; transaction_type?: string | null;
  consumer_key_enc?: string | null; consumer_secret_enc?: string | null; passkey_enc?: string | null;
};

function cipherKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  return Buffer.from(hkdfSync("sha256", secret, "sparkle-beauty", "payment-integration-v1", 32));
}

/** Encrypts a key for storage (AES-256-GCM, a fresh nonce each time). */
export function seal(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** The stored key, or undefined when there is none or it cannot be read (changed, or sealed with another key). */
export function unseal(sealed: string | null | undefined) {
  try {
    const [version, iv, tag, data] = (sealed ?? "").split(".");
    if (version !== "v1" || !iv || !tag || !data) return undefined;
    const decipher = createDecipheriv("aes-256-gcm", cipherKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8") || undefined;
  } catch {
    return undefined;
  }
}

/** How a key ends, for "ends in 4f2a" on the settings page. */
export const hintOf = (plain: string) => plain.slice(-4);

// Only the stored row (keys still encrypted) is remembered between requests; saving clears it.
const readRow = unstable_cache(async () => {
  const { data, error } = await createServiceClient().rpc("payment_integration_read");
  if (error) throw new Error(error.message);
  return (data ?? {}) as Row;
}, ["payment-integration-row"], { tags: [PAYMENT_INTEGRATION_TAG], revalidate: 300 });

/** What has been saved in Admin; a field never saved is absent, and the server's environment is used for it. */
export async function savedIntegration(): Promise<SavedIntegration> {
  let row: Row;
  try { row = await readRow(); } catch { return {}; }
  return {
    environment: row.environment === "sandbox" || row.environment === "production" ? row.environment : undefined,
    shortcode: row.shortcode || undefined,
    payTo: row.pay_to || undefined,
    transactionType: row.transaction_type === "CustomerBuyGoodsOnline" || row.transaction_type === "CustomerPayBillOnline" ? row.transaction_type : undefined,
    key: unseal(row.consumer_key_enc), secret: unseal(row.consumer_secret_enc), passkey: unseal(row.passkey_enc),
  };
}
