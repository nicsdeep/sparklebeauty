import { PAYMENT_LABEL, PAYMENT_STATUS_META, formatDateTimeFull, kes, type PaymentMethod, type Tone } from "@/lib/format";
import type { StoreSettings } from "@/lib/store-types";
import { TAX_TYPES, type TaxType } from "@/lib/tax";

// Tax invoices and credit notes (public.invoices). They are issued by the database when an order
// is paid or refunded, and wait in the KRA eTIMS queue until the eTIMS connection is set up.

export type InvoiceLine = {
  name: string; sku: string | null; quantity: number; unit_price: number; amount: number;
  discount: number; taxable: number; tax_type: TaxType; tax_rate: number; tax: number; total: number;
};
export type EtimsStatus = "pending" | "sent" | "failed";
export type Invoice = {
  id: string;
  kind: "invoice" | "credit_note";
  invoice_number: string;
  order_id: string;
  original_invoice_id: string | null;
  issued_at: string;
  seller_name: string;
  seller_kra_pin: string | null;
  buyer_name: string | null;
  buyer_phone: string | null;
  buyer_kra_pin: string | null;
  lines: InvoiceLine[];
  tax_summary: Partial<Record<TaxType, { rate: number; taxable: number; tax: number }>>;
  subtotal: number;
  discount_amount: number;
  delivery_amount: number;
  tax_amount: number;
  total_amount: number;
  /** True for invoices of VAT-inclusive orders (from 2026-11-11): the VAT is inside the prices, not added. */
  prices_include_vat: boolean;
  etims_status: EtimsStatus;
  etims_receipt_number: string | null;
  etims_signature: string | null;
  etims_sent_at: string | null;
  etims_error: string | null;
  /** A test order's invoice or credit note: never sent to KRA eTIMS, left out of the invoice list. */
  is_test: boolean;
  order?: { order_number: string } | null;
  original?: { invoice_number: string } | null;
};

/** Everything an invoice page or PDF shows: the invoice, how the order was paid, and the shop details. */
export type InvoiceBundle = {
  invoice: Invoice;
  payments: { method: PaymentMethod; amount: number; provider_reference: string | null }[];
  paymentStatus: string;
  store: StoreSettings;
};

/** What Sparkle sells, printed along the bottom of every invoice. */
export const INVOICE_FOOTER_CATEGORIES = ["Hair and Wigs", "Cosmetics", "Skincare", "Perfumes", "Accessories"];

export const INVOICE_SELECT = "*, order:orders(order_number), original:original_invoice_id(invoice_number)";
/** Same, filterable by order number (inner join). */
export const INVOICE_SELECT_BY_ORDER = "*, order:orders!inner(order_number), original:original_invoice_id(invoice_number)";

export const ETIMS_META: Record<EtimsStatus, { label: string; tone: Tone }> = {
  pending: { label: "Waiting for eTIMS", tone: "amber" },
  sent: { label: "Sent to KRA", tone: "mint" },
  failed: { label: "eTIMS failed", tone: "rose" },
};

/** Numerics arrive as strings from Postgres. */
export function toInvoice(r: Record<string, unknown>): Invoice {
  const n = (v: unknown) => Number(v ?? 0);
  const row = r as unknown as Invoice;
  return {
    ...row,
    lines: (row.lines ?? []).map((l) => ({ ...l, quantity: n(l.quantity), unit_price: n(l.unit_price), amount: n(l.amount), discount: n(l.discount),
      taxable: n(l.taxable), tax_rate: n(l.tax_rate), tax: n(l.tax), total: n(l.total) })),
    subtotal: n(row.subtotal), discount_amount: n(row.discount_amount), delivery_amount: n(row.delivery_amount),
    tax_amount: n(row.tax_amount), total_amount: n(row.total_amount), prices_include_vat: row.prices_include_vat === true,
    is_test: row.is_test === true,
  };
}

/** "Includes VAT (16%)" for VAT-inclusive orders, where the VAT is inside the prices and not added to the total. */
export function vatIncludedLabel(rates: number[]) {
  return `Includes ${vatHeading(rates)}`;
}

/** VAT column title: "VAT (16%)" when every line has the same rate, else "VAT" (rates shown per line). */
export function vatHeading(rates: number[]) {
  const unique = [...new Set(rates)];
  return unique.length === 1 && unique[0] > 0 ? `VAT (${unique[0]}%)` : "VAT";
}

/**
 * An invoice exactly as every format shows it: the page, its print layout, the PDF and the DOCX all
 * render this and nothing else, so they cannot differ. Every figure is the one stored on the
 * invoice, already written out as text; a format only lays the text out. Add or change what an
 * invoice says here, never in one format.
 */
export type InvoiceView = {
  credit: boolean;
  /** "Tax invoice" or "Credit note". */
  docLabel: string;
  number: string;
  /** Payment status (or "Credited"); `paid` picks the green or red badge. */
  status: { label: string; paid: boolean };
  seller: { name: string; address: string; landmark: string | null; pin: string | null };
  /** Issued date, order number, and the currency or the invoice a credit note credits. */
  facts: [string, string][];
  totalLabel: string;
  total: string;
  buyer: { name: string; phone: string | null; pin: string };
  paymentTitle: string;
  payments: { method: string; reference: string; amount: string }[];
  /** The sum of the payments, shown when there is more than one. */
  amountPaid: string;
  vatTitle: string;
  lines: { no: string; name: string; sku: string | null; quantity: string; unitPrice: string; discount: string; vat: string; /** "A · 16%" when lines have different rates. */ vatNote: string | null; rate: string; amount: string }[];
  taxSummary: { rate: string; taxable: string; vat: string }[];
  taxTotal: { taxable: string; vat: string };
  /** Subtotal, discount, delivery and (for VAT-exclusive invoices) VAT, in order. */
  totals: [string, string][];
  grandLabel: string;
  /** "Includes VAT (16%)" and its amount, for VAT-inclusive invoices. */
  includesVat: [string, string] | null;
  /** `qr` is the two lines beside the QR code's place. */
  etims: { sent: boolean; /** "Waiting for eTIMS", "Sent to KRA" or "eTIMS failed". */ label: string; title: string; text: string; qr: [string, string] };
  thanks: string;
  slogan: string;
};

export function invoiceView({ invoice: inv, payments, paymentStatus, store }: InvoiceBundle): InvoiceView {
  const credit = inv.kind === "credit_note";
  const status = credit ? { label: "Credited", tone: "rose" } : PAYMENT_STATUS_META[paymentStatus] ?? { label: paymentStatus, tone: "neutral" };
  const vatTitle = vatHeading(inv.lines.map((l) => l.tax_rate));
  const summary = (Object.entries(inv.tax_summary) as [TaxType, { rate: number; taxable: number; tax: number }][]).sort(([a], [b]) => a.localeCompare(b));
  const totals: [string, string][] = [[inv.prices_include_vat ? "Subtotal (incl. VAT)" : "Subtotal (excl. VAT)", kes(inv.subtotal)]];
  if (inv.discount_amount > 0) totals.push(["Discount", `-${kes(inv.discount_amount)}`]);
  if (inv.delivery_amount > 0) totals.push(["Delivery", kes(inv.delivery_amount)]);
  if (!inv.prices_include_vat) totals.push([vatTitle, kes(inv.tax_amount)]);
  return {
    credit, docLabel: credit ? "Credit note" : "Tax invoice", number: inv.invoice_number,
    status: { label: status.label, paid: status.tone === "teal" || status.tone === "mint" },
    // The PIN on the invoice; one issued before the PIN was saved shows the one in Settings.
    seller: { name: inv.seller_name, address: store.address, landmark: store.landmark || null, pin: inv.seller_kra_pin ?? store.kra_pin ?? null },
    facts: [["Issued date", formatDateTimeFull(inv.issued_at)], ["Order no.", inv.order?.order_number ?? "—"],
      [credit ? "Credits invoice" : "Currency", credit ? inv.original?.invoice_number ?? "—" : "Kenya Shillings"]],
    totalLabel: credit ? "Total credited" : "Total amount", total: kes(inv.total_amount),
    buyer: { name: inv.buyer_name ?? "Walk-in customer", phone: inv.buyer_phone, pin: inv.buyer_kra_pin ?? "—" },
    paymentTitle: credit ? "Refund details" : "Payment details",
    payments: payments.map((p) => ({ method: PAYMENT_LABEL[p.method] ?? p.method, reference: p.provider_reference ?? "—", amount: kes(p.amount) })),
    amountPaid: kes(payments.reduce((t, p) => t + p.amount, 0)),
    vatTitle,
    lines: inv.lines.map((l, i) => ({ no: String(i + 1), name: l.name, sku: l.sku, quantity: String(l.quantity), unitPrice: kes(l.unit_price), discount: l.discount ? `-${kes(l.discount)}` : "—",
      vat: kes(l.tax), vatNote: vatTitle === "VAT" ? `${l.tax_type} · ${l.tax_rate}%` : null, rate: `${l.tax_rate}%`, amount: kes(l.total) })),
    taxSummary: summary.map(([t, x]) => ({ rate: `${t} - ${TAX_TYPES[t]}`, taxable: kes(x.taxable), vat: kes(x.tax) })),
    taxTotal: { taxable: kes(summary.reduce((a, [, x]) => a + x.taxable, 0)), vat: kes(inv.tax_amount) },
    totals, grandLabel: credit ? "Total credited" : "Total",
    includesVat: inv.prices_include_vat ? [vatIncludedLabel(inv.lines.map((l) => l.tax_rate)), kes(inv.tax_amount)] : null,
    etims: {
      sent: inv.etims_status === "sent", label: ETIMS_META[inv.etims_status].label, title: `KRA eTIMS – ${ETIMS_META[inv.etims_status].label}`,
      text: inv.etims_status === "sent" ? `CU invoice no. ${inv.etims_receipt_number} · Signature ${inv.etims_signature}`
        : `${inv.etims_status === "failed" && inv.etims_error ? `${inv.etims_error} ` : ""}Not yet transmitted to KRA. The control unit number, signature and QR code are added once eTIMS accepts it.`,
      // KRA's QR code exists only once eTIMS accepts the invoice, so none is drawn before that.
      qr: ["Scan for eTIMS verification", "(Available after transmission)"],
    },
    slogan: "Glow · Slay · Sparkle",
    thanks: `Thank you for shopping with ${inv.seller_name} · ${store.hours}${store.whatsapp_number ? ` · WhatsApp ${store.whatsapp_number}` : ""}`,
  };
}

/**
 * The invoice as plain data for a spreadsheet: one header line, then one row per invoice line,
 * with the invoice's own details and totals repeated on each row. Words come from `invoiceView()`
 * and every number is the one stored on the invoice, as a number (no "KES", no totals row), so the
 * CSV always agrees with the page, print, PDF and DOCX.
 */
export function invoiceCsv(bundles: InvoiceBundle[]): { fileName: string; text: string } {
  const columns = ["Document", "Number", "Issued", "Order no.", "Customer", "Customer phone", "Customer KRA PIN", "Payment status", "KRA eTIMS status",
    "Line", "Item", "SKU", "Qty", "Unit price (KES)", "Discount (KES)", "VAT rate (%)", "VAT (KES)", "Amount (KES)",
    "Invoice subtotal (KES)", "Invoice discount (KES)", "Delivery (KES)", "Invoice VAT (KES)", "Invoice total (KES)", "Prices include VAT"];
  const rows = bundles.flatMap((b) => {
    const v = invoiceView(b), inv = b.invoice;
    const issued = new Date(inv.issued_at).toLocaleString("sv-SE", { timeZone: "Africa/Nairobi" }).slice(0, 16);
    return inv.lines.map((l, i) => [v.docLabel, v.number, issued, inv.order?.order_number ?? "", v.buyer.name, v.buyer.phone ?? "", inv.buyer_kra_pin ?? "", v.status.label, v.etims.label,
      i + 1, l.name, l.sku ?? "", l.quantity, l.unit_price, l.discount, l.tax_rate, l.tax, l.total,
      inv.subtotal, inv.discount_amount, inv.delivery_amount, inv.tax_amount, inv.total_amount, inv.prices_include_vat ? "Yes" : "No"]);
  });
  const cell = (c: unknown) => {
    const t = String(c ?? "");
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return { fileName: `${bundles.map((b) => b.invoice.invoice_number).join("_")}_Sparkle.csv`, text: "\uFEFF" + [columns, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") };
}
