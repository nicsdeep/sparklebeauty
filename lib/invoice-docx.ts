import { AlignmentType, BorderStyle, Document, Footer, ImageRun, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { INVOICE_FOOTER_CATEGORIES, invoiceView, type InvoiceBundle, type InvoiceView } from "@/lib/invoices";

// An editable Word copy of an invoice: real paragraphs and tables. It lays out the same
// `invoiceView()` as the page, its print layout and the PDF, so no figure is worked out here.
// Made in the browser on click; this module and the docx library load only then.

const BRAND = "D0237A", NAVY = "1C2150", SOFT = "FDF0F6", LINE = "E9E4E7", MUTED = "645C61", SURFACE = "F7F5F6";
const FONT = "Calibri";

type Run = { bold?: boolean; color?: string; size?: number };
const text = (t: string, o: Run = {}) => new TextRun({ text: t, font: FONT, size: o.size ?? 20, bold: o.bold, color: o.color });
const para = (t: string, o: Run & { after?: number; right?: boolean; center?: boolean } = {}) =>
  new Paragraph({ alignment: o.right ? AlignmentType.RIGHT : o.center ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { after: o.after ?? 60 }, children: [text(t, o)] });
const label = (t: string) => para(t.toUpperCase(), { bold: true, color: MUTED, size: 15, after: 40 });
const line = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const none = { style: BorderStyle.NONE, size: 0, color: "auto" };
const boxed = { top: line, bottom: line, left: line, right: line };
const open = { top: none, bottom: none, left: none, right: none };

type CellOpts = Run & { right?: boolean; fill?: string; width?: number; borders?: typeof boxed | typeof open };
function cell(content: string | Paragraph[], o: CellOpts = {}) {
  return new TableCell({
    borders: o.borders ?? boxed, margins: { top: 70, bottom: 70, left: 110, right: 110 },
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: "auto" } : undefined,
    width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
    children: typeof content === "string" ? [new Paragraph({ alignment: o.right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [text(content, { size: 18, ...o })] })] : content,
  });
}
const table = (rows: TableRow[]) => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows });
const gap = (after = 160) => new Paragraph({ spacing: { after }, children: [] });
const head = (labels: string[], rightFrom: number) =>
  new TableRow({ tableHeader: true, children: labels.map((h, j) => cell(h, { bold: true, fill: SOFT, color: BRAND, right: j >= rightFrom })) });

function invoiceBody(v: InvoiceView, logo: ArrayBuffer): (Paragraph | Table)[] {
  const payments: Paragraph[] = v.payments.length === 1
    ? [para(`Method: ${v.payments[0].method}`), para(`Reference: ${v.payments[0].reference}`), para(`Amount paid: ${v.payments[0].amount}`, { after: 0 })]
    : v.payments.length
      ? [...v.payments.map((p) => para(`${p.method} ${p.reference}: ${p.amount}`)), para(`Amount paid: ${v.amountPaid}`, { bold: true, after: 0 })]
      : [para("—", { color: MUTED, after: 0 })];
  return [
    // Shop and document
    table([new TableRow({ children: [
      cell([
        new Paragraph({ spacing: { after: 80 }, children: [new ImageRun({ type: "png", data: logo, transformation: { width: 74, height: 62 } })] }),
        para(v.seller.name, { bold: true, color: NAVY, size: 30 }),
        para(v.seller.address, { color: MUTED }),
        ...(v.seller.landmark ? [para(v.seller.landmark, { color: MUTED })] : []),
        ...(v.seller.pin ? [para(`KRA PIN: ${v.seller.pin}`, { bold: true, after: 0 })] : []),
      ], { borders: open, width: 60 }),
      cell([
        para(v.docLabel.toUpperCase(), { bold: true, color: MUTED, size: 16, right: true }),
        para(v.number, { bold: true, color: NAVY, size: 48, right: true }),
        para(v.status.label, { bold: true, color: v.status.paid ? "1D7550" : "B42318", size: 22, right: true, after: 0 }),
      ], { borders: open, width: 40 }),
    ] })]),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: BRAND, space: 4 } }, spacing: { after: 160 }, children: [] }),
    // Key facts
    table([new TableRow({ children: [
      ...v.facts.map(([k, val]) => cell([label(k), para(val, { after: 0 })], { width: 25 })),
      cell([label(v.totalLabel), para(v.total, { bold: true, color: BRAND, size: 28, after: 0 })], { width: 25 }),
    ] })]),
    gap(),
    // Parties
    table([new TableRow({ children: [
      cell([label("Billed to"), para(v.buyer.name, { bold: true, color: NAVY, size: 24 }), ...(v.buyer.phone ? [para(v.buyer.phone, { color: MUTED })] : []),
        para(`KRA PIN: ${v.buyer.pin}`, { color: MUTED, after: 0 })], { fill: SURFACE, width: 55 }),
      cell([label(v.paymentTitle), ...payments], { fill: SURFACE, width: 45 }),
    ] })]),
    gap(),
    // Lines
    table([
      head(["#", "Product", "Qty", "Unit price", "Discount", v.vatTitle, "Amount"], 2),
      ...v.lines.map((l) => new TableRow({ cantSplit: true, children: [
        cell(l.no), cell([para(l.name, { bold: true, color: NAVY, size: 18, after: l.sku ? 20 : 0 }), ...(l.sku ? [para(l.sku, { color: MUTED, size: 15, after: 0 })] : [])]),
        cell(l.quantity, { right: true }), cell(l.unitPrice, { right: true }), cell(l.discount, { right: true }),
        cell([para(l.vat, { size: 18, right: true, after: l.vatNote ? 20 : 0 }), ...(l.vatNote ? [para(l.vatNote, { color: MUTED, size: 15, right: true, after: 0 })] : [])]),
        cell(l.amount, { right: true, bold: true }),
      ] })),
    ]),
    gap(),
    // Tax summary
    new Paragraph({ keepNext: true, spacing: { after: 80 }, children: [text("TAX SUMMARY", { bold: true, color: NAVY, size: 16 })] }),
    table([
      head(["Rate", "Taxable amount", "VAT amount"], 1),
      ...v.taxSummary.map((t) => new TableRow({ cantSplit: true, children: [cell(t.rate), cell(t.taxable, { right: true }), cell(t.vat, { right: true })] })),
      new TableRow({ cantSplit: true, children: [cell("Total", { bold: true, fill: SURFACE }), cell(v.taxTotal.taxable, { right: true, bold: true, fill: SURFACE }), cell(v.taxTotal.vat, { right: true, bold: true, fill: SURFACE })] }),
    ]),
    gap(),
    // Totals
    table([
      ...v.totals.map(([k, val]) => new TableRow({ cantSplit: true, children: [cell(k, { fill: SOFT, size: 20 }), cell(val, { right: true, fill: SOFT, size: 20 })] })),
      new TableRow({ cantSplit: true, children: [cell(v.grandLabel, { bold: true, color: NAVY, fill: SOFT, size: 28 }), cell(v.total, { right: true, bold: true, color: BRAND, fill: SOFT, size: 30 })] }),
      ...(v.includesVat ? [new TableRow({ cantSplit: true, children: [cell(v.includesVat[0], { color: MUTED, fill: SOFT }), cell(v.includesVat[1], { right: true, color: MUTED, fill: SOFT })] })] : []),
    ]),
    gap(),
    // eTIMS
    table([new TableRow({ cantSplit: true, children: [cell([para(v.etims.title, { bold: true, color: v.etims.sent ? "1D7550" : "8A5A00" }), para(v.etims.text, { size: 18 }), para(`${v.etims.qr[0]} ${v.etims.qr[1]}`, { color: MUTED, size: 16, after: 0 })], { fill: v.etims.sent ? "E3F5EC" : "FDF3E0" })] })]),
    gap(),
    para(v.thanks, { color: MUTED, size: 17, center: true }),
    para(v.slogan, { bold: true, color: BRAND, size: 30, center: true }),
    para(INVOICE_FOOTER_CATEGORIES.join("   |   ").toUpperCase(), { bold: true, size: 14, center: true, after: 0 }),
  ];
}

/** The DOCX and its file name. An order's invoice and credit note go in one document, a section each. */
export async function invoiceDocx(bundles: InvoiceBundle[], origin = window.location.origin): Promise<{ blob: Blob; fileName: string }> {
  const logo = await (await fetch(`${origin}/brand/sparkle-logo-invoice.png`)).arrayBuffer();
  const views = bundles.map(invoiceView);
  const file = new Document({
    creator: views[0].seller.name, title: views.map((v) => v.number).join(" + "),
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: views.map((v) => ({
      properties: { page: { margin: { top: 800, bottom: 800, left: 800, right: 800 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [text(`${v.seller.name} · ${v.docLabel} ${v.number} · Page `, { color: MUTED, size: 15 }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 15, color: MUTED })] })] }) },
      children: invoiceBody(v, logo),
    })),
  });
  return { blob: await Packer.toBlob(file), fileName: `${views.map((v) => v.number).join("_")}_Sparkle.docx` };
}
