"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GRID_COOKIE } from "@/lib/grid";

// The same conditions as the `product-grid` utility (app/globals.css).
const PHONE = "(width < 40rem), (pointer: coarse) and (height <= 500px)";
const DESKTOP = "(width >= 64rem) and (pointer: fine)";

/**
 * Tells the server how many product cards this screen shows per row, in a cookie, so a page holds
 * whole rows (`cardsPerPage()`). The browser's name alone can't tell: an iPad calls itself a Mac.
 * When the count on the page was for a different row size, the page is fetched again.
 */
export function GridColumns() {
  const router = useRouter();
  useEffect(() => {
    const phone = window.matchMedia(PHONE), desktop = window.matchMedia(DESKTOP);
    const sync = () => {
      const cols = phone.matches ? "2" : desktop.matches ? "7" : "3";
      const now = document.cookie.split("; ").find((c) => c.startsWith(`${GRID_COOKIE}=`))?.split("=")[1];
      if (now === cols) return;
      document.cookie = `${GRID_COOKIE}=${cols}; path=/; max-age=31536000; samesite=lax`;
      // A page is counted in rows of this size. On a first visit the server guessed from the
      // browser's name, which is only wrong for a tablet (an iPad calls itself a Mac).
      if (now || cols === "3") router.refresh();
    };
    sync();
    phone.addEventListener("change", sync);
    desktop.addEventListener("change", sync);
    return () => { phone.removeEventListener("change", sync); desktop.removeEventListener("change", sync); };
  }, [router]);
  return null;
}
