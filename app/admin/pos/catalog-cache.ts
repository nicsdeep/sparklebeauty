import type { PosCatalog } from "./terminal";

// The POS's last product list, kept on this device so the POS opens at once instead of waiting
// for the whole list (about 3,600 options) to arrive. It is only the first picture: the POS still
// loads the list from the database straight away and replaces this, and the server checks price
// and stock again on every change to a sale and when it is paid. Customers are not kept here.
// With no internet it is what the POS sells from (stock labelled "last known"), for as long as the
// kept page may be opened offline: seven days (public/pos-sw.js).

/** Says this device holds this person's list, so the page need not send the first screen. Holds only the person's id. */
export const KEPT_COOKIE = "sparkle-pos-kept";

const DB = "sparkle-pos", STORE = "catalog", MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** The list this person last had on this device, or null (none, too old, or storage unavailable). */
export async function readCatalog(userId: string): Promise<PosCatalog | null> {
  try {
    const db = await open();
    const row = await new Promise<{ at: number; catalog: PosCatalog } | undefined>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(userId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return row && Date.now() - row.at < MAX_AGE ? row.catalog : null;
  } catch {
    return null;
  }
}

export async function writeCatalog(userId: string, catalog: PosCatalog): Promise<void> {
  try {
    const db = await open();
    db.transaction(STORE, "readwrite").objectStore(STORE).put({ at: Date.now(), catalog: { ...catalog, customers: [] } }, userId);
    db.close();
    document.cookie = `${KEPT_COOKIE}=${userId}; path=/admin/pos; max-age=${MAX_AGE / 1000}; samesite=lax`;
  } catch { /* storage unavailable: the POS just loads as before */ }
}
