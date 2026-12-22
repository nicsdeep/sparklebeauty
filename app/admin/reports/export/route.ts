import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { loadReport, reportCsv } from "@/lib/report";

/** CSV of the report on screen: the same dates, tab and filters, read by the same `loadReport()` (staff only). */
export async function GET(req: NextRequest) {
  const me = await getProfile();
  if (!me || me.role === "customer") return new NextResponse("Not allowed", { status: 403 });
  const { fileName, columns, rows } = reportCsv(await loadReport(Object.fromEntries(req.nextUrl.searchParams)));
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns, ...rows].map((r) => r.map(cell).join(","));
  return new NextResponse("\uFEFF" + lines.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${fileName}.csv"`, "Cache-Control": "no-store" },
  });
}
