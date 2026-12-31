// The POS opens with no internet on a computer where a team member opened it online in the last
// seven days (public/pos-sw.js keeps the page; docs/offline-pos.md). These are the browser's side.

const WORKER = "/pos-sw.js", CACHE_PREFIX = "sparkle-pos-";

/** Starts the offline helper and tells it who the POS is kept for and which program files it runs. */
export async function keepPosForOffline(userId: string): Promise<void> {
  if (!("serviceWorker" in navigator) || !userId) return;
  try {
    await navigator.serviceWorker.register(WORKER, { scope: "/admin" });
    const ready = await navigator.serviceWorker.ready;
    const files = [...new Set([
      ...[...document.querySelectorAll<HTMLScriptElement>("script[src]")].map((s) => s.src),
      ...[...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"], link[rel="preload"]')].map((l) => l.href),
      ...performance.getEntriesByType("resource").map((r) => r.name),
    ])].filter((u) => u.startsWith(location.origin) && /^\/(_next\/static|fonts|brand)\//.test(new URL(u).pathname));
    ready.active?.postMessage({ type: "keep", userId, files });
  } catch { /* no offline start on this browser: the POS works as before while it is open */ }
}

/** Signing out: the POS kept on this computer is removed, so nobody opens it as the person who left. */
export async function forgetPosOffline(): Promise<void> {
  try {
    for (const name of await caches.keys()) if (name.startsWith(CACHE_PREFIX)) await caches.delete(name);
  } catch { /* nothing kept */ }
}

/** True when the server answers. Asks for the helper's own small file, which needs no sign-in. */
export async function serverAnswers(): Promise<boolean> {
  try {
    const res = await fetch(WORKER, { method: "HEAD", cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}
