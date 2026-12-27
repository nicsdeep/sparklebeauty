"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

/**
 * Back to Shop. A shopper who came here from a shop page goes back to that page as they left it
 * (same place, search and filters; the cart is kept anyway). Anyone else lands on the home page.
 */
export function BackToShop() {
  const router = useRouter();
  return (
    <Link href="/" onClick={(e) => {
      let from: URL | null = null;
      try { from = document.referrer ? new URL(document.referrer) : null; } catch { /* not an address */ }
      const shopPage = from && from.origin === location.origin && !/^\/(login|admin|devCH)(\/|$)/.test(from.pathname);
      if (shopPage && history.length > 1) { e.preventDefault(); router.back(); }
    }} className="mx-auto flex h-12 w-full items-center justify-center gap-1.5 rounded-full border border-brand-600 bg-white font-semibold text-brand-700 transition hover:bg-brand-50 sm:w-3/4">
      <ChevronLeft className="size-5" aria-hidden /> Back to Shop
    </Link>
  );
}
