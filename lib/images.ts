// Photography from Unsplash (free licence: https://unsplash.com/license), plus Sparkle's own
// photos under /public.
// Product photos live in products.image_urls. A product Sparkle has not photographed yet shows an
// Unsplash stock photo of its kind (Nicholas, 2026-12-25), which is not the product itself; staff
// replace it by adding the real photo. A product with no photo at all gets a drawn tile
// (components/shop/product-image.tsx). CATEGORY_IMAGES are the home page's category tiles.

const STOCK = "https://images.unsplash.com/";

/** A stock photo standing in for a product's own photo. */
export const isStockPhoto = (url: string | null | undefined) => !!url && url.startsWith(STOCK);

const U = "https://images.unsplash.com/photo-";

export const CATEGORY_IMAGES: Record<string, string> = {
  hair: `${U}1645736279976-59f8fd22720c`,
  wigs: `${U}1645736279976-59f8fd22720c`,
  "hair-pieces": `${U}1707162740897-cf2f057d2a41`,
  braids: `${U}1606416132922-22ab37c1231e`,
  // Brand poster Sparkle posted on Facebook (public/products/kids/).
  "kids-braids": "/products/kids/little-angels-poster.jpg",
  extensions: `${U}1560869713-bf165a9cfac1`,
  "hair-care": `${U}1643123158858-eac2aabaa1ec`,
  cosmetics: `${U}1657563920440-0ac6d8932f20`,
  skincare: `${U}1586212653598-40f9046fe5e3`,
  perfumes: `${U}1676347929093-6614fb45bd90`,
  accessories: `${U}1776969824686-f3ccd3f53649`,
  // Categories added with the real catalogue (2026-11-12); chosen with no other brand visible.
  nails: `${U}1610992015732-2449b76344bc`,
  makeup: `${U}1596462502278-27bfdc403348`,
  "personal-care": `${U}1576426863848-c21f53c60b19`,
  "health-wellness": `${U}1608571423902-eed4a5ad8108`,
};

/** Unsplash CDN URL at a given width (it crops and compresses on the fly). */
export function sized(url: string, width: number, height?: number) {
  if (!isStockPhoto(url)) return url;
  const h = height ? `&h=${height}` : "";
  return `${url}?auto=format&fit=crop&w=${width}${h}&q=75`;
}
