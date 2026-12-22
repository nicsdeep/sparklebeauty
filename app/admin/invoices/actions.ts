"use server";

import { requireStaff } from "@/lib/auth";
import { loadInvoice } from "@/lib/invoice-data";
import type { InvoiceBundle } from "@/lib/invoices";

/** The invoice the list's preview drawer shows: the same bundle the invoice page, PDF and DOCX are made from. */
export async function previewInvoice(id: string): Promise<InvoiceBundle | null> {
  await requireStaff();
  return loadInvoice(id);
}
