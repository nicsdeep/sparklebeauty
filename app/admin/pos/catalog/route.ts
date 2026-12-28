import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { loadPosCatalog, loadPosFirst } from "../catalog-data";

/** The till's catalogue (products, stock, prices, customers) as JSON, staff only. See catalog-data.ts. */
export async function GET(request: Request) {
  const me = await getProfile();
  if (!me || me.role === "customer") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  // `?first=1`: only the first screen, for a device that has no list yet (see loadPosFirst()).
  const first = new URL(request.url).searchParams.has("first");
  return NextResponse.json(first ? await loadPosFirst() : await loadPosCatalog(), { headers: { "Cache-Control": "no-store" } });
}
