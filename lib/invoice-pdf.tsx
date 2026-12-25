import { Circle, Document, Ellipse, Font, Image, Page, Path, Rect, StyleSheet, Svg, Text, View, pdf } from "@react-pdf/renderer";
import { INVOICE_FOOTER_CATEGORIES, invoiceView, type InvoiceBundle } from "@/lib/invoices";

// A4 PDF of a tax invoice or credit note: Nicholas's invoice template (2026-10-31, second version), laid out like
// components/invoice-document.tsx. Made in the browser when someone clicks View or Download
// (components/invoice-actions.tsx loads this module only then). Fonts and logo are the site's own
// files in public/.

const C = { brand: "#d0237a", brandSoft: "#fdf0f6", brandLine: "#f6c3dd", blue: "#0aa8f2", navy: "#1c2150", ink: "#1f1a1d", muted: "#645c61",
  line: "#e9e4e7", surface: "#f5f5f7", mint: "#1d7550", mintSoft: "#e5f6ee", amber: "#f59e0b", amberSoft: "#fdf2dd", amberText: "#94590a", rose: "#b42318", roseSoft: "#fce9e9" };

let fontsFor: string | null = null;
function registerFonts(origin: string) {
  if (fontsFor === origin) return;
  // The system's two fonts (AGENTS §10 rule 15). Cantarell has Regular and Bold only, so 600 is Bold.
  Font.register({ family: "Text", fonts: [400, 600, 700].map((w) => ({ src: `${origin}/fonts/cantarell-latin-${w === 400 ? 400 : 700}.woff`, fontWeight: w })) });
  Font.register({ family: "Display", src: `${origin}/fonts/universalis-adf-std-bold.woff` });
  Font.register({ family: "Serif", src: `${origin}/fonts/dm-serif-display-400-normal.woff` });
  Font.register({ family: "Script", src: `${origin}/fonts/great-vibes-400.woff` });
  Font.registerHyphenationCallback((word) => [word]);
  fontsFor = origin;
}

const s = StyleSheet.create({
  page: { fontFamily: "Text", fontSize: 9, color: C.ink, paddingBottom: 150 },
  body: { paddingHorizontal: 36, paddingTop: 32 },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  muted: { color: C.muted },
  label: { fontSize: 7, fontWeight: 600, letterSpacing: 1.4, textTransform: "uppercase", color: C.muted },
  rule: { borderBottomWidth: 1, borderBottomColor: C.line },
  card: { backgroundColor: C.surface, borderRadius: 8, padding: 12 },
  th: { fontSize: 7, fontWeight: 600, letterSpacing: 1, textTransform: "uppercase", color: C.ink },
});
// #, Product, Qty, Unit price, Discount, VAT, Amount
const COLS = [{ w: "5%" }, { w: "31%" }, { w: "7%", r: true }, { w: "15%", r: true }, { w: "13%", r: true }, { w: "13%", r: true }, { w: "16%", r: true }];

function InvoicePage({ bundle, origin }: { bundle: InvoiceBundle; origin: string }) {
  // The same view the page and the DOCX lay out (lib/invoices.ts): no figure is worked out here.
  const v = invoiceView(bundle);
  const kv = (k: string, val: string) => (
    <View key={k} style={[s.row, { marginTop: 4 }]}><Text style={[s.muted, { width: 72 }]}>{k}</Text><Text>{val}</Text></View>
  );

  return (
    <Page size="A4" style={s.page}>
      <View style={s.body}>
        {/* Shop and document */}
        <View style={[s.row, s.rule, { paddingBottom: 16 }]}>
          <View style={[s.row, { flex: 1, gap: 12 }]}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={`${origin}/brand/sparkle-logo.png`} style={{ width: 86, height: 63 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: "Serif", fontSize: 18, color: C.navy }}>{v.seller.name}</Text>
              <Text style={[s.muted, { marginTop: 3 }]}>{v.seller.address}</Text>
              {v.seller.landmark ? <Text style={s.muted}>{v.seller.landmark}</Text> : null}
              {v.seller.pin ? <Text style={{ marginTop: 8, fontWeight: 700 }}>KRA PIN: {v.seller.pin}</Text> : null}
            </View>
          </View>
          <View style={{ borderLeftWidth: 1, borderLeftColor: C.line, paddingLeft: 18, width: 170 }}>
            <Text style={s.label}>{v.docLabel}</Text>
            <Text style={{ fontSize: 26, fontFamily: "Display", color: C.navy, marginTop: 2 }}>{v.number}</Text>
            <View style={[s.row, { alignSelf: "flex-start", alignItems: "center", gap: 5, marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
              backgroundColor: v.status.paid ? C.mintSoft : C.roseSoft }]}>
              {v.status.paid && <Svg width={10} height={10} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={12} fill={C.mint} /><Path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth={2.6} fill="none" /></Svg>}
              <Text style={{ fontWeight: 600, color: v.status.paid ? C.ink : C.rose }}>{v.status.label}</Text>
            </View>
          </View>
        </View>

        {/* Key facts */}
        <View style={[s.row, s.rule, { paddingVertical: 14 }]}>
          {v.facts.map(([k, val], i) => (
            <View key={k} style={{ flex: 1, paddingLeft: i ? 12 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
              <Text style={s.label}>{k}</Text><Text style={{ marginTop: 4, fontSize: 10 }}>{val}</Text>
            </View>
          ))}
          <View style={{ flex: 1, paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: C.line }}>
            <Text style={s.label}>{v.totalLabel}</Text>
            <Text style={{ marginTop: 2, fontSize: 17, fontFamily: "Display", color: C.brand }}>{v.total}</Text>
          </View>
        </View>

        {/* Parties */}
        <View style={[s.row, { gap: 10, marginTop: 14 }]}>
          <View style={[s.card, { flex: 1.35 }]}>
            <Text style={s.label}>Billed to</Text>
            <Text style={{ fontSize: 12, fontWeight: 700, color: C.navy, marginTop: 5 }}>{v.buyer.name}</Text>
            {v.buyer.phone ? <Text style={[s.muted, { marginTop: 2 }]}>{v.buyer.phone}</Text> : null}
            <Text style={[s.muted, { marginTop: 3 }]}>KRA PIN: {v.buyer.pin}</Text>
          </View>
          <View style={[s.card, { flex: 1 }]}>
            <Text style={s.label}>{v.paymentTitle}</Text>
            {v.payments.length === 1 ? (
              <View style={{ marginTop: 2 }}>
                {kv("Method", v.payments[0].method)}
                {kv("Reference", v.payments[0].reference)}
                {kv("Amount paid", v.payments[0].amount)}
              </View>
            ) : v.payments.length ? (
              <View style={{ marginTop: 2 }}>
                {v.payments.map((p, i) => (
                  <View key={i} style={[s.between, { marginTop: 4 }]}>
                    <Text>{p.method}<Text style={s.muted}>{`  ${p.reference}`}</Text></Text><Text>{p.amount}</Text>
                  </View>
                ))}
                <View style={[s.between, { marginTop: 5, paddingTop: 4, borderTopWidth: 1, borderTopColor: C.line }]}>
                  <Text style={{ fontWeight: 700 }}>Amount paid</Text><Text style={{ fontWeight: 700 }}>{v.amountPaid}</Text>
                </View>
              </View>
            ) : <Text style={[s.muted, { marginTop: 4 }]}>—</Text>}
          </View>
        </View>

        {/* Lines */}
        <View style={{ marginTop: 14 }}>
          <View style={[s.row, { backgroundColor: C.brandSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 8 }]} fixed>
            {["#", "Product", "Qty", "Unit price", "Discount", v.vatTitle, "Amount"].map((h, i) => (
              <Text key={i} style={[s.th, { width: COLS[i].w, textAlign: COLS[i].r ? "right" : "left" }]}>{h}</Text>
            ))}
          </View>
          {v.lines.map((l) => (
            <View key={l.no} wrap={false} style={[s.row, s.rule, { paddingHorizontal: 8, paddingVertical: 8 }]}>
              <Text style={{ width: COLS[0].w }}>{l.no}</Text>
              <View style={{ width: COLS[1].w, paddingRight: 6 }}>
                <Text style={{ fontWeight: 700, color: C.navy, fontSize: 9.5 }}>{l.name}</Text>
                {l.sku ? <Text style={[s.muted, { fontSize: 7.5, marginTop: 1 }]}>{l.sku}</Text> : null}
              </View>
              <Text style={{ width: COLS[2].w, textAlign: "right" }}>{l.quantity}</Text>
              <Text style={{ width: COLS[3].w, textAlign: "right" }}>{l.unitPrice}</Text>
              <Text style={{ width: COLS[4].w, textAlign: "right" }}>{l.discount}</Text>
              <View style={{ width: COLS[5].w, alignItems: "flex-end" }}>
                <Text>{l.vat}</Text>
                {l.vatNote ? <Text style={[s.muted, { fontSize: 7 }]}>{l.vatNote}</Text> : null}
              </View>
              <Text style={{ width: COLS[6].w, textAlign: "right", fontWeight: 700 }}>{l.amount}</Text>
            </View>
          ))}
        </View>

        {/* Tax summary and totals */}
        <View style={[s.row, { gap: 18, marginTop: 16 }]} wrap={false}>
          <View style={{ flex: 1 }}>
            <Text style={[s.label, { color: C.navy }]}>Tax summary</Text>
            <View style={[s.row, s.rule, { marginTop: 6, paddingBottom: 4, paddingHorizontal: 4 }]}>
              <Text style={[s.label, { width: "30%" }]}>Rate</Text><Text style={[s.label, { width: "40%", textAlign: "right" }]}>Taxable amount</Text><Text style={[s.label, { width: "30%", textAlign: "right" }]}>VAT amount</Text>
            </View>
            {v.taxSummary.map((t) => (
              <View key={t.rate} style={[s.row, { paddingVertical: 5, paddingHorizontal: 4 }]}>
                <Text style={{ width: "30%" }}>{t.rate}</Text><Text style={{ width: "40%", textAlign: "right" }}>{t.taxable}</Text><Text style={{ width: "30%", textAlign: "right" }}>{t.vat}</Text>
              </View>
            ))}
            <View style={[s.row, { backgroundColor: C.surface, borderRadius: 5, paddingVertical: 6, paddingHorizontal: 4, marginTop: 2 }]}>
              <Text style={{ width: "30%", fontWeight: 700 }}>Total</Text>
              <Text style={{ width: "40%", textAlign: "right", fontWeight: 700 }}>{v.taxTotal.taxable}</Text>
              <Text style={{ width: "30%", textAlign: "right", fontWeight: 700 }}>{v.taxTotal.vat}</Text>
            </View>
          </View>
          <View style={{ flex: 1, backgroundColor: C.brandSoft, borderRadius: 8, padding: 14, alignSelf: "flex-start" }}>
            {v.totals.map(([k, val], i) => <View key={k} style={[s.between, { marginTop: i ? 5 : 0 }]}><Text style={{ fontSize: 10 }}>{k}</Text><Text style={{ fontSize: 10 }}>{val}</Text></View>)}
            <View style={[s.between, { alignItems: "center", marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.brandLine }]}>
              <Text style={{ fontSize: 15, fontFamily: "Display", color: C.navy }}>{v.grandLabel}</Text>
              <Text style={{ fontSize: 18, fontFamily: "Display", color: C.brand }}>{v.total}</Text>
            </View>
            {v.includesVat ? <View style={[s.between, { marginTop: 5 }]}><Text style={{ fontSize: 9, color: C.muted }}>{v.includesVat[0]}</Text><Text style={{ fontSize: 9, color: C.muted }}>{v.includesVat[1]}</Text></View> : null}
          </View>
        </View>

        {/* eTIMS */}
        <View wrap={false} style={[s.row, { gap: 8, marginTop: 16, padding: 12, borderRadius: 8, alignItems: "center", backgroundColor: v.etims.sent ? C.mintSoft : C.amberSoft }]}>
          <Svg width={13} height={13} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={12} fill={v.etims.sent ? C.mint : C.amber} /><Rect x={10.8} y={10} width={2.4} height={8} fill="#fff" /><Circle cx={12} cy={6.6} r={1.5} fill="#fff" /></Svg>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: 700, color: C.amberText, fontSize: 10 }}>{v.etims.title}</Text>
            <Text style={{ marginTop: 2 }}>{v.etims.text}</Text>
          </View>
          <View style={[s.row, { alignItems: "center", gap: 8, borderLeftWidth: 1, borderLeftColor: "#ead7b8", paddingLeft: 12 }]}>
            <Svg width={42} height={42} viewBox="0 0 48 48"><Rect x={1} y={1} width={46} height={46} rx={4} stroke="#d9c39c" strokeWidth={1.5} strokeDasharray="3 3" fill="#fffaf2" />
              <Rect x={14} y={14} width={8} height={8} stroke={C.muted} strokeWidth={1.4} fill="none" /><Rect x={26} y={14} width={8} height={8} stroke={C.muted} strokeWidth={1.4} fill="none" />
              <Rect x={14} y={26} width={8} height={8} stroke={C.muted} strokeWidth={1.4} fill="none" /><Rect x={27} y={27} width={3} height={3} fill={C.muted} /><Rect x={31} y={31} width={3} height={3} fill={C.muted} /></Svg>
            <View style={{ width: 92 }}>
              <Text style={{ fontWeight: 600 }}>{v.etims.qr[0]}</Text>
              <Text style={[s.muted, { marginTop: 1 }]}>{v.etims.qr[1]}</Text>
            </View>
          </View>
        </View>

      </View>

      {/* Footer: thanks and contacts, the script slogan with a heart flourish, what we sell, soft wave and leaf */}
      <View fixed style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 140 }}>
        <Svg width="100%" height={140} viewBox="0 0 800 140" preserveAspectRatio="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <Path d="M0 50 C 180 0, 330 100, 520 50 S 760 10, 800 30 L 800 140 L 0 140 Z" fill={C.brandSoft} />
          <Path d="M0 85 C 200 45, 360 130, 560 85 S 760 60, 800 75 L 800 140 L 0 140 Z" fill="#fbe1ee" opacity={0.6} />
        </Svg>
        <Svg width={80} height={94} viewBox="0 0 120 140" style={{ position: "absolute", right: 4, bottom: 6, opacity: 0.7 }}>
          <Path d="M100 135 C 90 95, 70 60, 30 20" stroke={C.brandLine} strokeWidth={2} fill="none" />
          {[[78, 95, -30], [62, 70, -40], [46, 48, -55], [88, 78, 25], [70, 52, 15], [54, 32, 5]].map(([x, y, r], i) => (
            <Ellipse key={i} cx={x} cy={y} rx={16} ry={6.5} transform={`rotate(${r} ${x} ${y})`} fill={C.brandLine} opacity={0.55 + (i % 3) * 0.12} />
          ))}
        </Svg>
        <View style={{ marginHorizontal: 36, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, alignItems: "center" }}>
          <Text style={[s.muted, { fontSize: 8 }]}>{v.thanks}</Text>
          <Text style={{ fontFamily: "Script", fontSize: 30, color: C.brand, marginTop: 6 }}>{v.slogan}</Text>
          <Svg width={150} height={13} viewBox="0 0 240 20">
            <Path d="M5 10 C 70 16, 100 14, 112 11 M128 11 C 140 14, 170 16, 235 10" stroke={C.brand} strokeWidth={1.4} fill="none" />
            <Path d="M120 16 C 112 10, 112 5, 116 4.5 C 118.5 4.2, 120 6, 120 7.5 C 120 6, 121.5 4.2, 124 4.5 C 128 5, 128 10, 120 16 Z" stroke={C.brand} strokeWidth={1.3} fill="none" />
          </Svg>
          <Text style={{ marginTop: 8, fontSize: 7, fontWeight: 600, letterSpacing: 1.6, textTransform: "uppercase" }}>{INVOICE_FOOTER_CATEGORIES.join("   |   ")}</Text>
        </View>
      </View>
    </Page>
  );
}

/** The PDF and its file name. An order's invoice and credit note go in one document, a page each. */
export async function invoicePdf(bundles: InvoiceBundle[], origin = window.location.origin): Promise<{ blob: Blob; fileName: string }> {
  registerFonts(origin);
  const first = bundles[0].invoice;
  const blob = await pdf(
    <Document title={bundles.map((b) => b.invoice.invoice_number).join(" + ")} author={first.seller_name} subject={`Order ${first.order?.order_number ?? ""}`}>
      {bundles.map((b) => <InvoicePage key={b.invoice.id} bundle={b} origin={origin} />)}
    </Document>,
  ).toBlob();
  return { blob, fileName: `${bundles.map((b) => b.invoice.invoice_number).join("_")}_Sparkle.pdf` };
}
