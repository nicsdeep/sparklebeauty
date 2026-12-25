import { Circle, Document, Ellipse, Font, Image, Page, Path, Polyline, Rect, StyleSheet, Svg, Text, View, pdf } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { formatDateTimeFull, kes } from "@/lib/format";
import { PDF_ICONS, type IconNode } from "@/lib/report-pdf-icons";
import { DONUT_COLOURS, type Cell, type Column, type ReportDoc, type ReportSection } from "@/lib/report-types";

// The sales report as a designed A4 document (Nicholas's approved direction, 2026-12-22): a
// branded header and footer on every page, the figures and charts on page 1, the tables behind
// them after. It lays out the Reports page's own report (`reportDoc()`), so its dates, totals,
// charts, products, channels, payment methods and summary are the page's. Made in the browser
// when someone chooses Export → Download PDF; this module and the PDF library load only then.
// Fonts and logo are the site's own files in public/.

// Sparkle's brand colours (app/globals.css), as PDF needs them written out.
const C = {
  berry: "#b01b66", brand: "#d0237a", pink: "#e23d8f", brandLine: "#f6c3dd", brandSoft: "#fdf0f6", brandTint: "#fbe1ee",
  navy: "#1c2150", ink: "#1f1a1d", muted: "#645c61", line: "#e9e4e7", surface: "#f7f5f6", track: "#efecee", mint: "#1d7550", rose: "#b42318", white: "#ffffff",
};
const W = 595.28, PAD = 30, HEADER = 74, FOOTER = 58;

let fontsFor: string | null = null;
function registerFonts(origin: string) {
  if (fontsFor === origin) return;
  // The system's two fonts (AGENTS §10 rule 15). Cantarell has Regular and Bold only, so 600 is Bold.
  Font.register({ family: "Text", fonts: [400, 600, 700].map((w) => ({ src: `${origin}/fonts/cantarell-latin-${w === 400 ? 400 : 700}.woff`, fontWeight: w })) });
  Font.register({ family: "Display", src: `${origin}/fonts/universalis-adf-std-bold.woff` });
  Font.register({ family: "Script", src: `${origin}/fonts/great-vibes-400.woff` });
  Font.registerHyphenationCallback((word) => [word]);
  fontsFor = origin;
}

const s = StyleSheet.create({
  page: { fontFamily: "Text", fontSize: 9, color: C.ink, backgroundColor: C.white, paddingTop: HEADER + 8, paddingBottom: FOOTER + 6, paddingHorizontal: PAD },
  row: { flexDirection: "row" },
  muted: { color: C.muted },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 9, backgroundColor: C.white, paddingVertical: 10, paddingHorizontal: 12 },
  cardTitle: { fontSize: 11.5, fontFamily: "Display", color: C.navy, marginBottom: 7 },
  th: { fontSize: 8.5, fontWeight: 700, color: C.white },
});

const show = (v: Cell, c: Column) => (typeof v !== "number" ? v : c.kind === "kes" ? v.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : c.kind === "pct" ? `${v}%` : v.toLocaleString("en-KE"));
const short = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}K` : String(+v.toFixed(1)));
/** The top of a chart's scale: the next round figure above the largest bar that splits into four even steps. */
function scaleTop(max: number) {
  if (max <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((m) => m * unit).find((t) => t >= max)!;
}

function Icon({ name, size, colour }: { name: keyof typeof PDF_ICONS; size: number; colour: string }) {
  const stroke = { stroke: colour, strokeWidth: 2, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {(PDF_ICONS[name] as IconNode).map(([tag, a], i) =>
        tag === "path" ? <Path key={i} d={a.d} {...stroke} />
          : tag === "rect" ? <Rect key={i} x={a.x} y={a.y} width={a.width} height={a.height} rx={a.rx} ry={a.ry ?? a.rx} {...stroke} />
          : tag === "circle" ? <Circle key={i} cx={a.cx} cy={a.cy} r={a.r} {...stroke} />
          : <Polyline key={i} points={a.points} {...stroke} />)}
    </Svg>
  );
}

/** Header and footer, repeated on every page: the only decorated parts of the report. */
function Frame({ doc, origin }: { doc: ReportDoc; origin: string }) {
  return (
    <>
      <View fixed style={{ position: "absolute", top: 0, left: 0, right: 0, height: HEADER }}>
        <Svg width={W} height={HEADER} viewBox={`0 0 ${W} ${HEADER}`} style={{ position: "absolute", top: 0, left: 0 }}>
          <Path d={`M 205 0 C 270 58 430 82 ${W} 64 L ${W} 0 Z`} fill={C.brandTint} />
          <Path d={`M 250 0 C 310 48 440 70 ${W} 54 L ${W} 0 Z`} fill={C.berry} />
          <Path d={`M 330 0 C 380 34 470 52 ${W} 40 L ${W} 0 Z`} fill={C.brand} opacity={0.55} />
          {/* A leaf sprig, the motif from the invoice footer. */}
          {[[322, 14, 28], [338, 25, 20], [356, 34, 14]].map(([x, y, r], i) => <Ellipse key={i} cx={x} cy={y} rx={9} ry={3.4} transform={`rotate(${r} ${x} ${y})`} fill={C.white} opacity={0.2} />)}
        </Svg>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image src={`${origin}/brand/sparkle-logo.png`} style={{ position: "absolute", left: PAD - 6, top: 11, width: 72, height: 52.7 }} />
        <View style={{ position: "absolute", left: PAD + 72, top: 22 }}>
          <Text style={{ fontSize: 14, fontFamily: "Display", color: C.berry }}>Sparkle Beauty &amp; Cosmetics</Text>
          <Text style={{ fontSize: 8.5, color: C.muted, marginTop: 2 }}>{doc.title} · {doc.rangeLabel}</Text>
        </View>
        <Text style={{ position: "absolute", right: PAD, top: 9, fontFamily: "Script", fontSize: 23, color: C.white }}>Glow · Slay · Sparkle</Text>
      </View>

      <View fixed style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: FOOTER }}>
        <Svg width={W} height={FOOTER} viewBox={`0 0 ${W} ${FOOTER}`} style={{ position: "absolute", top: 0, left: 0 }}>
          <Path d={`M 0 12 C 150 -6 430 22 ${W} 2 L ${W} ${FOOTER} L 0 ${FOOTER} Z`} fill={C.brandLine} />
          <Path d={`M 0 17 C 160 2 430 28 ${W} 9 L ${W} ${FOOTER} L 0 ${FOOTER} Z`} fill={C.berry} />
        </Svg>
        <View style={[s.row, { position: "absolute", left: PAD, right: PAD, bottom: 9, alignItems: "center", color: C.white }]}>
          <View style={{ flex: 1.1 }}>
            <Text style={{ fontSize: 10, fontWeight: 700 }}>Sparkle Beauty &amp; Cosmetics</Text>
            <Text style={{ fontSize: 8, marginTop: 1.5 }}>Glow · Slay · Sparkle</Text>
          </View>
          <View style={{ flex: 1.3, borderLeftWidth: 0.75, borderLeftColor: C.brandLine, paddingLeft: 12 }}>
            <View style={[s.row, { alignItems: "center", gap: 5 }]}><Icon name="clock" size={9} colour={C.white} /><Text style={{ fontSize: 8 }}>Generated: {formatDateTimeFull(doc.generatedAt)}</Text></View>
            <View style={[s.row, { alignItems: "center", gap: 5, marginTop: 2.5 }]}><Icon name="user" size={9} colour={C.white} /><Text style={{ fontSize: 8 }}>Prepared by: {doc.preparedBy}</Text></View>
          </View>
          <Text style={{ fontSize: 9, fontWeight: 600 }} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </View>
    </>
  );
}

function Card({ title, flex, children }: { title: string; flex?: number; children: ReactNode }) {
  return (
    <View wrap={false} style={[s.card, { flex: flex ?? 1 }]}>
      <Text style={s.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}
const Empty = () => <Text style={[s.muted, { paddingVertical: 14, textAlign: "center" }]}>No sales in this period.</Text>;

/** Revenue over time (or by hour of the day) as columns on a labelled scale. */
function Columns({ data, height }: { data: { label: string; value: number }[]; height: number }) {
  const top = scaleTop(Math.max(...data.map((d) => d.value)));
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  // As many labels as fit on one line each: fewer when they are long ("15:00", "24 Sept").
  const step = Math.ceil(data.length / (Math.max(...data.map((d) => d.label.length)) > 4 ? 6 : 8));
  if (!data.some((d) => d.value > 0)) return <Empty />;
  return (
    <View style={s.row}>
      <View style={{ width: 50, height: height + 10, justifyContent: "space-between", marginTop: -5 }}>
        {ticks.map((t) => <Text key={t} style={[s.muted, { fontSize: 8, textAlign: "right", paddingRight: 5 }]}>{t ? `KES ${short(top * t)}` : "0"}</Text>)}
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ height }}>
          {ticks.map((t) => <View key={t} style={{ position: "absolute", left: 0, right: 0, top: (1 - t) * height, borderTopWidth: t ? 0.5 : 1, borderTopColor: C.line }} />)}
          <View style={[s.row, { height, alignItems: "flex-end" }]}>
            {data.map((d, i) => (
              <View key={i} style={{ flex: 1, alignItems: "center" }}>
                <View style={{ width: "58%", maxWidth: 30, height: Math.max(d.value ? 2 : 0, (d.value / top) * height), backgroundColor: C.brand, borderTopLeftRadius: 2.5, borderTopRightRadius: 2.5 }} />
              </View>
            ))}
          </View>
        </View>
        <View style={[s.row, { marginTop: 4 }]}>
          {data.map((d, i) => <Text key={i} style={[s.muted, { flex: 1, textAlign: "center", fontSize: 8 }]}>{i % step === 0 ? d.label : ""}</Text>)}
        </View>
      </View>
    </View>
  );
}

/** A section's rows as name, share and amount: what the donut's legend and the bars both list. */
function parts(sec: ReportSection) {
  const pct = sec.columns.findIndex((c) => c.kind === "pct");
  return sec.rows.map((r) => ({ label: String(r[0]), value: Number(r[sec.bars!]), share: pct >= 0 ? `${r[pct]}%` : "" }));
}

/** Shares of one whole, with the total in the middle (the same donut as the page). */
function Donut({ sec }: { sec: ReportSection }) {
  const rows = parts(sec);
  const total = Number(sec.total?.[sec.bars!] ?? 0);
  const R = 43, SW = 12, SIZE = 96;
  let before = 0;
  const label = kes(total);
  return (
    <View style={[s.row, { alignItems: "center", gap: 12 }]}>
      <View style={{ width: SIZE, height: SIZE }}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={R} fill="none" stroke={C.track} strokeWidth={SW} />
          {total > 0 && rows.map((p, i) => {
            if (p.value <= 0) return null;
            const colour = DONUT_COLOURS[i % DONUT_COLOURS.length];
            // One slice that is the whole: an arc can't close on itself, so draw the ring.
            if (p.value >= total) return <Circle key={i} cx={50} cy={50} r={R} fill="none" stroke={colour} strokeWidth={SW} />;
            const a0 = (before / total) * 2 * Math.PI - Math.PI / 2, a1 = ((before + p.value) / total) * 2 * Math.PI - Math.PI / 2;
            before += p.value;
            const at = (a: number) => `${(50 + R * Math.cos(a)).toFixed(3)} ${(50 + R * Math.sin(a)).toFixed(3)}`;
            return <Path key={i} d={`M ${at(a0)} A ${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${at(a1)}`} fill="none" stroke={colour} strokeWidth={SW} />;
          })}
        </Svg>
        <View style={{ position: "absolute", top: 0, left: 0, width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: label.length > 12 ? 8 : 9.5, fontFamily: "Display", color: C.navy }}>{label}</Text>
          <Text style={[s.muted, { fontSize: 8, marginTop: 1 }]}>Product sales</Text>
        </View>
      </View>
      <View style={{ flex: 1 }}>
        {rows.map((p, i) => (
          <View key={i} style={[s.row, { alignItems: "center", marginBottom: i === rows.length - 1 ? 0 : 5 }]}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: DONUT_COLOURS[i % DONUT_COLOURS.length], marginRight: 5 }} />
            <Text style={{ flex: 1, fontSize: 8.5, fontWeight: 600 }}>{p.label}</Text>
            <Text style={[s.muted, { width: 30, fontSize: 8.5, textAlign: "right" }]}>{p.share}</Text>
            <Text style={{ width: 76, fontSize: 8.5, textAlign: "right", fontWeight: 700 }}>{kes(p.value)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A split or ranking as bars: each row's share and amount over its bar. */
function Bars({ sec }: { sec: ReportSection }) {
  const rows = parts(sec);
  const max = Math.max(1, ...rows.map((p) => p.value));
  return (
    <View>
      {rows.map((p, i) => (
        <View key={i} style={{ marginBottom: i === rows.length - 1 ? 0 : 6.5 }}>
          <View style={[s.row, { alignItems: "center", marginBottom: 3 }]}>
            <Text style={{ flex: 1, fontWeight: 600 }}>{p.label}</Text>
            <Text style={[s.muted, { width: 34, textAlign: "right" }]}>{p.share}</Text>
            <Text style={{ width: 100, textAlign: "right", fontWeight: 700 }}>{kes(p.value)}</Text>
          </View>
          <View style={{ height: 6, backgroundColor: C.track, borderRadius: 3 }}>
            <View style={{ width: `${(p.value / max) * 100}%`, height: 6, backgroundColor: C.brand, borderRadius: 3 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A section drawn as a chart card: a donut, bars, or columns where there are many rows (hours). Its note is printed with its table. */
function Chart({ sec, flex }: { sec: ReportSection; flex?: number }) {
  return (
    <Card title={sec.title} flex={flex}>
      {!sec.rows.length ? <Empty /> : sec.donut ? <Donut sec={sec} /> : sec.rows.length > 8 ? <Columns height={72} data={sec.rows.map((r) => ({ label: String(r[0]), value: Number(r[sec.bars!]) }))} /> : <Bars sec={sec} />}
    </Card>
  );
}

/** Column widths: names get the room, figures stay narrow. */
function flexOf(sec: ReportSection, j: number) {
  const c = sec.columns[j];
  if (c.label === "#") return 0.4;
  if (c.kind !== "text") return c.kind === "kes" ? 1.3 : 0.8;
  return j === (sec.primary ?? sec.columns.findIndex((x) => x.kind === "text")) && sec.key !== "orders" ? 3 : 1.5;
}

/** A section as a branded table. Category names are set in a soft pill beside a product. */
function Table({ sec, heading = true }: { sec: ReportSection; heading?: boolean }) {
  const right = (c: Column) => c.kind !== "text";
  const dense = sec.columns.length > 6;
  const size = dense ? 8 : 9;
  const pill = (j: number) => sec.key === "products" && sec.columns[j].label === "Category";
  const cells = (r: Cell[], bold = false) => r.map((v, j) => {
    const c = sec.columns[j], text = String(show(v, c));
    const box = { flex: flexOf(sec, j), paddingHorizontal: 5 };
    if (pill(j) && text && !bold) return <View key={j} style={[box, s.row]}><Text style={{ fontSize: 8, fontWeight: 600, color: C.berry, backgroundColor: C.brandTint, borderRadius: 7, paddingVertical: 2, paddingHorizontal: 7 }}>{text}</Text></View>;
    return <Text key={j} style={[box, { fontSize: size, textAlign: right(c) ? "right" : "left", fontWeight: bold || c.kind === "kes" ? 700 : j === (sec.primary ?? 1) && c.kind === "text" ? 600 : 400 }]}>{text}</Text>;
  });
  const head = (
    <View style={[s.row, { backgroundColor: C.berry, borderRadius: 5, paddingVertical: heading ? 6 : 5 }]}>
      {sec.columns.map((c, j) => <Text key={j} style={[s.th, { fontSize: dense ? 8 : 8.5, flex: flexOf(sec, j), paddingHorizontal: 5, textAlign: right(c) ? "right" : "left" }]}>{c.label === "Share" ? "% of sales" : c.label}</Text>)}
    </View>
  );
  const line = (r: Cell[], i: number) => <View key={i} wrap={false} style={[s.row, { alignItems: "center", paddingVertical: heading ? 5.5 : 3.5, borderBottomWidth: 0.75, borderBottomColor: C.line }]}>{cells(r)}</View>;
  return (
    <View style={{ marginTop: heading ? 16 : 0 }}>
      {/* The heading, the column titles and the first row stay together, so none is left alone at the foot of a page. */}
      <View wrap={false}>
        {heading && (
          <>
            <Text style={{ fontSize: 12, fontFamily: "Display", color: C.navy }}>{sec.title}</Text>
            {sec.note ? <Text style={[s.muted, { fontSize: 8.5, marginTop: 2 }]}>{sec.note}</Text> : null}
            <View style={{ height: 7 }} />
          </>
        )}
        {sec.rows.length ? <>{head}{line(sec.rows[0], 0)}</> : <Empty />}
      </View>
      {sec.rows.slice(1).map((r, i) => line(r, i + 1))}
      {sec.rows.length > 0 && sec.total && <View wrap={false} style={[s.row, { alignItems: "center", paddingVertical: 6.5, backgroundColor: C.brandSoft, borderBottomWidth: 1, borderBottomColor: C.brandLine }]}>{cells(sec.total, true)}</View>}
    </View>
  );
}

function Kpis({ doc }: { doc: ReportDoc }) {
  // Sized so the longest figure stays on one line in its card.
  const size = (length: number, lead: boolean) => (lead ? (length > 17 ? 10 : length > 14 ? 11.5 : length > 12 ? 13 : 15) : length > 12 ? 9.5 : length > 9 ? 11 : length > 7 ? 12.5 : 15);
  return (
    <View style={[s.row, { gap: 7 }]}>
      {doc.kpis.map((k, i) => {
        const lead = i === 0, ink = lead ? C.white : C.navy;
        const up = (k.change ?? 0) >= 0, tone = lead ? C.white : up ? C.mint : C.rose;
        return (
          <View key={k.key} style={{ flex: lead ? 1.3 : 1, borderWidth: 1, borderColor: lead ? C.berry : C.line, borderRadius: 9, backgroundColor: lead ? C.berry : C.white, paddingVertical: 8, paddingHorizontal: 6 }}>
            <View style={[s.row, { alignItems: "center", justifyContent: "space-between" }]}>
              <Text style={{ flex: 1, fontSize: k.label.length > 14 ? 7.2 : 8, fontWeight: 600, color: lead ? C.white : C.muted }}>{k.label}</Text>
              <Icon name={k.key as keyof typeof PDF_ICONS} size={10} colour={lead ? C.white : C.brand} />
            </View>
            <Text style={{ fontSize: size(k.value.length, lead), fontFamily: "Display", color: ink, marginTop: 5 }}>{k.value}</Text>
            {k.change != null ? (
              <View style={[s.row, { alignItems: "center", gap: 3, marginTop: 4 }]}>
                <Svg width={7} height={7} viewBox="0 0 10 10"><Path d={up ? "M5 1 L9.5 9 L0.5 9 Z" : "M5 9 L9.5 1 L0.5 1 Z"} fill={tone} /></Svg>
                <Text style={{ fontSize: 8.5, fontWeight: 700, color: tone }}>{up ? "+" : "-"}{Math.abs(k.change)}%</Text>
                {lead ? <Text style={{ fontSize: 8, color: C.white, marginLeft: 2 }}>vs period before</Text> : null}
              </View>
            ) : <Text style={{ fontSize: 8, marginTop: 4, color: lead ? C.white : C.muted }}>No earlier sales</Text>}
          </View>
        );
      })}
    </View>
  );
}

function ReportPdf({ doc, origin }: { doc: ReportDoc; origin: string }) {
  const overview = doc.tab === "overview";
  // Page 1 draws the charts: the trend, then every split small enough to chart, two to a row.
  const charts = doc.sections.filter((x) => x.bars != null && (x.rows.length <= 8 || x.key === "hours"));
  const cells: ReactNode[] = [
    ...(doc.trend ? [<Card key="trend" title={doc.trend.title} flex={charts.length % 2 ? 0.9 : 1}><Columns data={doc.trend.data} height={charts.length % 2 ? 74 : 72} /></Card>] : []),
    ...charts.map((x, i) => <Chart key={x.key} sec={x} flex={doc.trend && i === 0 && charts.length % 2 ? 1.1 : 1} />),
  ];
  const rows: ReactNode[][] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));
  const top = overview ? doc.sections.find((x) => x.key === "products") : undefined;
  // The tables behind the charts; the Overview's top products are already on page 1.
  const tables = doc.sections.filter((x) => x !== top);

  return (
    <Document title={`${doc.title} ${doc.rangeLabel}`} author="Sparkle Beauty & Cosmetics">
      <Page size="A4" style={s.page}>
        <Frame doc={doc} origin={origin} />

        <View style={[s.row, { alignItems: "center", marginBottom: 10 }]}>
          <View style={{ width: 36, height: 36, borderRadius: 9, backgroundColor: C.berry, alignItems: "center", justifyContent: "center" }}><Icon name="chart" size={19} colour={C.white} /></View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={{ fontSize: 21, fontFamily: "Display", color: C.navy }}>{overview ? "Sales Report" : doc.title}</Text>
            <Text style={{ fontSize: 10, color: C.muted, marginTop: 1 }}>Business Performance Summary</Text>
          </View>
          <View style={{ borderWidth: 1, borderColor: C.brandLine, borderRadius: 9, backgroundColor: C.brandSoft, paddingVertical: 7, paddingHorizontal: 10 }}>
            <View style={[s.row, { alignItems: "center", gap: 6 }]}>
              <Icon name="calendar" size={13} colour={C.brand} />
              <Text style={{ fontSize: 10.5, fontWeight: 700, color: C.navy }}>{doc.rangeLabel}</Text>
              <Text style={[s.muted, { fontSize: 8.5 }]}>({doc.days} day{doc.days === 1 ? "" : "s"})</Text>
            </View>
            {doc.filters.map(([l, v]) => <Text key={l} style={[s.muted, { fontSize: 8.5, marginTop: 2.5 }]}>{l}: {v}</Text>)}
          </View>
        </View>

        <Kpis doc={doc} />
        {rows.map((r, i) => <View key={i} style={[s.row, { gap: 8, marginTop: 8 }]}>{r}</View>)}

        {top && (
          <View wrap={false} style={[s.card, { marginTop: 8 }]}>
            <Text style={s.cardTitle}>{top.title} (by revenue)</Text>
            <Table sec={top} heading={false} />
          </View>
        )}

        <View wrap={false} style={[s.row, { alignItems: "center", marginTop: 8, borderRadius: 9, backgroundColor: C.brandSoft, borderWidth: 1, borderColor: C.brandLine, paddingVertical: 9, paddingHorizontal: 12 }]}>
          <View style={[s.row, { alignItems: "center", gap: 6, width: 88 }]}>
            <Icon name="target" size={16} colour={C.brand} />
            <Text style={{ fontSize: 11.5, fontFamily: "Display", color: C.berry }}>Summary</Text>
          </View>
          <Text style={{ flex: 1, fontSize: 9, lineHeight: 1.4, borderLeftWidth: 1, borderLeftColor: C.brandLine, paddingLeft: 12 }}>{doc.summary}</Text>
        </View>

        {tables.length > 0 && (
          <View break={overview}>
            <Text style={{ fontSize: 15, fontFamily: "Display", color: C.navy, marginTop: overview ? 0 : 18 }}>Detailed breakdown</Text>
            <Text style={[s.muted, { fontSize: 9, marginTop: 2 }]}>The figures behind this report, for {doc.rangeLabel}.</Text>
            {tables.map((x) => <Table key={x.key} sec={x} />)}
          </View>
        )}
      </Page>
    </Document>
  );
}

export async function reportPdf(doc: ReportDoc, origin: string): Promise<Blob> {
  registerFonts(origin);
  return pdf(<ReportPdf doc={doc} origin={origin} />).toBlob();
}
