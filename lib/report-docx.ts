import { AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { formatDateTimeFull } from "@/lib/format";
import type { Cell, Column, ReportDoc, ReportSection } from "@/lib/report-types";

// An editable Word report made of real headings, paragraphs and tables (no HTML). Made in the
// browser from the Reports page's own report when someone chooses Export → Download DOCX; this
// module and the docx library load only then.

const BRAND = "D0237A", NAVY = "1C2150", SOFT = "FDF0F6", LINE = "E9E4E7", MUTED = "645C61", SURFACE = "F7F5F6";
const FONT = "Calibri";

const show = (v: Cell, c: Column) => (typeof v !== "number" ? String(v) : c.kind === "kes" ? v.toLocaleString("en-KE", { maximumFractionDigits: 2 }) : c.kind === "pct" ? `${v}%` : v.toLocaleString("en-KE"));
const text = (t: string, o: { bold?: boolean; color?: string; size?: number } = {}) => new TextRun({ text: t, font: FONT, size: o.size ?? 20, bold: o.bold, color: o.color });
const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };

function cell(t: string, o: { right?: boolean; bold?: boolean; fill?: string; color?: string; width?: number } = {}) {
  return new TableCell({
    borders, margins: { top: 60, bottom: 60, left: 100, right: 100 }, shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: "auto" } : undefined,
    width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
    children: [new Paragraph({ alignment: o.right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [text(t, { bold: o.bold, color: o.color, size: 18 })] })],
  });
}

function table(sec: ReportSection) {
  const right = (c: Column) => c.kind !== "text";
  const row = (r: Cell[], o: { bold?: boolean; fill?: string } = {}) => new TableRow({ cantSplit: true, children: r.map((v, j) => cell(show(v, sec.columns[j]), { right: right(sec.columns[j]), ...o })) });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: sec.columns.map((c) => cell(c.label, { right: right(c), bold: true, fill: SOFT, color: BRAND })) }),
      ...sec.rows.map((r) => row(r)),
      ...(sec.total ? [row(sec.total, { bold: true, fill: SURFACE })] : []),
    ],
  });
}

const heading = (t: string) => new Paragraph({ heading: HeadingLevel.HEADING_1, keepNext: true, spacing: { before: 320, after: 120 }, children: [text(t, { bold: true, color: NAVY, size: 28 })] });
const para = (t: string, o: { color?: string; size?: number; after?: number } = {}) => new Paragraph({ spacing: { after: o.after ?? 120, line: 300 }, children: [text(t, o)] });

export async function reportDocx(doc: ReportDoc, origin: string): Promise<Blob> {
  const logo = await (await fetch(`${origin}/brand/sparkle-logo-invoice.png`)).arrayBuffer();
  let n = 0;
  const numbered = (t: string) => heading(`${++n}. ${t}`);
  const body: (Paragraph | Table)[] = [
    new Paragraph({ spacing: { after: 60 }, children: [text(doc.title, { bold: true, color: NAVY, size: 48 })] }),
    para(doc.rangeLabel, { size: 26, after: 60 }),
    para(`Generated ${formatDateTimeFull(doc.generatedAt)}${doc.filters.map(([l, v]) => ` · ${l}: ${v}`).join("")}`, { color: MUTED, size: 18, after: 0 }),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: BRAND, space: 4 } }, spacing: { after: 120 }, children: [] }),
    numbered("Executive Summary"),
    para(doc.summary),
    numbered("KPI Summary"),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ tableHeader: true, children: ["Measure", "This period", "Change on the period before"].map((h, j) => cell(h, { bold: true, fill: SOFT, color: BRAND, right: j > 0 })) }),
        ...doc.kpis.map((k) => new TableRow({ children: [cell(k.label), cell(k.value, { right: true, bold: true }),
          cell(k.change == null ? "–" : `${k.change >= 0 ? "+" : "-"}${Math.abs(k.change)}%`, { right: true, color: k.change == null ? MUTED : k.change >= 0 ? "1D7550" : "B42318" })] })),
      ],
    }),
  ];
  if (doc.trend) {
    // Only the days (or hours, or weeks) that had sales, so a quiet month isn't a page of zeros.
    const unit = doc.trend.title.replace("Revenue by ", "");
    const rows = doc.trend.data.filter((d) => d.value > 0).map((d) => [d.label, d.value] as Cell[]);
    body.push(numbered(doc.trend.title));
    if (rows.length) body.push(para(`Each ${unit} with sales.`, { color: MUTED, size: 18 }), table({ key: "trend", title: doc.trend.title, columns: [{ label: unit.replace(/^./, (c) => c.toUpperCase()), kind: "text" }, { label: "Revenue (KES)", kind: "kes" }],
      rows, total: ["Total", Math.round(doc.trend.data.reduce((t, d) => t + d.value, 0) * 100) / 100] }));
    else body.push(para("No sales in this period.", { color: MUTED }));
  }
  for (const sec of doc.sections) {
    body.push(numbered(sec.title));
    if (sec.note) body.push(para(sec.note, { color: MUTED, size: 18 }));
    body.push(sec.rows.length ? table(sec) : para("No sales in this period.", { color: MUTED }));
  }

  const file = new Document({
    creator: "Sparkle Beauty & Cosmetics", title: `${doc.title} ${doc.rangeLabel}`,
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [{
      properties: { page: { margin: { top: 1000, bottom: 900, left: 900, right: 900 } } },
      headers: { default: new Header({ children: [new Paragraph({ spacing: { after: 160 }, children: [
        new ImageRun({ type: "png", data: logo, transformation: { width: 56, height: 47 } }),
        text("   Sparkle Beauty & Cosmetics", { bold: true, color: BRAND, size: 22 }),
      ] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 6, color: "F6C3DD", space: 6 } },
        children: [text(`Sparkle Beauty & Cosmetics · ${doc.title} · ${doc.rangeLabel} · Page `, { color: MUTED, size: 16 }),
          new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: MUTED }), text(" of ", { color: MUTED, size: 16 }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: MUTED })] })] }) },
      children: body,
    }],
  });
  return Packer.toBlob(file);
}
