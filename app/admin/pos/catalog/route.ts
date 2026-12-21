import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { loadPosCatalog } from "../catalog-data";

/** The till's catalogue (products, stock, prices, customers) as JSON, staff only. See catalog-data.ts. */
export async function GET() {
  const me = await getProfile();
  if (!me || me.role === "customer") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  return NextResponse.json(await loadPosCatalog(), { headers: { "Cache-Control": "no-store" } });
}
