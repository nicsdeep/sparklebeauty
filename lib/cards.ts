import { headers } from "next/headers";
import { userAgent } from "next/server";
import { CARDS_PER_PAGE } from "@/components/shop/product-card";

/** Cards per desktop page or section: 5 per row, 2 rows (Nicholas, 2026-12-21). */
export const CARDS_PER_PAGE_WIDE = 10;

/**
 * How many product cards a page or home section shows: phones and tablets 3 per row, 3 rows (9);
 * desktops 5 per row, 2 rows (10). Decided from the browser's user agent, so a page always holds
 * whole rows and paging never skips a product.
 */
export async function cardsPerPage(): Promise<number> {
  const { device } = userAgent({ headers: await headers() });
  return device.type === "mobile" || device.type === "tablet" ? CARDS_PER_PAGE : CARDS_PER_PAGE_WIDE;
}
