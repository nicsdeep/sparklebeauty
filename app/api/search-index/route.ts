import { NextResponse } from "next/server";
import { shopSearchIndex } from "@/lib/search-index";

/** What the shop's search box suggests, in one small answer that browsers and the network may keep for a minute. */
export async function GET() {
  try {
    return NextResponse.json(await shopSearchIndex(), { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
