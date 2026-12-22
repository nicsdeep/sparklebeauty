import { Circle, Document, Font, Image, Page, Path, StyleSheet, Svg, Text, View, pdf } from "@react-pdf/renderer";
import { formatDateTimeFull } from "@/lib/format";
import { DONUT_COLOURS, type Cell, type Column, type ReportDoc, type ReportSection } from "@/lib/report-types";

// A4 PDF of a sales report, laid out for print (not a picture of the page). Made in the browser
// from the Reports page's own report when someone chooses Export → Download PDF; this module and
// the PDF library load only then. Fonts and logo are the site's own files in public/.

const C = { brand: "#d0237a", brandSoft: "#fdf0f6", brandLine: "#f6c3dd", navy: "#1c2150", ink: "#1f1a1d", muted: "#645c61", line: "#e9e4e7", surface: "#f7f5f6", mint: "#1d7550", rose: "#b42318" };

const C_SURFACE = "#efecee";

let fontsFor: string | null = null;
function registerFonts(origin: string) {
  if (fontsFor === origin) return;
  Font.register({ family: "Jakarta", fonts: [400, 600, 700, 800].map((w) => ({ src: `${origin}/fonts/plus-jakarta-sans-${w}.woff`, fontWeight: w })) });
  Font.registerHyphenationCallback((word) => [word]);
  fontsFor = origin;
}

const s = StyleSheet.create({
  page: { fontFamily: "Jakarta", fontSize: 8.5, color: C.ink, paddingTop: 30, paddingBottom: 46, paddingHorizontal: 32 },
  row: { flexDirection: "row" },
  muted: { color: C.muted },
  h2: { fontSize: 11.5, fontWeight: 700, color: C.navy, marginBottom: 6 },
  th: { fontSize: 7, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase", color: C.brand },
  footer: { position: "absolute", left: 32, right: 32, bottom: 18, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: C.brandLine, paddingTop: 6, fontSize: 7.5, color: C.muted },
});

const show = (v: Cell, c: Column) => (typeof v !== "number" ? v : c.kind === "kes" ? v.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : c.kind === "pct" ? `${v}%` : v.toLocaleString("en-KE"));
const short = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : String(Math.round(v)));

/** Column widths: names get the room, figures stay narrow. */
function flex(sec: ReportSection, j: number) {
  const c = sec.columns[j];
  if (c.label === "#") return 0.4;
  if (c.kind !== "text") return c.kind === "kes" ? 1.3 : 0.8;
  return j === (sec.primary ?? sec.columns.findIndex((x) => x.kind === "text")) && sec.key !== "orders" ? 3 : 1.5;
}

function Trend({ trend }: { trend: NonNullable<ReportDoc["trend"]> }) {
  const max = Math.max(1, ...trend.data.map((d) => d.value));
  const step = Math.ceil(trend.data.length / 12);
  const H = 90;
  return (
    <View wrap={false} style={{ marginTop: 14 }}>
      <Text style={s.h2}>{trend.title}</Text>
      <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 10 }}>
        <View style={[s.row, { justifyContent: "space-between", marginBottom: 2 }]}><Text style={[s.muted, { fontSize: 7 }]}>KES {short(max)}</Text></View>
        <View style={[s.row, { height: H, alignItems: "flex-end", borderBottomWidth: 1, borderBottomColor: C.line, borderTopWidth: 0.5, borderTopColor: C.line }]}>
          {trend.data.map((d, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: H }}>
              <View style={{ width: "62%", height: Math.max(d.value ? 1.5 : 0, (d.value / max) * (H - 4)), backgroundColor: C.brand, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
            </View>
          ))}
        </View>
        <View style={[s.row, { marginTop: 3 }]}>
          {trend.data.map((d, i) => <Text key={i} style={[s.muted, { flex: 1, textAlign: "center", fontSize: 6.5 }]}>{i % step === 0 ? d.label : ""}</Text>)}
        </View>
      </View>
    </View>
  );
}

function Bars({ sec }: { sec: ReportSection }) {
  const max = Math.max(1, ...sec.rows.map((r) => Number(r[sec.bars!])));
  return (
    <View style={{ marginBottom: 8 }}>
      {sec.rows.map((r, i) => (
        <View key={i} wrap={false} style={[s.row, { alignItems: "center", marginBottom: 4 }]}>
          <Text style={{ width: 92 }}>{String(r[0])}</Text>
          <View style={{ flex: 1, height: 7, backgroundColor: C.surface, borderRadius: 4 }}>
            <View style={{ width: `${(Number(r[sec.bars!]) / max) * 100}%`, height: 7, backgroundColor: C.brand, borderRadius: 4 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** The same donut as the page: each row's share of the section's total, with its legend beside it. */
function Donut({ sec }: { sec: ReportSection }) {
  const values = sec.rows.map((r) => Number(r[sec.bars!]));
  const total = values.reduce((t, v) => t + v, 0);
  const R = 42;
  let before = 0;
  return (
    <View wrap={false} style={[s.row, { alignItems: "center", gap: 18, marginBottom: 10 }]}>
      <Svg width={92} height={92} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={R} fill="none" stroke={C_SURFACE} strokeWidth={13} />
        {total > 0 && values.map((v, i) => {
          if (v <= 0) return null;
          const colour = DONUT_COLOURS[i % DONUT_COLOURS.length];
          // One slice that is the whole: an arc can't close on itself, so draw the ring.
          if (v >= total) return <Circle key={i} cx={50} cy={50} r={R} fill="none" stroke={colour} strokeWidth={13} />;
          const a0 = (before / total) * 2 * Math.PI - Math.PI / 2, a1 = ((before + v) / total) * 2 * Math.PI - Math.PI / 2;
          before += v;
          const at = (a: number) => `${(50 + R * Math.cos(a)).toFixed(3)} ${(50 + R * Math.sin(a)).toFixed(3)}`;
          return <Path key={i} d={`M ${at(a0)} A ${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${at(a1)}`} fill="none" stroke={colour} strokeWidth={13} />;
        })}
      </Svg>
      <View style={{ flex: 1 }}>
        {sec.rows.map((r, i) => (
          <View key={i} style={[s.row, { alignItems: "center", marginBottom: 4 }]}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: DONUT_COLOURS[i % DONUT_COLOURS.length], marginRight: 6 }} />
            <Text style={{ flex: 1 }}>{String(r[0])}</Text>
            <Text style={[s.muted, { width: 44, textAlign: "right" }]}>{total ? Math.round((values[i] / total) * 1000) / 10 : 0}%</Text>
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
    </View>
  );
}

function Section({ sec }: { sec: ReportSection }) {
  const right = (c: Column) => c.kind !== "text";
  const cells = (r: Cell[], bold = false) => r.map((v, j) => (
    <Text key={j} style={{ flex: flex(sec, j), paddingHorizontal: 4, textAlign: right(sec.columns[j]) ? "right" : "left", fontWeight: bold || sec.columns[j].kind === "kes" ? 700 : 400 }}>{String(show(v, sec.columns[j]))}</Text>
  ));
  return (
    <View style={{ marginTop: 16 }}>
      {/* The heading stays with the start of its table. */}
      <View wrap={false} minPresenceAhead={60}>
        <Text style={s.h2}>{sec.title}</Text>
        {sec.note ? <Text style={[s.muted, { marginTop: -3, marginBottom: 6 }]}>{sec.note}</Text> : null}
      </View>
      {!sec.rows.length ? <Text style={s.muted}>No sales in this period.</Text> : (
        <>
          {sec.donut ? <Donut sec={sec} /> : sec.bars != null && sec.rows.length <= 24 && <Bars sec={sec} />}
          <View style={[s.row, { backgroundColor: C.brandSoft, borderTopLeftRadius: 4, borderTopRightRadius: 4, paddingVertical: 5 }]} wrap={false} minPresenceAhead={40}>
            {sec.columns.map((c, j) => <Text key={j} style={[s.th, { flex: flex(sec, j), paddingHorizontal: 4, textAlign: right(c) ? "right" : "left" }]}>{c.label}</Text>)}
          </View>
          {sec.rows.map((r, i) => <View key={i} wrap={false} style={[s.row, { paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: C.line }]}>{cells(r)}</View>)}
          {sec.total && <View wrap={false} style={[s.row, { paddingVertical: 5, backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.brandLine }]}>{cells(sec.total, true)}</View>}
        </>
      )}
    </View>
  );
}

function ReportPdf({ doc, origin }: { doc: ReportDoc; origin: string }) {
  return (
    <Document title={`${doc.title} ${doc.rangeLabel}`} author="Sparkle Beauty & Cosmetics">
      <Page size="A4" style={s.page}>
        <View style={[s.row, { alignItems: "center", borderBottomWidth: 2, borderBottomColor: C.brand, paddingBottom: 10 }]}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={`${origin}/brand/sparkle-logo-invoice.png`} style={{ width: 58, height: 49 }} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ fontSize: 8, fontWeight: 600, letterSpacing: 1.2, textTransform: "uppercase", color: C.brand }}>Sparkle Beauty &amp; Cosmetics</Text>
            <Text style={{ fontSize: 19, fontWeight: 800, color: C.navy, marginTop: 1 }}>{doc.title}</Text>
            <Text style={{ fontSize: 10, marginTop: 2 }}>{doc.rangeLabel}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[s.muted, { fontSize: 7.5 }]}>Generated</Text>
            <Text style={{ fontWeight: 600 }}>{formatDateTimeFull(doc.generatedAt)}</Text>
            {doc.filters.map(([l, v]) => <Text key={l} style={[s.muted, { marginTop: 1.5 }]}>{l}: {v}</Text>)}
          </View>
        </View>

        <View style={[s.row, { gap: 6, marginTop: 12 }]}>
          {doc.kpis.map((k) => (
            <View key={k.key} style={{ flex: 1, borderWidth: 1, borderColor: C.brandLine, borderRadius: 6, backgroundColor: C.brandSoft, paddingVertical: 7, paddingHorizontal: 8 }}>
              <Text style={[s.muted, { fontSize: 7.5 }]}>{k.label}</Text>
              <Text style={{ fontSize: k.value.length > 13 ? 8.5 : k.value.length > 10 ? 10 : 12, fontWeight: 800, color: C.navy, marginTop: 2 }}>{k.value}</Text>
              {k.change != null ? <Text style={{ fontSize: 7, fontWeight: 600, marginTop: 2, color: k.change >= 0 ? C.mint : C.rose }}>{k.change >= 0 ? "+" : "-"}{Math.abs(k.change)}% vs period before</Text> : null}
            </View>
          ))}
        </View>

        <View style={{ marginTop: 12 }}>
          <Text style={s.h2}>Summary</Text>
          <Text>{doc.summary}</Text>
        </View>

        {doc.trend && <Trend trend={doc.trend} />}
        {doc.sections.map((sec) => <Section key={sec.key} sec={sec} />)}

        <View style={s.footer} fixed>
          <Text>Sparkle Beauty &amp; Cosmetics · {doc.title} · {doc.rangeLabel}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function reportPdf(doc: ReportDoc, origin: string): Promise<Blob> {
  registerFonts(origin);
  return pdf(<ReportPdf doc={doc} origin={origin} />).toBlob();
}
