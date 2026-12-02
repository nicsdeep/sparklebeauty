import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Finds the main photo behind a pasted link (Add/Edit Product photo box, via findPagePhoto in
// app/admin/actions.ts). Links that wrap another address are unwrapped first (Google ad clicks carry
// the shop page in `adurl`, Google Images results the photo itself in `imgurl`). Otherwise the page is
// fetched and its main photo read from the tags shops set for link previews (og:image, twitter:image)
// or from its product data (JSON-LD "image").
// The server fetches what someone pasted, so it only follows https links to public internet addresses
// (each redirect is checked), gives up after 8 seconds and reads at most 2 MB.

export type PagePhoto = { ok: true; photo: string } | { ok: false; reason: "invalid" | "blocked" | "none" | "unreachable" };

const WRAPPERS = ["imgurl", "mediaurl", "adurl", "url", "u", "dest", "destination", "redirect", "redirect_url", "target"];
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 2_000_000;

/** The https address a wrapper link points to (one level at a time), or the link itself. */
export function unwrapLink(link: string): URL | null {
  let url: URL;
  try { url = new URL(link); } catch { return null; }
  for (let depth = 0; depth < 3; depth++) {
    const inner = WRAPPERS.map((k) => url.searchParams.get(k)).find((v) => v && /^https?:\/\//i.test(v));
    if (!inner) break;
    try { url = new URL(inner); } catch { break; }
  }
  if (url.protocol === "http:") url.protocol = "https:";
  return url.protocol === "https:" ? url : null;
}

/** Loopback, private, link-local, carrier-grade NAT, multicast and other non-public addresses. */
function isPrivate(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9")
    || v6.startsWith("fea") || v6.startsWith("feb") || v6.startsWith("ff");
}

async function isPublicHost(host: string): Promise<boolean> {
  const bare = host.replace(/^\[|\]$/g, "");
  if (isIP(bare)) return !isPrivate(bare);
  if (bare === "localhost" || bare.endsWith(".localhost") || bare.endsWith(".internal") || bare.endsWith(".local")) return false;
  try {
    const found = await lookup(bare, { all: true });
    return found.length > 0 && found.every((a) => !isPrivate(a.address));
  } catch {
    return false;
  }
}

/** Reads `<meta>`/`<link>` attributes without a parser: enough for the few tags needed here. */
function tags(html: string, name: "meta" | "link") {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map(([tag]) => {
    const attrs: Record<string, string> = {};
    for (const [, k, , v1, v2, v3] of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[k.toLowerCase()] = (v1 ?? v2 ?? v3 ?? "").trim();
    return attrs;
  });
}

/** The page's main photo, in the order shops usually set it. */
export function photoFromHtml(html: string, pageUrl: string): string | null {
  const metas = tags(html, "meta");
  const meta = (key: string) => metas.find((m) => (m.property ?? m.name)?.toLowerCase() === key)?.content;
  const candidates = [meta("og:image:secure_url"), meta("og:image"), meta("og:image:url"), meta("twitter:image"), meta("twitter:image:src"),
    tags(html, "link").find((l) => l.rel?.toLowerCase() === "image_src")?.href];
  for (const [, json] of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const first = (v: unknown): string | undefined => typeof v === "string" ? v : Array.isArray(v) ? first(v[0]) : v && typeof v === "object" ? first((v as { url?: unknown }).url) : undefined;
      const walk = (n: unknown): string | undefined => {
        if (!n || typeof n !== "object") return undefined;
        if (Array.isArray(n)) { for (const x of n) { const f = walk(x); if (f) return f; } return undefined; }
        const o = n as Record<string, unknown>;
        return first(o.image) ?? walk(o["@graph"]);
      };
      candidates.push(walk(JSON.parse(json)));
    } catch { /* not valid JSON-LD */ }
  }
  for (const c of candidates) {
    if (!c) continue;
    try {
      const abs = new URL(c.replace(/&amp;/g, "&"), pageUrl);
      if (abs.protocol === "http:") abs.protocol = "https:";
      if (abs.protocol === "https:") return abs.href;
    } catch { /* not a URL */ }
  }
  return null;
}

/** Finds the photo behind a pasted link. */
export async function findPagePhoto(link: string): Promise<PagePhoto> {
  let url = unwrapLink(link.trim());
  if (!url) return { ok: false, reason: "invalid" };
  // A wrapper that pointed straight at a picture (e.g. Google Images' imgurl) needs no fetch.
  if (url.href !== link.trim() && /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url.pathname)) return { ok: true, photo: url.href };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!(await isPublicHost(url.hostname))) return { ok: false, reason: "invalid" };
      res = await fetch(url, {
        redirect: "manual", signal: controller.signal,
        headers: { "user-agent": "Mozilla/5.0 (compatible; SparkleBeautyPhotoFinder/1.0)", accept: "text/html,image/*;q=0.9,*/*;q=0.5" },
      });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!next) break;
      const moved = unwrapLink(new URL(next, url).href);
      if (!moved) return { ok: false, reason: "invalid" };
      url = moved;
    }
    if (!res) return { ok: false, reason: "unreachable" };
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) return { ok: true, photo: url.href };

    // Read at most MAX_BYTES of the page.
    const reader = res.body?.getReader();
    let html = "";
    if (reader) {
      const decoder = new TextDecoder();
      for (let size = 0; size < MAX_BYTES;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        html += decoder.decode(value, { stream: true });
      }
      reader.cancel().catch(() => {});
    }
    if (!res.ok) {
      // Bot checks (Cloudflare, Shopify and others) answer automated visitors with 403/429/503 pages.
      return { ok: false, reason: [401, 403, 429, 503].includes(res.status) || /verifying|just a moment|captcha/i.test(html) ? "blocked" : "unreachable" };
    }
    const photo = photoFromHtml(html, url.href);
    return photo ? { ok: true, photo } : { ok: false, reason: "none" };
  } catch {
    return { ok: false, reason: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}
