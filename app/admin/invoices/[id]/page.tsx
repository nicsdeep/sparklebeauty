import { BackLink } from "@/components/admin/back-link";
import { notFound } from "next/navigation";
import { InvoiceActions } from "@/components/invoice-actions";
import { InvoiceDocument } from "@/components/invoice-document";
import { loadInvoice } from "@/lib/invoice-data";

export const metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = await loadInvoice(id);
  if (!bundle) notFound();
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink fallback="/admin/invoices" label="Invoices" />
        <InvoiceActions bundles={[bundle]} />
      </div>
      {bundle.invoice.is_test && (
        <p className="rounded-xl bg-amber-bg px-4 py-3 text-[15px] text-amber-fg" role="status">
          Test order: this document is never sent to KRA eTIMS and isn&apos;t in the invoice list.
        </p>
      )}
      <InvoiceDocument bundle={bundle} />
    </div>
  );
}
