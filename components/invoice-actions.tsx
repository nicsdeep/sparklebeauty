"use client";

import { useState } from "react";
import { Download, FileText, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui";
import type { InvoiceBundle } from "@/lib/invoices";

type Kind = "print" | "pdf" | "docx";

/**
 * Print the invoice on screen, or save it as a PDF or an editable Word file. All three show the
 * page's own invoice (`invoiceView()` in lib/invoices.ts), so they always match it. The files are
 * made in the browser on click; their libraries load only then, so the page itself stays light.
 */
export function InvoiceActions({ bundles }: { bundles: InvoiceBundle[] }) {
  const [busy, setBusy] = useState<null | Kind>(null);
  const [error, setError] = useState<null | string>(null);

  async function save(kind: "pdf" | "docx") {
    setBusy(kind); setError(null);
    try {
      const { blob, fileName } = kind === "pdf" ? await (await import("@/lib/invoice-pdf")).invoicePdf(bundles) : await (await import("@/lib/invoice-docx")).invoiceDocx(bundles);
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError(`The ${kind === "pdf" ? "PDF" : "Word file"} couldn't be made. Please try again.`);
    } finally {
      setBusy(null);
    }
  }
  const icon = (kind: Kind, Icon: typeof Printer) => (busy === kind ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />);

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button variant="secondary" disabled={!!busy} onClick={() => window.print()}>{icon("print", Printer)} Print</Button>
      <Button variant="secondary" disabled={!!busy} onClick={() => save("docx")}>{icon("docx", FileText)} DOCX</Button>
      <Button disabled={!!busy} onClick={() => save("pdf")}>{icon("pdf", Download)} PDF</Button>
      {error && <p className="w-full text-sm text-rose-fg" role="alert">{error}</p>}
    </div>
  );
}
