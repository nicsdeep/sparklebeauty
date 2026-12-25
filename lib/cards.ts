import { cookies, headers } from "next/headers";
import { userAgent } from "next/server";
import { CARDS_PER_PAGE } from "@/components/shop/product-card";
import { GRID_COOKIE } from "@/lib/grid";

/** Cards per desktop page or section (5 per row, 2 rows; 2026-12-21) and per phone page (2 per row, 5 rows; 2026-12-25). */
export const CARDS_PER_PAGE_WIDE = 10;

/**
 * How many product cards a page or home section shows: phones 2 per row, 5 rows (10); tablets
 * 3 per row, 3 rows (9); desktops 5 per row, 2 rows (10). So a page always holds whole rows and
 * paging never skips a product. The screen reports its own row size in a cookie (`GridColumns`);
 * on a first visit, before that cookie exists, the browser's user agent is the guess.
 */
/** Cards in one row on this screen (2 phone, 3 tablet, 5 computer), from the same cookie, else the user agent. */
export async function cardsPerRow(): Promise<number> {
  const cols = (await cookies()).get(GRID_COOKIE)?.value;
  if (cols === "2" || cols === "3" || cols === "5") return Number(cols);
  const { device } = userAgent({ headers: await headers() });
  return device.type === "tablet" ? 3 : device.type === "mobile" ? 2 : 5;
}

export async function cardsPerPage(): Promise<number> {
  const cols = (await cookies()).get(GRID_COOKIE)?.value;
  if (cols === "3") return CARDS_PER_PAGE;
  if (cols === "2" || cols === "5") return CARDS_PER_PAGE_WIDE;
  const { device } = userAgent({ headers: await headers() });
  return device.type === "tablet" ? CARDS_PER_PAGE : CARDS_PER_PAGE_WIDE;
}
