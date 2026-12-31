// The POS's offline helper (a service worker). It lets the POS open with no internet on a computer
// where a team member has already opened it online. It only ever answers under /admin, and only
// reads (GET): sales, payments and every other change still go to the server, or wait in the POS's
// own queue. It keeps the POS page, the program files it needs and the product photos seen.
// How it all works: docs/offline-pos.md.

const CACHE = "sparkle-pos-v1";
const PAGE = "/admin/pos";
const META = "/__pos-kept";
/** A kept POS page may be opened offline for this long after it was last opened online. */
const KEPT_FOR = 7 * 24 * 60 * 60 * 1000;
/** On a line that hangs rather than fails, the kept page is shown after this long. */
const SLOW = 8000;
const BLANK = Uint8Array.from(atob("R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="), (c) => c.charCodeAt(0));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("sparkle-pos-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

const isPage = (res) => res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html");

async function meta(cache) {
  const res = await cache.match(META);
  return res ? res.json() : null;
}

async function keptPage() {
  const cache = await caches.open(CACHE);
  const m = await meta(cache);
  if (!m || Date.now() - m.at > KEPT_FOR) return null;
  return cache.match(PAGE);
}

function notice(title, text) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>No internet · Sparkle Beauty</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff5f9;color:#2b2b33;font:16px/1.5 sans-serif}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.4rem;margin:0 0 .5rem}a,button{display:inline-block;margin:.75rem .25rem 0;padding:.7rem 1.2rem;border-radius:999px;border:1px solid #d81b72;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}a{background:#d81b72;color:#fff}button{background:#fff;color:#d81b72}</style></head>
<body><main><h1>${title}</h1><p>${text}</p><a href="${PAGE}">Open the POS</a><button onclick="location.reload()">Try again</button></main></body></html>`;
  return new Response(body, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}

// The POS page: the server's answer when there is one (and it is kept), the kept page when there is not.
async function posPage(request) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(request).then(async (res) => {
    if (isPage(res)) await cache.put(PAGE, res.clone());
    return res;
  });
  const kept = await keptPage();
  if (!kept) return fresh.catch(() => notice("No internet", "The POS is not saved on this computer. Connect, sign in and open the POS once; after that it opens without internet for 7 days."));
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(() => resolve(kept), SLOW); });
  return Promise.race([fresh.catch(() => kept), slow]).finally(() => clearTimeout(timer));
}

// Program files never change under the same address: keep the first copy.
async function programFile(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request.url, res.clone());
  return res;
}

// Photos: the kept copy at once; a photo never seen while online shows as an empty tile, not a broken one.
async function photo(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    const sameOrigin = new URL(request.url).origin === self.location.origin;
    const res = await fetch(sameOrigin ? request : new Request(request.url, { mode: "cors", credentials: "omit" }));
    if (res.ok) await cache.put(request.url, res.clone());
    return res;
  } catch {
    try { return await fetch(request); } catch { return new Response(BLANK, { headers: { "content-type": "image/gif" } }); }
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const here = url.origin === self.location.origin;
  if (request.mode === "navigate") {
    if (!here || !url.pathname.startsWith("/admin")) return;
    if (url.pathname === PAGE) { event.respondWith(posPage(request)); return; }
    event.respondWith(fetch(request).catch(() => notice("No internet", "This page needs a connection. The POS still works: sales are kept on this computer and sent when the connection returns.")));
    return;
  }
  if (here && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/pos/") || url.pathname === "/pos.webmanifest")) { event.respondWith(programFile(request)); return; }
  if (request.destination === "image") event.respondWith(photo(request));
});

// The open POS says who it is kept for and which program files it is running, so a first visit
// (opened before this helper was in charge) is kept as fully as a later one.
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "keep" || !data.userId) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const m = await meta(cache);
    try {
      // The page first: another person's page is never left behind, and a first visit has none yet.
      if (!m || m.userId !== data.userId || !(await cache.match(PAGE))) {
        const res = await fetch(PAGE, { credentials: "same-origin", headers: { accept: "text/html" } });
        if (!isPage(res)) return;
        await cache.put(PAGE, res);
      }
    } catch { return; /* offline: the last kept page and its date stand */ }
    await Promise.all((data.files || []).map(async (file) => {
      try {
        if (!(await cache.match(file))) { const res = await fetch(file); if (res.ok) await cache.put(file, res); }
      } catch { /* offline again: what is kept stays */ }
    }));
    await cache.put(META, new Response(JSON.stringify({ userId: data.userId, at: Date.now() }), { headers: { "content-type": "application/json" } }));
  })());
});
