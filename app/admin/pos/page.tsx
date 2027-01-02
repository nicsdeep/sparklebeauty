import { getStoreSettings } from "@/lib/store";
import { cookies } from "next/headers";
import { getProfile } from "@/lib/auth";
import { loadPosFirst } from "./catalog-data";
import { KEPT_COOKIE } from "./catalog-cache";
import { PosTerminal } from "./terminal";
import { mpesaSetup } from "@/lib/mpesa";

// The POS can be installed as "Sparkle POS" (a desktop or home-screen icon): public/pos.webmanifest,
// with the icons in public/pos (the approved logo, whole, on a white square; AGENTS §10 rule 13).
export const metadata = {
  title: "POS",
  manifest: "/pos.webmanifest",
  appleWebApp: { capable: true, title: "Sparkle POS" },
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml", sizes: "any" }, apple: "/pos/icon-180.png" },
};

/**
 * The till. Its catalogue is loaded by the till itself from `/admin/pos/catalog` (see
 * catalog-data.ts), so this page stays small. The till opens at once from the list it last had on
 * this device (catalog-cache.ts) while the fresh one arrives. Live updates (LiveRefresh in the admin shell)
 * re-render the page in place; the new `version` makes the till reload stock and prices.
 *
 * A device that has no kept list (it says so with a cookie once it has one) is sent the first
 * screen, Frequently Sold, along with the page: the page itself is not held back for it, the first
 * screen follows in the same answer as soon as it is ready.
 */
export default async function PosPage() {
  const [store, me] = await Promise.all([getStoreSettings(), getProfile()]);
  const kept = !!me && (await cookies()).get(KEPT_COOKIE)?.value === me.id;
  const first = me && !kept ? loadPosFirst().catch(() => null) : null;
  // The number a customer pays from their own phone: the till (Buy Goods) or the paybill. Public, not a key.
  const mpesa = await mpesaSetup();
  const payTo = !mpesa.ready ? null : mpesa.transactionType === "CustomerBuyGoodsOnline" && mpesa.partyB ? { kind: "till" as const, number: mpesa.partyB } : mpesa.shortcode ? { kind: "paybill" as const, number: mpesa.shortcode } : null;
  return <PosTerminal store={store} cashier={me?.full_name ?? null} userId={me?.id ?? ""} version={Date.now()} first={first} payTo={payTo} />;
}
