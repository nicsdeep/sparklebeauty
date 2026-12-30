import { cookies, headers } from "next/headers";
import { userAgent } from "next/server";
import { CARDS_PER_PAGE } from "@/components/shop/product-card";
import { GRID_COOKIE } from "@/lib/grid";

/** Cards in one row on this screen (2 phone, 3 tablet, 7 computer), from the cookie the screen sets (`GridColumns`), else the browser's name. */
export async function cardsPerRow(): Promise<number> {
  const cols = (await cookies()).get(GRID_COOKIE)?.value;
  if (cols === "2" || cols === "3" || cols === "7") return Number(cols);
  const { device } = userAgent({ headers: await headers() });
  return device.type === "tablet" ? 3 : device.type === "mobile" ? 2 : 7;
}

/**
 * Cards in a home section, always whole rows: phones 5 rows of 2 (10), tablets 3 rows of 3 (9),
 * computers 2 rows of 7 (14).
 */
export async function cardsPerPage(): Promise<number> {
  const row = await cardsPerRow();
  return row === 3 ? CARDS_PER_PAGE : row === 2 ? 10 : 14;
}

/** Rows on one page of the Shop (Nicholas, 2026-12-31). Home sections keep `cardsPerPage()`. */
export const SHOP_ROWS = 60;

/** Cards on one Shop page: sixty whole rows of this screen's row size (120 on a phone, 180 on a tablet, 420 on a computer). */
export async function cardsPerShopPage(): Promise<number> {
  return (await cardsPerRow()) * SHOP_ROWS;
}

/** Cards in a row that scrolls sideways (a home category row): two screens' worth. */
export async function cardsPerScrollRow(): Promise<number> {
  return (await cardsPerRow()) * 2;
}
