import { getStoreSettings } from "@/lib/store";
import { cookies } from "next/headers";
import { getProfile } from "@/lib/auth";
import { loadPosFirst } from "./catalog-data";
import { KEPT_COOKIE } from "./catalog-cache";
import { PosTerminal } from "./terminal";

export const metadata = { title: "POS" };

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
  return <PosTerminal store={store} cashier={me?.full_name ?? null} userId={me?.id ?? ""} version={Date.now()} first={first} />;
}
