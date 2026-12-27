import { getStoreSettings } from "@/lib/store";
import { getProfile } from "@/lib/auth";
import { PosTerminal } from "./terminal";

export const metadata = { title: "POS" };

/**
 * The till. Its catalogue is loaded by the till itself from `/admin/pos/catalog` (see
 * catalog-data.ts), so this page stays small. The till opens at once from the list it last had on
 * this device (catalog-cache.ts) while the fresh one arrives. Live updates (LiveRefresh in the admin shell)
 * re-render the page in place; the new `version` makes the till reload stock and prices.
 */
export default async function PosPage() {
  const [store, me] = await Promise.all([getStoreSettings(), getProfile()]);
  return <PosTerminal store={store} cashier={me?.full_name ?? null} userId={me?.id ?? ""} version={Date.now()} />;
}
