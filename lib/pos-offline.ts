// The POS opens with no internet on a computer where a team member opened it online in the last
// seven days (public/pos-sw.js keeps the page; docs/offline-pos.md). These are the browser's side.

const WORKER = "/pos-sw.js", CACHE_PREFIX = "sparkle-pos-";

/** The helper once it is running, for a first visit where it is still being installed. */
function started(registration: ServiceWorkerRegistration): Promise<ServiceWorker> {
  return new Promise((resolve, reject) => {
    const worker = registration.installing ?? registration.waiting;
    if (!worker) return reject(new Error("no helper"));
    const check = () => { if (worker.state === "activated") resolve(worker); else if (worker.state === "redundant") reject(new Error("helper replaced")); };
    worker.addEventListener("statechange", check);
    check();
  });
}

/** Starts the offline helper and tells it who the POS is kept for and which program files it runs. */
export async function keepPosForOffline(userId: string): Promise<void> {
  if (!("serviceWorker" in navigator) || !userId) return;
  try {
    // Not `serviceWorker.ready`: that waits for a helper covering the page this tab first loaded,
    // which is the sign-in page for someone who has just signed in, so it would never answer.
    const registration = await navigator.serviceWorker.register(WORKER, { scope: "/admin" });
    const worker = registration.active ?? (await started(registration));
    const files = [...new Set([
      ...[...document.querySelectorAll<HTMLScriptElement>("script[src]")].map((s) => s.src),
      ...[...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"], link[rel="preload"]')].map((l) => l.href),
      ...performance.getEntriesByType("resource").map((r) => r.name),
    ])].filter((u) => u.startsWith(location.origin) && /^\/(_next\/static|fonts|brand)\//.test(new URL(u).pathname));
    worker.postMessage({ type: "keep", userId, files });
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
