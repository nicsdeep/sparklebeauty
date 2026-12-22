"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, FileType, Loader2, Printer, SlidersHorizontal } from "lucide-react";
import { buttonClass, cx } from "@/components/ui";
import { Sheet } from "@/components/sheet";
import { FilterSelect } from "@/components/admin/list-controls";
import { useDismiss } from "@/components/use-dismiss";
import { REPORT_CHANNELS, REPORT_METHODS, REPORT_PAY_STATUS, type ReportDoc } from "@/lib/report-types";

const FILTERS = ["channel", "method", "pay"];

function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * The one Export control: CSV, PDF, DOCX or Print, all of the report on screen (same dates, tab
 * and filters). The PDF and DOCX are made in the browser from the page's own report, and their
 * libraries load only on click; the CSV comes from the server, which reads the same report.
 */
export function ExportMenu({ doc }: { doc: ReportDoc }) {
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<null | "pdf" | "docx">(null);
  const [error, setError] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);

  async function make(kind: "pdf" | "docx") {
    setBusy(kind); setError(false);
    try {
      const blob = kind === "pdf" ? await (await import("@/lib/report-pdf")).reportPdf(doc, window.location.origin)
        : await (await import("@/lib/report-docx")).reportDocx(doc, window.location.origin);
      save(blob, `${doc.fileName}.${kind}`);
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  }
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left hover:bg-surface disabled:opacity-60";
  return (
    <div ref={ref} className="relative max-sm:w-full">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={cx(buttonClass(), "max-sm:w-full")}>
        <Download className="size-4" aria-hidden /> Export <ChevronDown className={cx("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label="Export this report" className="absolute right-0 z-30 mt-1.5 w-full min-w-56 rounded-xl border border-line bg-white p-1 text-sm shadow-xl">
          <a href={`/admin/reports/export${params.size ? `?${params}` : ""}`} download role="menuitem" className={item} onClick={close}><FileSpreadsheet className="size-4 text-ink-muted" aria-hidden /> Download CSV</a>
          <button type="button" role="menuitem" className={item} disabled={!!busy} onClick={() => make("pdf")}>
            {busy === "pdf" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileText className="size-4 text-ink-muted" aria-hidden />} Download PDF</button>
          <button type="button" role="menuitem" className={item} disabled={!!busy} onClick={() => make("docx")}>
            {busy === "docx" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileType className="size-4 text-ink-muted" aria-hidden />} Download DOCX</button>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); setTimeout(() => window.print(), 50); }}><Printer className="size-4 text-ink-muted" aria-hidden /> Print</button>
          {error && <p className="px-3 py-2 text-rose-fg" role="alert">The file couldn&apos;t be made. Please try again.</p>}
        </div>
      )}
    </div>
  );
}

function Selects() {
  return (
    <>
      <FilterSelect label="Sales channel" param="channel" options={[["", "All channels"], ...REPORT_CHANNELS]} />
      <FilterSelect label="Payment method" param="method" options={[["", "All methods"], ...REPORT_METHODS]} />
      <FilterSelect label="Payment status" param="pay" options={[["", "All payments"], ...REPORT_PAY_STATUS]} />
    </>
  );
}

/** The report's filters: a compact row on desktops, a Filters button and bottom sheet on phones and tablets. Each applies as it is chosen. */
export function ReportFilters() {
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const on = FILTERS.filter((k) => params.get(k)).length;
  const cleared = new URLSearchParams(params.toString());
  for (const k of FILTERS) cleared.delete(k);
  const resetHref = `${pathname}${cleared.size ? `?${cleared}` : ""}`;
  const reset = on > 0 && <Link href={resetHref} replace scroll={false} onClick={() => setOpen(false)} className="text-sm font-semibold text-brand-700 hover:underline">Reset filters</Link>;
  return (
    <>
      <div className="hidden items-end gap-3 rounded-2xl border border-line bg-white p-3 lg:flex [&>label]:w-52">
        <Selects />
        <span className="pb-2.5">{reset}</span>
      </div>
      <div className="lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
          className={cx("flex h-10 w-full items-center justify-center gap-2 rounded-xl border bg-white px-3 text-sm font-semibold", on ? "border-brand-300 text-brand-700" : "border-line")}>
          <SlidersHorizontal className="size-[18px]" aria-hidden /> Filters{on > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{on}</span>}
        </button>
        <Sheet open={open} onClose={() => setOpen(false)} title="Filter report"
          footer={<div className="flex items-center justify-between gap-3">{reset || <span />}<button type="button" onClick={() => setOpen(false)} className={buttonClass()}>Show report</button></div>}>
          <div className="space-y-4"><Selects /></div>
        </Sheet>
      </div>
    </>
  );
}
