import { Fragment, type CSSProperties } from "react";
import localFont from "next/font/local";
import { QrCode } from "lucide-react";
import { cx } from "@/components/ui";
import { formatDateTimeFull, kes, PAYMENT_LABEL } from "@/lib/format";
import { offlineNote, type ReceiptData } from "@/lib/receipt";
import type { StoreSettings } from "@/lib/store-types";
import { ReceiptPrintSize } from "@/components/receipt-print-size";

// The one receipt used everywhere (Nicholas's design and spec, 2026-11-02): an 80 mm till-roll
// slip, about 85% white and navy text, 10% light gray, 5% Sparkle pink/blue accents.
// `receipt-print` makes it the only thing printed, on an 80 mm page as long as the receipt (globals.css,
// ReceiptPrintSize).
//   Inter (400/500/600/700) for everything; Dancing Script only for the thank-you line.
//   Money: tabular figures, right-aligned, navy; Sparkle pink only for the final total.
// Bundled with the site (public/fonts, also used by the receipt PDF; SIL OFL, from Fontsource) so builds never depend on downloading them.
const inter = localFont({
  src: [
    { path: "../public/fonts/inter-latin-400.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/inter-latin-500.woff2", weight: "500", style: "normal" },
    { path: "../public/fonts/inter-latin-600.woff2", weight: "600", style: "normal" },
    { path: "../public/fonts/inter-latin-700.woff2", weight: "700", style: "normal" },
  ],
  fallback: ["Arial", "Helvetica", "sans-serif"],
});
const script = localFont({ src: "../public/fonts/dancing-script-latin-500.woff2", weight: "500" });

const C = {
  pink: "var(--color-brand-600)", navy: "var(--color-navy)", body: "var(--color-ink)", muted: "var(--color-ink-muted)",
  line: "var(--color-line)", dash: "var(--color-ink-muted)", gray: "var(--color-surface)", pinkSoft: "var(--color-brand-50)",
};
const money: CSSProperties = { fontVariantNumeric: "tabular-nums" };
const Solid = () => <div className="my-3" style={{ borderTop: `1px solid ${C.line}` }} />;
const Dashed = () => <div className="my-3" style={{ borderTop: `1px dashed ${C.dash}` }} />;

/** Torn-paper edge along the top or bottom of the slip (screen only). */
function Edge({ bottom }: { bottom?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 120 6" preserveAspectRatio="none" className={cx("block h-2 w-full text-white print:hidden", bottom && "rotate-180")}>
      <path d="M0 6 L0 3 L5 0 L10 3 L15 0 L20 3 L25 0 L30 3 L35 0 L40 3 L45 0 L50 3 L55 0 L60 3 L65 0 L70 3 L75 0 L80 3 L85 0 L90 3 L95 0 L100 3 L105 0 L110 3 L115 0 L120 3 L120 6 Z" fill="currentColor" />
    </svg>
  );
}

/** A label/amount row, amount right-aligned in tabular figures. */
function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
      <dt style={{ color: C.body }}>{label}</dt>
      <dd className={strong ? "font-semibold" : "font-medium"} style={{ ...money, color: C.navy }}>{value}</dd>
    </div>
  );
}

export function ReceiptDocument({ receipt: r, store, className }: { receipt: ReceiptData; store: StoreSettings; className?: string }) {
  const d = new Date(r.issuedAt);
  const date = d.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });
  const time = d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Africa/Nairobi" }).toUpperCase();
  const stamp = (iso: string) => `${new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" })}, ${new Date(iso).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Africa/Nairobi" }).toUpperCase()}`;
  const meta: [string, string][] = r.held
    ? [["No:", r.number], ["Suspended:", stamp(r.issuedAt)], [r.held.active ? "Held until:" : "Was held until:", stamp(r.held.until)]]
    : [["No:", r.number], ["Date:", date], ["Time:", time]];
  if (r.channel === "online") meta.push(["Sold:", "Online shop"]);
  else if (r.cashier) meta.push(["Cashier:", r.cashier]);
  meta.push(["Customer:", r.customer]);
  if (r.held?.note) meta.push(["Note:", r.held.note]);
  // What the customer handed over: the cash given at the till (when known) plus M-Pesa, card and bank.
  const cashKept = r.payments.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0);
  const handedOver = r.payments.reduce((s, p) => s + p.amount, 0) - cashKept + (r.cashReceived ?? cashKept);

  return (
    <div className={cx(inter.className, "receipt-print mx-auto w-full max-w-[320px] drop-shadow-[0_10px_24px_rgba(15,23,56,0.14)] print:drop-shadow-none", className)}
      style={{ color: C.body }} title={formatDateTimeFull(r.issuedAt)}>
      <ReceiptPrintSize />
      <Edge />
      <article className="bg-white px-6 pb-5 pt-4 leading-snug">
        {/* Shop */}
        <header className="text-center text-[11.5px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/sparkle-logo.svg" alt={store.name} width={1466} height={1073} className="mx-auto h-auto w-[110px]" />
          <p className="mt-2">{store.address}</p>
          {store.landmark && <p>{store.landmark}</p>}
          {store.kra_pin && <p className="mt-1"><span className="font-semibold" style={{ color: C.navy }}>KRA PIN:</span> {store.kra_pin}</p>}
        </header>

        <Dashed />
        <h2 className={cx("text-center font-bold tracking-tight", r.held ? "text-[21px]" : "text-[24px]")} style={{ color: C.navy }}>{r.held ? "SUSPENDED SALE" : "RECEIPT"}</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-[11.5px]">
          {meta.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd className="font-medium" style={{ color: C.navy }}>{v}</dd></Fragment>)}
        </dl>
        {r.offline && <p className="mt-2 rounded px-2 py-1 text-center text-[10.5px]" style={{ background: C.gray, color: C.muted }}>{offlineNote(r)}</p>}

        <Dashed />
        {/* Items */}
        <div className="grid grid-cols-[1.75rem_1fr_auto] rounded-[5px] px-2 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em]" style={{ background: C.pinkSoft, color: C.navy }}>
          <span>Qty</span><span>Item</span><span className="text-right">Amount</span>
        </div>
        <ul>
          {r.lines.map((l, i) => (
            <li key={i} className="grid grid-cols-[1.75rem_1fr_auto] gap-x-1 px-2 py-2" style={{ borderBottom: `1px solid ${C.line}` }}>
              <span className="text-[12.5px]" style={{ ...money, color: C.navy }}>{l.quantity}</span>
              <span>
                <span className="block text-[12.5px] font-semibold" style={{ color: C.navy }}>{l.name}</span>
                {l.sku && <span className="block text-[9.5px]" style={{ color: C.muted }}>{l.sku}</span>}
              </span>
              <span className="text-right text-[12.5px] font-semibold" style={{ ...money, color: C.navy }}>{kes(l.amount)}</span>
            </li>
          ))}
        </ul>

        {/* Totals */}
        <dl className="mt-3 space-y-0.5">
          <Row label={r.vatIncluded ? "Subtotal" : "Subtotal (excl. VAT)"} value={kes(r.subtotal)} strong />
          {r.discount > 0 && <Row label="Discount" value={`-${kes(r.discount)}`} strong />}
          {r.delivery > 0 && <Row label="Delivery" value={kes(r.delivery)} strong />}
          {r.tax > 0 && !r.vatIncluded && <Row label={r.vatLabel} value={kes(r.tax)} strong />}
        </dl>
        <div className="mt-3 flex items-center justify-between rounded-[5px] px-3 py-2.5" style={{ background: C.pinkSoft }}>
          <span className="text-[21px] font-bold uppercase" style={{ color: C.navy }}>Total</span>
          <span className="text-[24px] font-bold" style={{ ...money, color: C.pink }}>{kes(r.total)}</span>
        </div>
        {r.vatIncluded && r.tax > 0 && <p className="mt-1 text-right text-[11px]" style={{ color: C.muted }}>{r.vatLabel.replace("VAT", "Includes VAT")}: {kes(r.tax)}</p>}

        {/* A suspended sale's slip ends here: it is not paid and is not a receipt. */}
        {r.held ? <>
          <p className="mt-3 rounded-[5px] px-3 py-2 text-center text-[11.5px]" style={{ border: `1px solid ${C.navy}`, color: C.navy }}>
            <span className="block font-bold uppercase tracking-[0.06em]">Not paid · This is not a receipt</span>
            {r.held.active ? "The items are held until the time above." : "The items are no longer held."}
          </p>
          <Dashed />
          <p className={cx(script.className, "text-center text-[21px]")} style={{ color: C.navy }}>{r.held.active ? "We are keeping it for you." : "Thank you."}</p>
          <Solid />
        </> : <>
        {/* Payment */}
        <Solid />
        <dl className="space-y-0.5">
          {r.payments.length === 1
            ? <Row label="Payment method:" value={PAYMENT_LABEL[r.payments[0].method]} />
            : r.payments.map((p, i) => <Row key={i} label={`${PAYMENT_LABEL[p.method]}:`} value={kes(p.amount)} />)}
          {r.payments.length === 1 && r.payments[0].reference && <Row label="Reference:" value={r.payments[0].reference} />}
          <Row label="Amount paid:" value={kes(handedOver)} strong />
          {!!r.change && <Row label="Change:" value={kes(r.change)} strong />}
        </dl>
        {r.invoiceNumber && (
          <dl className="mt-1 space-y-0.5 text-[11px]" style={{ color: C.muted }}>
            {r.invoiceNumber && <div className="flex justify-between"><dt>Tax invoice</dt><dd>{r.invoiceNumber}</dd></div>}
          </dl>
        )}

        {/* Thanks, eTIMS, slogan */}
        <Dashed />
        <p className={cx(script.className, "text-center text-[21px]")} style={{ color: C.navy }}>Thank you for shopping with us.</p>
        <div className="mt-3 flex flex-col items-center gap-1.5 text-center">
          {/* Black-on-white QR from KRA once eTIMS accepts the sale; until then an empty, labelled space. */}
          <span className="grid size-[85px] place-items-center rounded" style={{ border: `1px dashed ${C.dash}`, color: C.muted }}><QrCode className="size-9 opacity-40" /></span>
          <p className="text-[10.5px]" style={{ color: C.body }}>Scan to verify receipt (eTIMS)</p>
          <p className="text-[9.5px]" style={{ color: C.muted }}>Available once sent to KRA</p>
        </div>
        <Solid />
        </>}
        <p className="text-center text-[10.5px] font-semibold uppercase tracking-[0.25em]" style={{ color: C.pink }}>Glow • Slay • Sparkle</p>
      </article>
      <Edge bottom />
    </div>
  );
}
