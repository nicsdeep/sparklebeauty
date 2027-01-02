"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { cx } from "@/components/ui";

// The one Back button (Nicholas, 2027-01-02): the same button, in the same place at the top of
// every page of the shop, Admin and POS. It goes to the page the person was really on before
// (browser history, so search, filters, page number and scroll come back as they were). Someone
// who opened the page directly (a link in a message, a new tab) has no page before it here, so
// Back goes to the page one level up. Only a first page with nothing above it has no Back.

const KEY = "sparkle-trail";
const read = (): string[] => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const write = (trail: string[]) => { try { sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-50))); } catch { /* storage unavailable */ } };
const pathOf = (url: string) => url.split("?")[0];

// Set when the browser itself moved through history (its Back or Forward, or this button).
let moved = false;

/** Records the pages visited in this tab, in order. Mounted once, in the root layout. */
export function Trail() {
  const pathname = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    const onPop = () => { moved = true; };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const url = `${pathname}${params.size ? `?${params}` : ""}`;
    const wasMoved = moved;
    moved = false;
    // Signing in starts a new path: Back must never lead to the sign-in page.
    if (pathname === "/login" || pathname.startsWith("/login/")) { write([]); return; }
    const trail = read();
    if (trail[trail.length - 1] === url) return;
    // Back: step back along the trail.
    if (wasMoved && trail[trail.length - 2] === url) trail.pop();
    // The same page with other filters (search, page number, an open preview): not a new step.
    else if (trail.length && pathOf(trail[trail.length - 1]) === pathname) trail[trail.length - 1] = url;
    else trail.push(url);
    write(trail);
    window.dispatchEvent(new Event("sparkle-trail"));
  }, [pathname, params]);
  return null;
}

/** The page one level up, for someone who opened this page directly. Null: a first page. */
export function pageAbove(path: string, home: string): string | null {
  if (path === "/" || path === home) return null;
  const rules: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
    [/^\/admin\/orders\/([^/]+)\/receipt$/, (m) => `/admin/orders/${m[1]}`],
    [/^\/admin\/products\/[^/]+\/edit$/, "/admin/products"],
    [/^\/admin\/(pos\/sales|pos\/suspended|team\/roles)\/[^/]+$/, (m) => `/admin/${m[1]}`],
    [/^\/admin\/pos\/close$/, "/admin/pos/sales"],
    [/^\/admin\/(pos|team|settings|products|customers|promotions|orders|invoices)\/[^/]+$/, (m) => `/admin/${m[1]}`],
    [/^\/(admin\/.+|devCH)$/, home],
    [/^\/order\/([^/]+)\/[^/]+$/, (m) => `/order/${m[1]}`],
    [/^\/order\/[^/]+$/, "/account"],
    [/^\/product\/[^/]+$/, "/shop"],
    [/^\/checkout$/, "/cart"],
  ];
  for (const [re, to] of rules) {
    const m = path.match(re);
    if (m) return typeof to === "string" ? to : to(m);
  }
  return "/";
}

/**
 * Back. `home` is the person's first page in this part of the site: "/" in the shop, "/admin" for
 * the team, "/admin/pos" for someone who only sells.
 */
export function BackButton({ home = "/", className }: { home?: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [prev, setPrev] = useState<string | null>(null);
  useEffect(() => {
    const look = () => {
      const trail = read();
      const at = pathOf(trail[trail.length - 1] ?? "") === pathname ? trail.length - 2 : trail.length - 1;
      setPrev(at >= 0 ? trail[at] : null);
    };
    look();
    window.addEventListener("sparkle-trail", look);
    return () => window.removeEventListener("sparkle-trail", look);
  }, [pathname]);

  const above = pageAbove(pathname, home);
  const to = prev ?? above;
  if (!to) return null;
  return (
    <Link href={to} onClick={(e) => { if (prev) { e.preventDefault(); router.back(); } }} data-back
      className={cx("no-print inline-flex h-9 items-center gap-1 rounded-full border border-line bg-white pl-2 pr-3.5 text-sm font-semibold text-ink hover:border-brand-200 hover:text-brand-700", className)}>
      <ChevronLeft className="size-4" aria-hidden /> Back
    </Link>
  );
}
