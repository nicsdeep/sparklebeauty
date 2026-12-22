"use client";

import { useState } from "react";
import { Download, FileText, Loader2, Printer, Table2 } from "lucide-react";
import { Button } from "@/components/ui";
import { invoiceCsv, type InvoiceBundle } from "@/lib/invoices";

type Kind = "print" | "pdf" | "docx" | "csv";
const NAME = { pdf: "PDF", docx: "Word file", csv: "CSV" };

/**
 * Print the invoice on screen, or save it as a PDF, an editable Word file or a CSV for a
 * spreadsheet. All of them show the page's own invoice (`invoiceView()` and `invoiceCsv()` in
 * lib/invoices.ts), so they always match it. The files are
 * made in the browser on click; their libraries load only then, so the page itself stays light.
 */
export function InvoiceActions({ bundles }: { bundles: InvoiceBundle[] }) {
  const [busy, setBusy] = useState<null | Kind>(null);
  const [error, setError] = useState<null | string>(null);

  async function save(kind: "pdf" | "docx" | "csv") {
    setBusy(kind); setError(null);
    try {
      let file: { blob: Blob; fileName: string };
      if (kind === "pdf") file = await (await import("@/lib/invoice-pdf")).invoicePdf(bundles);
      else if (kind === "docx") file = await (await import("@/lib/invoice-docx")).invoiceDocx(bundles);
      else { const csv = invoiceCsv(bundles); file = { blob: new Blob([csv.text], { type: "text/csv;charset=utf-8" }), fileName: csv.fileName }; }
      const { blob, fileName } = file;
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError(`The ${NAME[kind]} couldn't be made. Please try again.`);
    } finally {
      setBusy(null);
    }
  }
  const icon = (kind: Kind, Icon: typeof Printer) => (busy === kind ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />);

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button variant="secondary" disabled={!!busy} onClick={() => window.print()}>{icon("print", Printer)} Print</Button>
      <Button variant="secondary" disabled={!!busy} onClick={() => save("csv")}>{icon("csv", Table2)} CSV</Button>
      <Button variant="secondary" disabled={!!busy} onClick={() => save("docx")}>{icon("docx", FileText)} DOCX</Button>
      <Button disabled={!!busy} onClick={() => save("pdf")}>{icon("pdf", Download)} PDF</Button>
      {error && <p className="w-full text-sm text-rose-fg" role="alert">{error}</p>}
    </div>
  );
}
