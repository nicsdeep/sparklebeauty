"use client";

import { useCan, usePosOnly } from "@/components/admin/perms";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote, BadgePercent, CheckCircle2, ChevronDown, CircleAlert, CreditCard, History, Minus, PauseCircle, Plus,
  Landmark, Printer, RefreshCw, Search, ShoppingCart, Smartphone, Store, Trash2, UserPlus, UserRound, WifiOff, X,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { Badge, Button, cx, inputClass } from "@/components/ui";
import { ProductImage } from "@/components/shop/product-image";
import { formatDateTime, kes, maskPhone } from "@/lib/format";
import { PosClock } from "./clock";
import { safeAction } from "@/lib/safe-action";
import { MpesaRequest } from "./mpesa-request";
import { useLiveTopic } from "@/lib/live";
import { orderTax, type TaxType } from "@/lib/tax";
import { vatHeading } from "@/lib/invoices";
import type { ReceiptData } from "@/lib/receipt";
import { ReceiptActions } from "@/components/receipt-actions";
import { ReceiptDocument } from "@/components/receipt-document";
import { breakFor, ruleLabel, type PriceBreak, type PriceRule, type QuoteLine } from "@/lib/pricing";
import { incentives } from "@/lib/incentives";
import type { StoreSettings } from "@/lib/store-types";
import {
  completeSale, listSuspensions, posPriceSheet, posQuote, sendPosMpesa, suspendSale,
  type PosMpesaState, type PosPaymentMethod, type PosReceiptLine, type PosRecordedPayment, type PosSaleResult, type PosSuspension,
} from "../actions";
import { newClientRef } from "@/lib/client-ref";
import { loadQueue, saveQueue, type QueuedSale } from "./offline-queue";
import { keepPosForOffline, serverAnswers } from "@/lib/pos-offline";
import { ProductFinder } from "./product-finder";
import { readCatalog, writeCatalog } from "./catalog-cache";

export type PosItem = {
  variantId: string; productId: string; sku: string; barcode: string | null; /** The name in the shop's own list: searched, never shown. */ listName?: string | null; name: string; variantName: string | null; image: string | null;
  category: string; group: string; retail: number; available: number; low: boolean;
  /** Brand (used as supplier) and the variant's attributes, for search, filters and the variant picker. */
  brand: string | null; color: string | null; shade: string | null; size: string | null; length: string | null;
  /** eTIMS tax type and VAT % (prices include VAT; the VAT inside them goes on the receipt and invoice). */
  taxType: TaxType; taxRate: number;
};
export type PosCustomer = { id: string; name: string; phone: string; email: string; business: string | null };
/** `top`: one of the main groups (Hair, Skincare…), shown as the category tiles. */
export type PosCategory = { slug: string; name: string; top: boolean };

type Line = { variantId: string; qty: number };
/** One part of the payment. amount "" means "whatever is left to pay" (for M-Pesa, card or bank). */
/** `promptId`: the M-Pesa request Safaricom confirmed for this part (real M-Pesa only). */
type Tender = { id: string; method: PosPaymentMethod; amount: string; phone: string; reference: string; promptId?: string };
/** The shared receipt (lib/receipt.ts) plus the customer, to prefill where it's sent. */
type Receipt = ReceiptData & { customerRef: PosCustomer | null };
type Sheet = Record<string, PriceBreak[]>;

const MAX_TENDERS = 5;
const CART_KEY = "sparkle-pos-cart-v1";
const METHODS = [["mpesa", Smartphone], ["cash", Banknote], ["card", CreditCard], ["bank_transfer", Landmark]] as const;
const SHORT_LABEL: Record<PosPaymentMethod, string> = { mpesa: "M-Pesa", cash: "Cash", card: "Card", bank_transfer: "Bank" };
// Ten letters and numbers, starting with a letter: a phone number is never a code.
const isMpesaCode = (v: string) => /^[A-Z][A-Z0-9]{9}$/i.test(v.trim());
const newTender = (method: PosPaymentMethod, phone = ""): Tender => ({ id: Math.random().toString(36).slice(2), method, amount: "", phone, reference: "" });

/** Amount each tender pays: typed amounts as entered; the last blank M-Pesa/card/bank one takes the balance. */
function settle(tenders: Tender[], total: number) {
  const typed = tenders.map((t) => (t.amount === "" ? null : Number(t.amount) || 0));
  const fixed = typed.reduce<number>((a, v) => a + (v ?? 0), 0);
  const auto = tenders.map((t, i) => (t.amount === "" && t.method !== "cash" ? i : -1)).filter((i) => i >= 0).pop() ?? -1;
  const amounts = typed.map((v, i) => v ?? (i === auto ? Math.max(0, total - fixed) : 0));
  const paid = amounts.reduce((a, v) => a + v, 0);
  const cash = amounts.reduce((a, v, i) => a + (tenders[i].method === "cash" ? v : 0), 0);
  const nonCash = paid - cash;
  return { amounts, paid, cash, nonCash, balance: Math.max(0, total - paid), change: Math.max(0, paid - total), overCharged: nonCash > total };
}
const isNetworkError = (e: unknown) => e instanceof TypeError || /fetch|network|failed to fetch/i.test(String((e as Error)?.message ?? e));

/** What the till sells from (`catalog-data.ts`, served at /admin/pos/catalog). */
export type PosCatalog = {
  items: PosItem[]; categories: PosCategory[]; customers: PosCustomer[]; walkInSheet: Sheet; threshold: number;
  /** Variant ids by real sales: best sellers (90 days), fast movers (7 days), this cashier's recent sales. */
  /** Frequently Sold: option ids, most sold first; `own` when it starts with this cashier's own sales. */
  activity: { frequent: string[]; own: boolean };
  /** Only the first screen (Frequently Sold); the whole list is still on its way. */
  partial?: boolean;
};

/**
 * Loads the catalogue once the page is open, and again whenever the page is re-rendered (a live
 * update or a finished sale gives a new `version`). While a reload runs, the till keeps working
 * with what it has.
 */
/** Where a customer pays M-Pesa from their own phone: the shop's till (Buy Goods) or paybill number. */
export type PayTo = { kind: "till" | "paybill"; number: string };

export function PosTerminal({ store, cashier, userId, version, first, payTo = null }: {
  store: StoreSettings; cashier: string | null; userId: string; version: number;
  payTo?: PayTo | null;
  /** The first screen, sent with the page to a device that has no kept list (null otherwise). */
  first: Promise<PosCatalog | null> | null;
}) {
  const [catalog, setCatalog] = useState<PosCatalog | null>(null);
  // True while the screen shows the list kept on this device and the fresh one is still on its way.
  const [fromDevice, setFromDevice] = useState(false);
  const showFirst = useCallback((c: PosCatalog) => setCatalog((now) => now ?? c), []);
  useEffect(() => {
    if (!userId) return;
    const ctrl = new AbortController();
    readCatalog(userId).then((kept) => {
      if (ctrl.signal.aborted) return;
      if (kept) return setCatalog((c) => { if (c) return c; setFromDevice(true); return kept; });
      // The device said it had a list but no longer does, so the page sent no first screen: ask for it.
      if (!first) fetch("/admin/pos/catalog?first=1", { cache: "no-store", signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null)).then((c: PosCatalog | null) => { if (c) showFirst(c); }).catch(() => {});
    });
    return () => ctrl.abort();
    // `first` is a new promise on every render of the page; only the first one matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, showFirst]);
  const [failed, setFailed] = useState(false);
  // The server answers, but this person's sign-in has ended (the POS was opened from this computer's kept copy).
  const [signedOut, setSignedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Opened from this computer's kept copy: the page may be from before a release.
  const fromKeptCopy = useRef(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/admin/pos/catalog", { cache: "no-store", signal: ctrl.signal })
      .then((r) => {
        const toSignIn = r.redirected && new URL(r.url).pathname.startsWith("/login");
        setSignedOut(toSignIn);
        return r.ok && !toSignIn ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`));
      })
      .then((c: PosCatalog) => {
        // The internet is back after an offline start: take the page afresh from the server, so
        // the waiting sales are sent by today's program. The sale being built is kept by the tab.
        if (fromKeptCopy.current && !document.querySelector('[role="dialog"]')) { window.location.reload(); return; }
        setCatalog(c); setFromDevice(false); setFailed(false);
        if (userId) writeCatalog(userId, c);
        // The whole list is here, so this computer can open the POS with no internet from now on:
        // keep the page and its program files, the receipt's PDF maker included.
        if (!c.partial) { keepPosForOffline(userId); import("@/lib/receipt-pdf").catch(() => {}); }
      })
      .catch(() => { if (!ctrl.signal.aborted) { setFailed(true); if (attempt === 0) fromKeptCopy.current = true; } });
    return () => ctrl.abort();
  }, [version, attempt, userId]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  if (catalog) return <Till {...catalog} store={store} cashier={cashier} userId={userId} payTo={payTo} refreshing={fromDevice} partial={!!catalog.partial} unreachable={failed} signedOut={signedOut} onReachable={retry} />;
  return (
    <div className="grid min-h-[60vh] place-items-center lg:h-[calc(100dvh-6.5rem-1px)] lg:min-h-0" role="status" aria-live="polite">
      {first && <Suspense fallback={null}><FirstScreen data={first} onData={showFirst} /></Suspense>}
      {failed ? (
        <div className="space-y-3 text-center">
          <p className="flex items-center justify-center gap-2 font-semibold"><CircleAlert className="size-5 text-rose-fg" /> Couldn&apos;t load products and prices.</p>
          <p className="text-sm text-ink-muted">Check the connection and try again.</p>
          <Button size="sm" onClick={retry}><RefreshCw className="size-4" /> Try again</Button>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-sm text-ink-muted"><RefreshCw className="size-4 animate-spin" /> Opening POS…</p>
      )}
    </div>
  );
}

/** Waits for the first screen that came with the page and hands it over; shows nothing itself. */
function FirstScreen({ data, onData }: { data: Promise<PosCatalog | null>; onData: (c: PosCatalog) => void }) {
  const c = use(data);
  useEffect(() => { if (c) onData(c); }, [c, onData]);
  return null;
}

function Till({ items, categories, customers, walkInSheet, threshold, store, cashier, userId, payTo, activity, refreshing, partial, unreachable, signedOut, onReachable }: PosCatalog & {
  payTo: PayTo | null;
  /** Who is signed in: a sale being built belongs to that person only. */
  userId: string;
  store: StoreSettings; cashier: string | null; refreshing: boolean; partial: boolean;
  /** The product list could not be fetched: the POS was opened, or is running, with no internet. */
  unreachable: boolean;
  /** The internet is back but the sign-in has ended: sales keep being saved until the person signs in. */
  signedOut: boolean;
  /** The server answers again: fetch the list afresh. */
  onReachable: () => void;
}) {
  const router = useRouter();
  const itemsBy = useMemo(() => new Map(items.map((i) => [i.variantId, i])), [items]);

  // Sale being built
  const [lines, setLines] = useState<Line[]>([]);
  const [customer, setCustomer] = useState<PosCustomer | null>(null);
  const can = useCan();
  // A cashier's menu already has My Sales; everyone else gets that link among the sale actions.
  const posOnly = usePosOnly();
  const [discountPct, setDiscountPct] = useState("");
  const [tenders, setTenders] = useState<Tender[]>(() => [newTender("mpesa")]);
  const [mpesaSent, setMpesaSent] = useState(false);
  // Real M-Pesa: the request now on a customer's phone, and which part of the payment it is for.
  const [request, setRequest] = useState<{ id: string; tenderId: string; phone: string; amount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(null);

  // Browsing
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerOpen, setCustomerOpen] = useState(false);
  // Highlighted row in the customer list: 0 is Walk-in, then the matches (arrow keys move it).
  const [customerActive, setCustomerActive] = useState(0);
  const [panel, setPanel] = useState<null | "suspend" | "manual" | "sync">(null);
  // A computer: the search bar and the customer sit above the sale, on the left (searchHost).
  const [wide, setWide] = useState(false);
  const [searchHost, setSearchHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const set = () => setWide(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  // Cancel asks for a second press, so a sale is not thrown away by a slip.
  const [cancelAsk, setCancelAsk] = useState(false);
  useEffect(() => { if (!cancelAsk) return; const t = setTimeout(() => setCancelAsk(false), 4000); return () => clearTimeout(t); }, [cancelAsk]);
  // Below the lg breakpoint the sale panel is a drawer opened from the bar at the bottom.
  const [cartOpen, setCartOpen] = useState(false);
  // The sale panel shows the cart, then (Proceed to Payment) how it's paid.
  const [step, setStep] = useState<"cart" | "pay">("cart");
  const [showDiscount, setShowDiscount] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  useEffect(() => { if (!added) return; const t = setTimeout(() => setAdded(null), 1800); return () => clearTimeout(t); }, [added]);
  // Suspended sales (database) and the one loaded into the cart, if any.
  const [suspensions, setSuspensions] = useState<PosSuspension[]>([]);
  const [resumed, setResumed] = useState<PosSuspension | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const discountRef = useRef<HTMLInputElement>(null);

  // Pricing: the engine's breaks per customer; server confirmation of the current cart.
  const [sheets, setSheets] = useState<Record<string, Sheet>>({ "walk-in": walkInSheet });
  const [confirmed, setConfirmed] = useState<{ key: string; lines: Record<string, QuoteLine> } | null>(null);
  const sheetKey = customer?.id ?? "walk-in";
  const sheet = sheets[sheetKey];

  // Connection and offline queue
  const [navOnline, setNavOnline] = useState(true);
  const [serverOk, setServerOk] = useState(true);
  const [queue, setQueue] = useState<QueuedSale[]>([]);
  const [syncing, setSyncing] = useState(false);
  // Half-minute beat for held sales that run out (the clock on screen ticks by itself: clock.tsx).
  const [now, setNow] = useState(() => new Date());
  const online = navOnline && serverOk;

  // The product list is the POS's proof that the server answers and knows this person.
  useEffect(() => { setServerOk(!unreachable); }, [unreachable]);
  const listMissing = useRef(unreachable);
  listMissing.current = unreachable;
  // Offline: ask the server every 15 seconds whether it answers again (a Wi-Fi with no internet
  // behind it never tells the browser it is back). Nothing is asked while the POS is online.
  const back = useRef(onReachable);
  back.current = onReachable;
  useEffect(() => {
    if (online || signedOut) return;
    const probe = setInterval(async () => {
      if (!(await serverAnswers())) return;
      setNavOnline(true);
      if (listMissing.current) back.current(); else setServerOk(true);
    }, 15000);
    return () => clearInterval(probe);
  }, [online, signedOut]);

  useEffect(() => {
    setQueue(loadQueue());
    const up = () => { setNavOnline(true); if (listMissing.current) back.current(); else setServerOk(true); };
    const down = () => setNavOnline(false);
    setNavOnline(navigator.onLine);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); clearInterval(tick); };
  }, []);
  useEffect(() => { setSheets((s) => ({ ...s, "walk-in": walkInSheet })); }, [walkInSheet]);

  // Load the selected customer's price breaks (cached for offline use).
  useEffect(() => {
    if (!customer || sheets[customer.id] || !online) return;
    posPriceSheet(customer.id).then((r) => { if (r.ok) setSheets((s) => ({ ...s, [customer.id]: r.data })); }).catch(() => setServerOk(false));
  }, [customer, sheets, online]);

  const cartKey = `${sheetKey}|${lines.map((l) => `${l.variantId}:${l.qty}`).join(",")}`;
  const confirm = useCallback(async (key: string, cust: string | null, ls: Line[]) => {
    try {
      const res = await posQuote(cust, ls.map((l) => ({ variant_id: l.variantId, quantity: l.qty })));
      if (res.ok) setConfirmed({ key, lines: Object.fromEntries(res.data.map((q) => [q.variant_id, q])) });
      setServerOk(true);
    } catch (e) { if (isNetworkError(e)) setServerOk(false); }
  }, []);
  useEffect(() => {
    if (!lines.length || !online) return;
    const t = setTimeout(() => confirm(cartKey, customer?.id ?? null, lines), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, online]);

  // Live: another channel sold or restocked something in this cart -> re-confirm it.
  const liveCart = useRef({ key: cartKey, customer: customer?.id ?? null, lines });
  liveCart.current = { key: cartKey, customer: customer?.id ?? null, lines };
  const live = useLiveTopic("catalog", (event, payload) => {
    const c = liveCart.current;
    if (c.lines.length && (event === "catalog" || c.lines.some((l) => l.variantId === payload.variant_id))) confirm(c.key + "*", c.customer, c.lines);
  });

  // Back on the live connection after a gap: updates may have been missed, so re-confirm the cart.
  const wasLive = useRef(true);
  useEffect(() => {
    if (live === "live" && !wasLive.current) {
      const c = liveCart.current;
      if (c.lines.length) confirm(c.key + "*", c.customer, c.lines);
      refreshSuspensionsRef.current();
    }
    wasLive.current = live === "live";
  }, [live, confirm]);
  const refreshSuspensionsRef = useRef<() => void>(() => {});

  /** Price of a line: the server's confirmed quote, else the engine's break for this quantity. */
  const priceOf = (l: Line): { unit: number; rule: PriceRule; minQty: number; retail: number; available: number } => {
    const item = itemsBy.get(l.variantId);
    const q = confirmed?.lines[l.variantId];
    const exact = q && q.quantity === l.qty && confirmed!.key.startsWith(cartKey);
    const b = breakFor(sheet?.[l.variantId], l.qty);
    return {
      unit: exact ? q.unit_price : b?.unit_price ?? item?.retail ?? 0,
      rule: exact ? q.rule : b?.rule ?? "retail",
      minQty: (exact ? breakFor(q.breaks, q.quantity) : b)?.min_qty ?? 1,
      retail: item?.retail ?? 0,
      available: q ? q.available : item?.available ?? 0,
    };
  };
  const priced = lines.map((l) => ({ ...l, item: itemsBy.get(l.variantId)!, price: priceOf(l) })).filter((l) => l.item);
  const subtotal = priced.reduce((s, l) => s + l.price.unit * l.qty, 0);
  const pct = Math.min(100, Math.max(0, Number(discountPct) || 0));
  const discount = Math.round((subtotal * pct) / 100);
  // VAT inside the (VAT-inclusive) prices, to the cent as the server will record it.
  const vat = orderTax(priced.map((l) => ({ amount: l.price.unit * l.qty, rate: l.item.taxRate })), discount);
  const total = vat.total;
  const units = priced.reduce((s, l) => s + l.qty, 0);
  const pay = settle(tenders, total);
  // Same rule as the website cart (lib/incentives): the product closest to its wholesale break.
  // No delivery at the till, so no free-delivery nudge.
  const nudges = incentives(priced.map((l) => ({ name: l.item.name, quantity: l.qty, breaks: sheet?.[l.variantId], available: l.price.available })));
  const allConfirmed = !online || priced.every((l) => confirmed?.key.startsWith(cartKey) && confirmed.lines[l.variantId]?.quantity === l.qty);

  const matchingCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    return customers.filter((c) => !q || `${c.name} ${c.phone} ${c.business ?? ""}`.toLowerCase().includes(q)).slice(0, 8);
  }, [customers, customerQuery]);

  const qtyOf = (id: string) => lines.find((l) => l.variantId === id)?.qty ?? 0;
  function addItem(item: PosItem, qty = 1) {
    setError(null);
    const want = qtyOf(item.variantId) + qty;
    const max = item.available + heldFor(item.variantId);
    if (want > max) { setError(`Only ${max} of ${item.name} in stock${online ? "" : " (last known)"}.`); return; }
    setLines((prev) => (prev.some((l) => l.variantId === item.variantId)
      ? prev.map((l) => (l.variantId === item.variantId ? { ...l, qty: want } : l))
      : [...prev, { variantId: item.variantId, qty }]));
    setAdded(`Added ${item.name}${item.variantName ? ` (${item.variantName})` : ""}`);
  }
  const setQty = (id: string, qty: number) => setLines((prev) => prev.flatMap((l) => {
    if (l.variantId !== id) return [l];
    if (qty <= 0) return [];
    const max = (itemsBy.get(id)?.available ?? qty) + heldFor(id);
    if (qty > max) setError(`Only ${max} in stock${online ? "" : " (last known)"}.`);
    return [{ ...l, qty: Math.min(qty, max, 500) }];
  }));

  function pickCustomer(c: PosCustomer | null) {
    if (c && !online && !sheets[c.id]) { setError("Offline: this customer's prices aren't loaded on this device, so they can't be selected until the connection returns."); return; }
    setCustomer(c);
    setCustomerQuery("");
    setCustomerOpen(false);
    setTenders((ts) => ts.map((t) => (t.method === "mpesa" && !t.phone ? { ...t, phone: c?.phone ?? "" } : t)));
    setConfirmed(null);
  }

  // Payment editing. Any change means a sent M-Pesa request no longer matches, so it is re-sent.
  // A part Safaricom has confirmed is fixed: the money is already received for exactly that.
  const paidPart = (id: string) => tenders.some((t) => t.id === id && t.promptId);
  function updateTender(id: string, patch: Partial<Tender>) {
    if (paidPart(id)) return;
    setTenders((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch, phone: patch.method === "mpesa" && !t.phone ? customer?.phone ?? "" : patch.phone ?? t.phone } : t)));
    setMpesaSent(false); setError(null); setRequest(null);
  }
  function addTender(method: PosPaymentMethod) {
    setTenders((ts) => (ts.length >= MAX_TENDERS ? ts : [...ts, newTender(method, method === "mpesa" ? customer?.phone ?? "" : "")]));
    setMpesaSent(false); setError(null);
  }
  // The pay buttons along the foot of the screen: open the payment step with that way of paying.
  // One way of paying replaces whatever was being set up, unless a part is already paid.
  function payWith(method: PosPaymentMethod) {
    if (!tenders.some((t) => t.promptId) && (tenders.length > 1 || tenders[0].method !== method)) {
      setTenders([newTender(method, method === "mpesa" ? customer?.phone ?? "" : "")]);
      setMpesaSent(false); setError(null); setRequest(null);
    }
    setStep("pay");
  }
  function payInParts() {
    if (tenders.length < 2) addTender("cash");
    setStep("pay");
  }
  function removeTender(id: string) {
    if (paidPart(id)) return;
    setTenders((ts) => (ts.length > 1 ? ts.filter((t) => t.id !== id) : ts));
    setMpesaSent(false);
  }

  function resetSale() {
    setLines([]); setDiscountPct(""); setMpesaSent(false); setError(null); setCustomer(null); setResumed(null); setStep("cart"); setShowDiscount(false); setSuspendNote("");
    setTenders([newTender(online ? "mpesa" : "cash")]); setConfirmed(null); setRequest(null);
    saleRef.current = null;
  }
  function newSale() {
    setCartOpen(false);
    if (receipt) setLastReceipt(receipt);
    setReceipt(null);
    resetSale();
    // Offline there is nothing to re-read, and asking would reload the whole page.
    if (online) router.refresh();
    setTimeout(() => searchRef.current?.focus(), 50);
  }

  function receiptFromCart(number: string, offline: boolean, payments: PosRecordedPayment[], server?: PosSaleResult): Receipt {
    // The server's lines when the sale is recorded; the till's own (same VAT rule) when offline.
    const ls: PosReceiptLine[] = server?.lines ?? priced.map((l, i) => ({ name: l.item.name + (l.item.variantName ? ` – ${l.item.variantName}` : ""), sku: l.item.sku,
      quantity: l.qty, unitPrice: l.price.unit, lineTotal: l.price.unit * l.qty, amount: l.price.unit * l.qty - vat.lines[i].discount, rule: l.price.rule }));
    const grand = server?.total ?? total;
    return {
      number, offline, issuedAt: new Date().toISOString(), cashier, channel: "till", customerRef: customer,
      customer: customer ? customer.business ?? customer.name : "Walk-in customer",
      lines: ls.map((l) => ({ quantity: l.quantity, name: l.name, sku: l.sku || null, amount: l.amount })),
      subtotal: ls.reduce((s, l) => s + l.lineTotal, 0), discount: vat.discount, delivery: 0, tax: server?.tax ?? vat.tax,
      vatLabel: vatHeading(priced.map((l) => l.item.taxRate)), vatIncluded: true, total: grand, payments,
      cashReceived: pay.cash > 0 ? pay.cash : undefined, change: server?.change ?? pay.change, invoiceNumber: server?.invoiceNumber ?? null,
      token: server?.receiptToken ?? null,
    };
  }

  // One reference for this sale, however often it is sent (a second tap, a retry after the
  // connection dropped, the offline queue): the database records it once and answers the rest
  // with the sale it already made. A new sale gets a new one (resetSale).
  const saleRef = useRef<string | null>(null);
  const currentSaleRef = () => (saleRef.current ??= newClientRef());

  function queueOffline() {
    const sale: QueuedSale = {
      clientRef: currentSaleRef(), offlineAt: new Date().toISOString(), customerId: customer?.id ?? null,
      customerName: customer ? customer.business ?? customer.name : null,
      items: priced.map((l) => ({ variant_id: l.variantId, quantity: l.qty, name: l.item.name })),
      discount, amountTendered: pay.cash, chargedTotal: total, status: "pending", by: userId,
      payments: tenders.map((t, i) => ({ method: t.method, amount: pay.amounts[i], phone: t.method === "mpesa" && t.phone.trim() ? t.phone.trim() : undefined,
        reference: t.method === "mpesa" ? t.reference.trim().toUpperCase() : undefined })).filter((p) => p.amount > 0),
    };
    const next = [...queue, sale];
    setQueue(next); saveQueue(next);
    saleRef.current = null;
    // The receipt shows what was taken: cash less the change, and each M-Pesa part with its code.
    let change = pay.change;
    setReceipt(receiptFromCart(`OFFLINE-${sale.clientRef.slice(0, 6).toUpperCase()}`, true, sale.payments!.map((p) => {
      const back = p.method === "cash" ? Math.min(change, p.amount) : 0;
      change -= back;
      return { method: p.method, amount: p.amount - back, reference: p.reference ?? "Pending sync" };
    }).filter((p) => p.amount > 0)));
  }

  async function charge() {
    setError(null);
    if (!online) {
      if (!offlineOk || pay.balance > 0) { setError("No internet: take cash, or M-Pesa with its code."); return; }
      queueOffline();
      return;
    }
    if (mpesaLive && needsPrompt) { await sendRequest(); return; }
    if (needsPrompt && !mpesaSent) { setMpesaSent(true); return; }
    await recordSale(tenders);
  }

  // Real M-Pesa: send the request for the first part still to be paid and wait for Safaricom.
  async function sendRequest() {
    const t = promptTenders[0];
    const amount = Math.ceil(pay.amounts[tenders.indexOf(t)]); // M-Pesa takes whole shillings
    setPending(true);
    const res = await safeAction(() => sendPosMpesa(currentSaleRef(), t.phone, amount));
    setPending(false);
    if (!res.ok) { setError(res.error); return; }
    if (res.data.status === "waiting") { setRequest({ id: res.data.id, tenderId: t.id, phone: t.phone, amount }); return; }
    await requestAnswered(t.id, res.data);
  }

  // Safaricom answered. Confirmed: keep the request with its part and, when nothing else is owed,
  // record the sale at once. Anything else: say why, in the cashier's words.
  async function requestAnswered(tenderId: string, state: PosMpesaState) {
    setRequest(null);
    if (state.status !== "received") { setError(state.message ?? "M-Pesa did not complete. No money was taken."); return; }
    const next = tenders.map((t) => (t.id === tenderId ? { ...t, promptId: state.id, reference: state.reference ?? "" } : t));
    setTenders(next);
    const more = next.some((t, i) => t.method === "mpesa" && !t.promptId && !isMpesaCode(t.reference) && pay.amounts[i] > 0);
    if (!more && pay.balance === 0) await recordSale(next);
  }

  async function recordSale(paidWith: Tender[]) {
    setPending(true);
    const clientRef = currentSaleRef();
    try {
      const res = await completeSale({
        customerId: customer?.id ?? null,
        items: lines.map((l) => ({ variant_id: l.variantId, quantity: l.qty })),
        discount, clientRef, suspensionId: resumed?.id,
        payments: paidWith.map((t, i) => ({ method: t.method, amount: pay.amounts[i], phone: t.method === "mpesa" ? t.phone : undefined, reference: t.reference.trim() || undefined, prompt: t.promptId }))
          .filter((p) => p.amount > 0),
      });
      setMpesaSent(false);
      if (!res.ok) { setError(res.error); return; }
      setReceipt(receiptFromCart(res.data.orderNumber, false, res.data.payments, res.data));
      setResumed(null);
      saleRef.current = null;
    } catch (e) {
      if (!isNetworkError(e)) { setError("Something went wrong. Please try again."); return; }
      setServerOk(false);
      if (offlineOk && pay.balance === 0) queueOffline();
      else setError("No internet: take cash, or M-Pesa with its code.");
    } finally {
      setPending(false);
    }
  }

  // Sync the offline queue whenever we are back online.
  const syncNow = useCallback(async () => {
    const pendingSales = loadQueue();
    // Each person's sales are sent under their own sign-in, never under someone else's.
    const mine = (s: QueuedSale) => s.status === "pending" && (!s.by || s.by === userId);
    if (!pendingSales.some(mine) || syncing) return;
    setSyncing(true);
    let current = pendingSales;
    for (const sale of pendingSales.filter(mine)) {
      try {
        const res = await completeSale({
          customerId: sale.customerId, items: sale.items.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
          discount: sale.discount, payments: sale.payments ?? [{ method: "cash", amount: sale.amountTendered }], clientRef: sale.clientRef, offlineAt: sale.offlineAt,
        });
        current = res.ok
          ? current.filter((s) => s.clientRef !== sale.clientRef)
          : current.map((s) => (s.clientRef === sale.clientRef ? { ...s, status: "conflict", error: res.error } : s));
        if (res.ok && Math.abs(res.data.total - sale.chargedTotal) >= 1) {
          // Recorded, but prices changed while offline: keep a note for the manager.
          current = [...current, { ...sale, status: "conflict", error: `Recorded as ${res.data.orderNumber} for ${kes(res.data.total)}, but ${kes(sale.chargedTotal)} was charged. Check with a manager.`, clientRef: `${sale.clientRef}-note` }];
        }
      } catch (e) {
        if (isNetworkError(e)) { setServerOk(false); break; }
      }
      setQueue(current); saveQueue(current);
    }
    setSyncing(false);
    router.refresh();
  }, [syncing, router, userId]);
  useEffect(() => {
    if (!online || !queue.some((s) => s.status === "pending" && (!s.by || s.by === userId))) return;
    syncNow();
    const t = setInterval(syncNow, 20000);
    return () => clearInterval(t);
  }, [online, queue, syncNow, userId]);

  // Suspended sales: held in the database with their stock (24 h by default, see the migration).
  const refreshSuspensions = useCallback(async () => {
    try {
      const res = await listSuspensions();
      if (res.ok) { setSuspensions(res.data); setSuspensionsLoaded(true); }
    } catch (e) { if (isNetworkError(e)) setServerOk(false); }
  }, []);
  const [suspensionsLoaded, setSuspensionsLoaded] = useState(false);
  refreshSuspensionsRef.current = refreshSuspensions;
  useEffect(() => { refreshSuspensions(); }, [refreshSuspensions]);
  // Another till suspended, resumed or released one: re-read the list.
  useLiveTopic("admin", () => refreshSuspensions());
  // A countdown reached zero: the server releases it as the list is read.
  const nextExpiry = suspensions.reduce((m, s) => Math.min(m, new Date(s.expiresAt).getTime()), Infinity);
  useEffect(() => { if (nextExpiry <= now.getTime()) refreshSuspensions(); }, [now, nextExpiry, refreshSuspensions]);
  // The suspension in the cart ended elsewhere (released, expired): its stock is no longer held.
  useEffect(() => {
    if (suspensionsLoaded && resumed && !suspensions.some((s) => s.id === resumed.id)) {
      setResumed(null);
      setError(`${resumed.reference} has ended; its items are no longer held. Check stock before taking payment.`);
    }
  }, [suspensions, suspensionsLoaded, resumed]);
  /** Units of this product the resumed suspension already holds (they count as available for it). */
  const heldFor = (id: string) => resumed?.items.find((i) => i.variantId === id)?.quantity ?? 0;

  const [suspendNote, setSuspendNote] = useState("");
  async function suspend() {
    if (!lines.length) return;
    if (!online) { setError("Suspending needs a connection: the stock is held in the database."); return; }
    setPending(true); setError(null);
    try {
      // A resumed sale suspended again stays the same suspended sale: the database swaps its hold in one step.
      const res = await suspendSale({ customerId: customer?.id ?? null, items: lines.map((l) => ({ variant_id: l.variantId, quantity: l.qty })),
        discountPct: Number(discountPct) || 0, notes: suspendNote, suspensionId: resumed?.id });
      if (!res.ok) { setError(res.error); return; }
      setAdded(`Suspended as ${res.data.reference}`);
      setSuspendNote(""); setPanel(null); setResumed(null); resetSale(); refreshSuspensions(); router.refresh();
    } catch (e) {
      if (isNetworkError(e)) setServerOk(false);
      setError("Couldn't suspend the sale. Please try again.");
    } finally { setPending(false); }
  }
  function resume(s: PosSuspension) {
    setLines(s.items.filter((i) => itemsBy.has(i.variantId)).map((i) => ({ variantId: i.variantId, qty: i.quantity })));
    setDiscountPct(s.discountPct ? String(s.discountPct) : "");
    const c = customers.find((x) => x.id === s.customerId) ?? null;
    setCustomer(c); setTenders([newTender("mpesa", c?.phone ?? s.customerPhone ?? "")]);
    // Its name or note comes back with it, so suspending it again keeps it (Nicholas, 2027-01-02).
    setSuspendNote(s.notes ?? "");
    setResumed(s); setMpesaSent(false); setConfirmed(null); setError(null); setPanel(null); setStep("cart");
  }

  // The sale being built survives going to another page (Recent Sales, a sale, Suspended Sales)
  // and back: kept for this browser tab only, and only for the person who built it (someone else
  // signing in on the same computer starts with an empty sale). Stock and prices are re-read from the database.
  // Saving starts only after the saved cart has been applied (else the empty first render overwrites it).
  const [restored, setRestored] = useState(false);
  const [pendingResume, setPendingResume] = useState<string | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(CART_KEY) ?? "null") as { by?: string; lines: Line[]; customerId: string | null; discountPct: string; resumedId: string | null } | null;
      if (saved && saved.by === userId) {
        setLines(saved.lines.filter((l) => itemsBy.has(l.variantId)));
        setDiscountPct(saved.discountPct);
        const c = customers.find((x) => x.id === saved.customerId) ?? null;
        setCustomer(c);
        if (c?.phone) setTenders([newTender("mpesa", c.phone)]);
        if (saved.resumedId) setPendingResume(saved.resumedId);
      }
    } catch { /* storage unavailable: start empty */ }
    // Resume chosen on the Suspended Sales page (/admin/pos?resume=<id>).
    const fromLink = new URLSearchParams(window.location.search).get("resume");
    if (fromLink) { setPendingResume(fromLink); router.replace("/admin/pos", { scroll: false }); }
    setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { sessionStorage.setItem(CART_KEY, JSON.stringify({ by: userId, lines, customerId: customer?.id ?? null, discountPct, resumedId: resumed?.id ?? null })); } catch { /* ignore */ }
  }, [restored, userId, lines, customer, discountPct, resumed]);
  // Once the suspended sales are loaded, resume the one asked for (or keep the one already in the cart).
  useEffect(() => {
    if (!pendingResume || !suspensionsLoaded) return;
    const s = suspensions.find((x) => x.id === pendingResume);
    setPendingResume(null);
    if (!s) { setError("That suspended sale has ended."); return; }
    if (resumed?.id === s.id) return;
    if (lines.length && !resumed && !window.confirm(`Replace the current cart with ${s.reference}?`)) return;
    resume(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingResume, suspensionsLoaded, suspensions]);

  // Keyboard shortcuts (shown on the quick-action buttons).
  const actions = {
    F2: () => searchRef.current?.focus(),
    F3: () => setPanel("manual"),
    F4: () => { if (!can("pos.discount")) return; setShowDiscount(true); setTimeout(() => discountRef.current?.focus(), 0); },
    F5: () => (can("customers.lookup") || can("customers.manage")) && window.open("/admin/customers/new", "_blank"),
    F6: () => can("pos.suspend") && lines.length && setPanel("suspend"),
    F7: () => can("pos.suspend") && router.push("/admin/pos/suspended"),
  } as Record<string, () => void>;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (actions[e.key]) { e.preventDefault(); actions[e.key](); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // An emptied cart goes back to the cart step.
  useEffect(() => { if (!lines.length) setStep("cart"); }, [lines.length]);

  // Real M-Pesa on (store_settings.mpesa_live): an M-Pesa part without a code sends a real request
  // to the customer's phone (sendPosMpesa) and the sale is recorded only once Safaricom confirms it;
  // a code typed instead is for a customer who already paid the shop's number. In practice mode a
  // part without a code is a pretend payment (the database refuses that while real M-Pesa is on).
  const mpesaLive = store.mpesa_live;
  const promptTenders = tenders.filter((t, i) => t.method === "mpesa" && !t.promptId && !isMpesaCode(t.reference) && pay.amounts[i] > 0);
  const needsPrompt = promptTenders.length > 0;
  const promptAmount = tenders.reduce((a, t, i) => a + (promptTenders.includes(t) ? pay.amounts[i] : 0), 0);
  // No internet: cash, and M-Pesa the customer pays to the till from their own phone (that needs
  // no internet). Its code is typed here and checked with Safaricom's record when the sale
  // reaches the server; a code that fails comes back as "needs attention". Card and bank wait.
  const offlineOk = tenders.every((t, i) => t.method === "cash" || (t.method === "mpesa" && (isMpesaCode(t.reference) || pay.amounts[i] === 0)));
  const paymentProblem = !online && tenders.some((t) => t.method === "card" || t.method === "bank_transfer") ? "Card and bank need internet."
    : !online && !offlineOk ? "Enter the M-Pesa code from the customer's message."
    : pay.overCharged ? "M-Pesa, card and bank add up to more than the total."
    : tenders.some((t) => t.method === "mpesa" && !t.promptId && t.reference.trim() && !isMpesaCode(t.reference)) ? "Not an M-Pesa code. A code is 10 letters and numbers, e.g. SGH7K2LMQP."
    : promptTenders.some((t) => t.phone.replace(/\D/g, "").length < 9) ? "Enter the M-Pesa number, or the code if already paid."
    : null;
  const canCharge = priced.length > 0 && !pending && !request && allConfirmed && pay.balance === 0 && !paymentProblem;
  const conflicts = queue.filter((s) => s.status === "conflict").length;
  const waiting = queue.filter((s) => s.status === "pending" && (!s.by || s.by === userId)).length;
  const others = queue.filter((s) => s.status === "pending" && s.by && s.by !== userId).length;

  // Customer picker (the row at the top of the sale and the Add Customer button both open it).
  // One list for both places these buttons appear (beside the products on a computer, inside the
  // sale sheet on a phone or tablet), each only for someone who may use it.
  const saleActions = [
    { label: customer ? "Change Customer" : "Add Customer", short: customer ? "Change" : "Customer", Icon: UserPlus, off: false, title: "Choose the customer for this sale",
      run: () => { setCustomerOpen(true); setCustomerActive(0); } },
    ...(can("pos.discount") ? [{ label: "Apply Discount", short: "Discount", Icon: BadgePercent, off: false, title: "Apply discount (F4)", run: () => actions.F4() }] : []),
    ...(can("pos.suspend") ? [{ label: "Suspend Sale", short: "Suspend", Icon: PauseCircle, off: !lines.length || pending || !online,
      title: online ? "Hold this sale and its stock for 24 hours (F6)" : "Suspending needs a connection", run: () => setPanel("suspend") }] : []),
  ];

  const customerPicker = (
    <div className="relative">
      {/* A computer: one short line in the sale's heading. Phone and tablet: a full row with the price rule. */}
      <button onClick={() => { setCustomerOpen((o) => !o); setCustomerActive(0); }} aria-expanded={customerOpen}
        className={cx("flex items-center border border-line text-left hover:border-brand-200", wide ? "h-9 max-w-[12rem] gap-2 rounded-full pl-1.5 pr-2.5" : "w-full gap-2.5 rounded-xl px-2.5 py-2")}>
        <span className={cx("grid shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600", wide ? "size-6" : "size-9")}><UserRound className={wide ? "size-3.5" : "size-[18px]"} strokeWidth={1.75} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{customer ? customer.business ?? customer.name : "Walk-in Customer"}</span>
          <span className={cx("block truncate text-xs text-ink-muted", wide && "hidden")}>{customer ? `${customer.business ? `${customer.name} · Wholesale prices` : `${customer.phone} · retail, wholesale at ${threshold}+`}` : `Retail price · wholesale at ${threshold}+ units of a product`}</span>
        </span>
        {customer?.business && <Badge tone="teal">Wholesale</Badge>}
        <ChevronDown className="size-4 shrink-0 text-ink-muted" />
      </button>
      {customerOpen && (
        <div className={cx("absolute z-30 mt-1 overflow-hidden rounded-xl border border-line bg-white shadow-lg", wide ? "right-0 w-80" : "w-full")}>
          <div className="relative border-b border-line p-2"><Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <input autoFocus value={customerQuery} onChange={(e) => { setCustomerQuery(e.target.value); setCustomerActive(e.target.value.trim() ? 1 : 0); }}
              onKeyDown={(e) => {
                const last = matchingCustomers.length;
                if (e.key === "ArrowDown") { e.preventDefault(); setCustomerActive((i) => Math.min(i + 1, last)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setCustomerActive((i) => Math.max(i - 1, 0)); }
                else if (e.key === "Enter") { e.preventDefault(); pickCustomer(customerActive === 0 ? null : matchingCustomers[customerActive - 1] ?? null); }
                else if (e.key === "Escape") { e.preventDefault(); setCustomerOpen(false); }
              }}
              role="combobox" aria-expanded aria-controls="pos-customer-list" aria-activedescendant={`pos-customer-${customerActive}`}
              className={cx(inputClass, "h-10 pl-9")} placeholder="Search name, phone or business" aria-label="Find customer" autoComplete="off" /></div>
          <ul id="pos-customer-list" role="listbox" aria-label="Customers" className="max-h-72 overflow-y-auto">
            <li id="pos-customer-0" role="option" aria-selected={customerActive === 0} ref={(el) => { if (el && customerActive === 0) el.scrollIntoView({ block: "nearest" }); }}>
              <button tabIndex={-1} onClick={() => pickCustomer(null)} onMouseEnter={() => setCustomerActive(0)} className={cx("w-full px-3 py-2.5 text-left font-semibold", customerActive === 0 && "bg-surface")}>Walk-in Customer</button></li>
            {matchingCustomers.map((c, i) => (
              <li key={c.id} id={`pos-customer-${i + 1}`} role="option" aria-selected={customerActive === i + 1}
                ref={(el) => { if (el && customerActive === i + 1) el.scrollIntoView({ block: "nearest" }); }}>
                <button tabIndex={-1} onClick={() => pickCustomer(c)} onMouseEnter={() => setCustomerActive(i + 1)}
                  className={cx("flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left", customerActive === i + 1 && "bg-surface")}>
                <span><span className="font-semibold">{c.business ?? c.name}</span><span className="block text-sm text-ink-muted">{c.phone}</span></span>
                {c.business && <Badge tone="teal">Wholesale</Badge>}
              </button></li>
            ))}
          </ul>
          <a href="/admin/customers/new" target="_blank" className="flex items-center gap-2 border-t border-line px-3 py-2.5 text-sm font-semibold text-brand-700 hover:bg-surface"><UserPlus className="size-4" /> New customer (opens a new tab, F5)</a>
        </div>
      )}
    </div>
  );

  // One look for the buttons along the foot of the screen: tall, with their words in full.
  const foot = "flex h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[15px] font-bold transition disabled:opacity-40";
  const ringed = "ring-2 ring-brand-500 ring-offset-2";
  // One look for the links to the other POS pages: a round-ended button with a pink icon.
  const quick = "flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-4 text-sm font-bold text-ink shadow-[0_1px_2px_rgba(15,23,56,0.05)] transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-40 disabled:hover:border-line disabled:hover:bg-white disabled:hover:text-ink";

  return (
    // Desktop: a cashier workspace filling the screen below the admin header (no page scroll), laid
    // out as the shop's earlier POS was (the owner approved it on 2026-12-31): the customer and the
    // search at the top left with the sale under them, the products on the right, and one row of
    // labelled buttons with the total along the foot. Phones: products, with the sale in a
    // full-height sheet opened from the cart bar above the bottom menu.
    <div className="lg:flex lg:h-[calc(100dvh-6.5rem-1px)] lg:flex-col lg:gap-3">
      {/* The title with the connection beside it, and the date and time. */}
      <div className="mb-3 space-y-3 lg:mb-0 lg:flex lg:shrink-0 lg:items-center lg:justify-between lg:gap-4 lg:space-y-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 max-sm:hidden"><Store className="size-6" strokeWidth={1.6} /></span>
            <h1 className="whitespace-nowrap text-2xl font-bold leading-tight tracking-tight">Point of Sale</h1>
          </div>
          <button onClick={() => setPanel("sync")} className="flex h-9 items-center gap-2 rounded-full border border-line bg-white px-3 text-sm font-semibold" aria-label="Connection">
            {online ? <span className="size-2.5 rounded-full bg-mint-fg" /> : <WifiOff className="size-4 text-rose-fg" />}
            <span className="max-sm:sr-only">{online ? "Online" : "Offline"}</span>
            <span className={cx("rounded-full px-2 py-0.5 text-xs", syncing ? "bg-info-bg text-info-fg" : conflicts ? "bg-rose-bg text-rose-fg" : waiting ? "bg-amber-bg text-amber-fg" : online && (refreshing || partial) ? "bg-surface text-ink-muted" : online && live === "live" ? "bg-mint-bg text-mint-fg" : "bg-surface text-ink-muted")}>
              {syncing ? `Syncing ${waiting}…` : conflicts ? `${conflicts} need attention` : waiting ? `${waiting} waiting to sync` : online ? (partial ? "Loading all products…" : refreshing ? "Updating stock…" : live === "live" ? "Live with website" : "Connecting…") : "Cash or M-Pesa code"}
            </span>
          </button>
        </div>
        <PosClock />
      </div>
      {!online && (
        <p className="mb-3 flex shrink-0 items-center gap-2 rounded-xl bg-amber-bg px-4 py-2.5 text-sm text-amber-fg lg:mb-0" role="status">
          <CircleAlert className="size-4 shrink-0" /> {signedOut
            ? <span>The internet is back. <a href="/login?next=/admin/pos" className="font-bold underline">Sign in</a> to send the saved sales.</span>
            : "No internet. Sales are saved and sent when it returns."}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 pb-12 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:pb-0">
        {/* Products (on the right on a computer) */}
        <section className="flex min-w-0 flex-col gap-3 lg:order-last lg:h-full lg:overflow-y-auto lg:pr-1">
          <ProductFinder partial={partial} items={items} categories={categories} sheet={sheet} activity={activity} online={online} idle={!lines.length} searchRef={searchRef} searchHost={wide ? searchHost : null} qtyOf={qtyOf} onAdd={(i) => addItem(i)} />

          {/* The other POS pages and the last receipt: a slim row above the products on a computer,
              under them on a phone or tablet. A cashier's menu already has My Sales, so only the
              others get that link. */}
          <div className={cx("flex flex-wrap gap-2 lg:order-first lg:justify-end", posOnly && !can("pos.suspend") && "max-lg:hidden")} role="group" aria-label="POS pages">
            <button type="button" onClick={() => lastReceipt && setReceipt(lastReceipt)} disabled={!lastReceipt} title={lastReceipt ? "Open the receipt of the sale just made" : "Shows after the next sale on this POS"}
              className={cx(quick, "max-lg:hidden")}>
              <Printer className="size-[18px] shrink-0 text-brand-600" strokeWidth={1.75} />Last Receipt
            </button>
            {can("pos.suspend") && (
              <Link href="/admin/pos/suspended" className={cx(quick, "max-lg:flex-1", suspensions.length > 0 && "border-brand-200 bg-brand-50 text-brand-700")}>
                <PauseCircle className="size-[18px] shrink-0 text-brand-600" strokeWidth={1.75} />Suspended ({suspensions.length})
              </Link>
            )}
            {!posOnly && (
              <Link href="/admin/pos/sales" className={cx(quick, "max-lg:flex-1")}>
                <History className="size-[18px] shrink-0 text-brand-600" strokeWidth={1.75} />Recent Sales
              </Link>
            )}
          </div>

          {/* The buttons these keys press are above; this only reminds a keyboard user. */}
          <p className="hidden text-xs text-ink-muted lg:block">
            Shortcuts: {([["F2", "Search"], ["F3", "Add by code"], ["F4", "Discount"], ["F5", "New customer"], ["F6", "Suspend"], ["F7", "Suspended sales"]] as const)
              .filter(([key]) => (key !== "F4" || can("pos.discount")) && (key !== "F6" && key !== "F7" || can("pos.suspend"))).map(([key, label]) => (
              <span key={key} className="mr-3 whitespace-nowrap"><kbd className="rounded bg-white px-1 py-0.5 font-sans text-[11px] font-semibold text-ink ring-1 ring-line">{key}</kbd> {label}</span>
            ))}
          </p>
        </section>

        {/* Current sale (on the left on a computer, under the customer and the search) */}
        <div className="max-lg:contents lg:flex lg:min-h-0 lg:flex-col lg:gap-3">
        {wide && <div ref={setSearchHost} className="shrink-0" />}
        {cartOpen && <div className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setCartOpen(false)} aria-hidden />}
        <section aria-label="Current sale" className={cx("flex flex-col gap-3 border border-line bg-white p-3.5",
          "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:top-[max(1.5rem,env(safe-area-inset-top))] max-lg:z-50 max-lg:rounded-t-3xl max-lg:pb-[max(0.875rem,env(safe-area-inset-bottom))] max-lg:shadow-2xl",
          "lg:min-h-0 lg:flex-1 lg:rounded-2xl lg:shadow-[0_1px_3px_rgba(15,23,56,0.06)]", !cartOpen && "max-lg:hidden")}>
          <div className="flex shrink-0 items-center justify-between gap-2">
            <p className="flex shrink-0 items-center gap-2 whitespace-nowrap font-bold"><ShoppingCart className="size-5 text-brand-600" strokeWidth={1.75} /> Current Sale <span className="font-semibold text-ink-muted">({units} item{units === 1 ? "" : "s"})</span></p>
            <span className="flex min-w-0 items-center gap-1">
              {wide && customerPicker}
              <button type="button" onClick={resetSale} disabled={!lines.length || pending} aria-label="Clear sale" title="Clear sale"
                className="grid size-9 place-items-center lg:hidden rounded-full text-ink-muted hover:bg-rose-bg hover:text-rose-fg disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-muted"><Trash2 className="size-[18px]" strokeWidth={1.75} /></button>
              <button onClick={() => setCartOpen(false)} aria-label="Back to products" className="rounded-full p-2 hover:bg-surface lg:hidden"><X className="size-5" /></button>
            </span>
          </div>
          {/* Phone and tablet: the customer is chosen here; on a computer, in the heading above. */}
          {!wide && <div className="shrink-0">{customerPicker}</div>}
          {resumed && (
            <p className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
              <PauseCircle className="size-4 shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1">Resumed <strong>{resumed.reference}</strong>{resumed.notes && <> · <strong data-resumed-name>{resumed.notes}</strong></>}: its stock stays held until you take payment.</span>
            </p>
          )}

          <ul className={cx("-mx-1 min-h-[5rem] flex-1 divide-y divide-line overflow-y-auto px-1", step === "pay" && "lg:hidden")} aria-label="Cart">
            {priced.map((l) => {
              const label = ruleLabel(l.price.rule, l.price.minQty);
              return (
                <li key={l.variantId} className="flex gap-2.5 py-2.5 first:pt-0">
                  <span className="size-12 shrink-0"><ProductImage category={l.item.category} name={l.item.name} image={l.item.image} size="sm" className="rounded-lg" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-semibold leading-snug">{l.item.name}{l.item.variantName && <span className="block text-xs font-normal text-ink-muted">{l.item.variantName}</span>}</p>
                      <span className="shrink-0 text-sm font-bold tabular-nums">{kes(l.price.unit * l.qty)}</span>
                    </div>
                    {label && <p className="mt-1 inline-flex rounded-full bg-teal-bg px-2 py-0.5 text-[11px] font-semibold text-teal-fg">{label}</p>}
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="flex items-center rounded-full border border-line bg-white">
                        <button className="grid size-7 place-items-center rounded-full hover:bg-surface" onClick={() => setQty(l.variantId, l.qty - 1)} aria-label="Less"><Minus className="size-3.5" /></button>
                        <input value={l.qty} onChange={(e) => setQty(l.variantId, Number(e.target.value.replace(/\D/g, "")) || 0)} className="w-8 bg-transparent text-center text-sm font-semibold tabular-nums" inputMode="numeric" aria-label={`Quantity of ${l.item.name}`} />
                        <button className="grid size-7 place-items-center rounded-full text-brand-600 hover:bg-brand-50" onClick={() => setQty(l.variantId, l.qty + 1)} aria-label="More"><Plus className="size-3.5" /></button>
                      </span>
                      <span className="flex items-center gap-2 text-xs text-ink-muted tabular-nums">
                        {kes(l.price.unit)} each{l.price.unit < l.price.retail && <span className="line-through">{kes(l.price.retail)}</span>}
                        <button onClick={() => setQty(l.variantId, 0)} aria-label={`Remove ${l.item.name}`} className="grid size-7 place-items-center rounded-full text-ink-muted hover:bg-rose-bg hover:text-rose-fg"><Trash2 className="size-4" /></button>
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
            {!lines.length && (
              <li className="flex h-full flex-col items-center justify-center gap-2 py-8 text-center text-sm text-ink-muted">
                <ShoppingCart className="size-8 text-ink-muted/50" strokeWidth={1.5} />Tap a product or search to start a sale.
                {lastReceipt && (
                  <button type="button" onClick={() => setReceipt(lastReceipt)} className="mt-2 flex items-center gap-1.5 rounded-xl lg:hidden border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:border-brand-200 hover:text-brand-700">
                    <Printer className="size-4" strokeWidth={1.75} /> Last Receipt
                  </button>
                )}
              </li>
            )}
          </ul>

          {/* A computer: at the payment step the items give their room to the payment (Cart brings them
              back), it scrolls inside the sale on a short screen, and the pay button stays in view. */}
          <div className={cx("shrink-0 space-y-2.5 border-t border-line pt-3", step === "cart" ? "lg:border-t-0 lg:pt-0" : "lg:min-h-0 lg:flex-1 lg:shrink lg:overflow-y-auto lg:border-t-0 lg:pt-0")}>
            {step === "cart" && (showDiscount || pct > 0) && (
              <label className="flex items-center gap-2 rounded-xl bg-surface px-3 py-1.5">
                <BadgePercent className="size-4 text-ink-muted" /><span className="flex-1 text-sm">Discount (%)</span>
                <input ref={discountRef} value={discountPct} onChange={(e) => setDiscountPct(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} inputMode="decimal"
                  className="h-8 w-16 rounded-lg border border-line bg-white px-2 text-right text-sm" placeholder="0" aria-label="Discount percent" />
              </label>
            )}
            <dl className={cx("space-y-1 text-sm", (step === "pay" || discount === 0) && "lg:hidden")}>
              <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd className="tabular-nums">{kes(subtotal)}</dd></div>
              {discount > 0 && <div className="flex justify-between"><dt className="text-ink-muted">Discount ({pct}%)</dt><dd className="text-rose-fg tabular-nums">−{kes(discount)}</dd></div>}
              <div className={cx("flex items-end justify-between pt-0.5", step === "cart" && "lg:hidden")}><dt className="text-lg font-bold">Total{store.vat_registered && vat.tax > 0 && <span className="block text-xs font-normal text-ink-muted">Includes VAT {kes(vat.tax)}</span>}</dt>
                <dd className="text-2xl font-extrabold text-brand-600 tabular-nums">{kes(total)}</dd></div>
            </dl>
            {(nudges.wholesale || nudges.wholesaleUnlocked.length > 0) && (
              <div className="space-y-1 text-xs" aria-live="polite">
                {nudges.wholesaleUnlocked.length > 0 && (
                  <p className="flex items-center gap-1.5 rounded-lg bg-mint-bg px-2.5 py-1.5 font-semibold text-mint-fg"><CheckCircle2 className="size-4" /> Wholesale pricing applied: {nudges.wholesaleUnlocked.join(", ")}</p>
                )}
                {nudges.wholesale && (
                  <p className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1.5 text-brand-700"><BadgePercent className="size-4 shrink-0" />
                    <span>Add {nudges.wholesale.more} more {nudges.wholesale.name} for wholesale ({kes(nudges.wholesale.unitPrice)} each{nudges.wholesale.saving > 0 ? `, saves ${kes(nudges.wholesale.saving)}` : ""}).</span></p>
                )}
              </div>
            )}

            {step === "cart" ? (
              <>
                {/* Phone and tablet: the customer is chosen in the row at the top of this sheet. */}
                {saleActions.length > 1 && <div className="grid auto-cols-fr grid-flow-col gap-2 lg:hidden">
                  {saleActions.slice(1).map(({ label, short, Icon, run, off, title }) => (
                    <button key={label} type="button" onClick={run} disabled={off} title={title}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-2 text-sm font-semibold text-ink transition hover:border-brand-200 hover:text-brand-700 disabled:opacity-40">
                      <Icon className="size-4 shrink-0" strokeWidth={1.75} /><span className="truncate">{short}</span>
                    </button>
                  ))}
                </div>}
                {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
                <Button className="h-12 w-full text-base lg:hidden" disabled={!priced.length} onClick={() => setStep("pay")}>Proceed to Payment <ChevronRight className="size-5" /></Button>
              </>
            ) : (
              <>
                <PaymentPanel chosenBelow={wide} tenders={tenders} pay={pay} online={online} total={total} hasItems={priced.length > 0} mpesaLive={mpesaLive} payTo={payTo}
                  onUpdate={updateTender} onAdd={addTender} onRemove={removeTender} onBack={() => { setStep("cart"); setMpesaSent(false); setRequest(null); }} />
                {request && (
                  <MpesaRequest key={request.id} id={request.id} phone={request.phone} amount={request.amount}
                    onAnswer={(state) => requestAnswered(request.tenderId, state)}
                    onStop={() => { setRequest(null); setError("Stopped waiting. If the customer still pays, press the button again: the payment is picked up, not asked for twice."); }} />
                )}
                {tenders.filter((t) => t.promptId).map((t) => (
                  <p key={t.id} className="rounded-xl bg-mint-bg p-3 text-sm text-mint-fg">M-Pesa payment received{t.reference ? <> (<strong className="font-mono">{t.reference}</strong>)</> : null}, confirmed by Safaricom.</p>
                ))}
                {mpesaSent && needsPrompt && (
                  <p className="rounded-xl bg-amber-bg p-3 text-sm text-amber-fg">Practice mode: nothing was sent to <strong>{promptTenders.map((t) => maskPhone(t.phone)).join(", ")}</strong> and no money is taken. Pressing the button records <strong>{kes(promptAmount)}</strong> as a practice M-Pesa payment.</p>
                )}
                {priced.length > 0 && paymentProblem && <p className="text-xs text-amber-fg">{paymentProblem}</p>}
                {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
                <Button className="h-12 w-full text-base lg:sticky lg:bottom-0" disabled={!canCharge} onClick={charge}>
                  {request ? "Waiting for the customer…" : pending ? "Working…" : pay.balance > 0 && priced.length ? `${kes(pay.balance)} still to pay`
                    : !online ? `Complete Sale – ${kes(total)} (offline)`
                    : needsPrompt && mpesaSent ? "Record Practice M-Pesa and Complete" : mpesaLive && needsPrompt ? `Send M-Pesa Request – ${kes(Math.ceil(pay.amounts[tenders.indexOf(promptTenders[0])]))}` : needsPrompt ? `M-Pesa (practice) – ${kes(promptAmount)}` : `Pay Now – ${kes(total)}`}
                </Button>
              </>
            )}
            {/* The total shows at once from the price list; the server confirms it before payment can be taken. */}
            {step === "pay" && !allConfirmed && priced.length > 0 && <p className="text-center text-xs text-ink-muted">Confirming prices and stock…</p>}
          </div>
        </section>
        </div>
      </div>

      {/* A computer: what can be done with the sale, in words, always at the foot of the screen;
          Suspend is here at the payment step too. On a phone or tablet these are inside the sale sheet. */}
      <div className="hidden shrink-0 flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5 shadow-[0_-6px_16px_rgba(15,23,56,0.08)] lg:flex" role="group" aria-label="Quick actions">
        {saleActions.slice(1).map(({ label, short, Icon, run, off, title }) => (
          <button key={label} type="button" onClick={run} disabled={off} title={title} aria-label={label} className={cx(foot, "border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700")}>
            <Icon className="size-[18px] shrink-0 text-brand-600" strokeWidth={1.75} />{short}
          </button>
        ))}
        <button type="button" disabled={!lines.length || pending} onClick={() => { if (cancelAsk) { setCancelAsk(false); resetSale(); } else setCancelAsk(true); }}
          className={cx(foot, cancelAsk ? "border-rose-fg bg-rose-fg text-white" : "border-line bg-white text-rose-fg hover:bg-rose-bg")}>
          <X className="size-[18px] shrink-0" strokeWidth={2} />{cancelAsk ? "Press again to cancel" : "Cancel"}
        </button>
        <span className="mx-1 h-8 w-px bg-line" aria-hidden />
        {/* How it is paid is chosen here and nowhere else on a computer: the sale above shows only
            what that way of paying needs. The one in use is ringed. */}
        <button type="button" disabled={!priced.length || pending} onClick={payInParts} title="Pay in more than one way" aria-pressed={step === "pay" && tenders.length > 1}
          className={cx(foot, "border-ink bg-ink text-white hover:opacity-90", step === "pay" && tenders.length > 1 && ringed)}>Multiple Pay</button>
        {METHODS.map(([m]) => {
          const on = step === "pay" && tenders.length === 1 && tenders[0].method === m;
          return (
            <button key={m} type="button" disabled={!priced.length || pending || (!online && m !== "cash" && m !== "mpesa")} onClick={() => payWith(m)} title={!online && m !== "cash" && m !== "mpesa" ? "Needs internet" : undefined} aria-pressed={on}
              className={cx(foot, m === "mpesa" ? "border-mint-fg bg-mint-fg text-white hover:opacity-90" : m === "cash" ? "border-brand-600 bg-brand-600 text-white hover:bg-brand-700" : "border-ink bg-white text-ink hover:bg-surface", on && ringed)}>
              {SHORT_LABEL[m]}
            </button>
          );
        })}
        <p className="ml-auto whitespace-nowrap pl-2 text-right leading-tight">
          <span className="block text-xs text-ink-muted">Total payable · {units} item{units === 1 ? "" : "s"}</span>
          <strong className="font-display text-[26px] font-bold leading-none text-brand-700 tabular-nums">{kes(total)}</strong>
        </p>
      </div>

      {panel && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-ink/40 p-4 pt-20" role="dialog" aria-modal="true" onClick={() => setPanel(null)}>
          <div className="w-full max-w-lg rounded-3xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">{{ suspend: "Suspend Sale", manual: "Manual Product", sync: "Connection" }[panel]}</h2>
              <button onClick={() => setPanel(null)} aria-label="Close" className="p-1"><X className="size-5" /></button>
            </div>
            {panel === "suspend" && (
              <div className="space-y-3 text-[15px]">
                <p className="text-ink-muted">
                  The cart{customer ? ` for ${customer.business ?? customer.name}` : ""} is saved and its {units} item{units === 1 ? "" : "s"} are held for <strong className="text-ink">24 hours</strong>.
                  They stay off sale on the website and every till until the sale is paid, released or the time runs out.
                </p>
                <label className="block"><span className="mb-1 block text-sm font-semibold">Name or note (optional)</span>
                  <input value={suspendNote} onChange={(e) => setSuspendNote(e.target.value)} className={inputClass} placeholder="e.g. Maureen, coming back after lunch" maxLength={200} /></label>
                <Button size="lg" className="w-full" onClick={suspend} disabled={pending || !lines.length}>{pending ? "Suspending…" : "Suspend Sale"}</Button>
              </div>
            )}
            {panel === "manual" && <ManualProduct items={items} onAdd={(i, q) => { addItem(i, q); setPanel(null); }} />}
            {panel === "sync" && (
              <div className="space-y-3 text-[15px]">
                <p>{online ? (live === "live" ? "Connected. Stock and prices update live from the shared database." : "Connected. Live updates are reconnecting…") : "No internet. Sales are kept on this computer and sent by themselves when the internet returns."}</p>
                {others > 0 && <p className="rounded-xl bg-amber-bg px-3 py-2 text-sm text-amber-fg">{others} sale{others === 1 ? "" : "s"} taken by another person on this computer {others === 1 ? "is" : "are"} waiting for that person to sign in.</p>}
                {queue.length > 0 ? (
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    {queue.map((s) => (
                      <li key={s.clientRef} className="p-3">
                        <div className="flex justify-between gap-2"><span className="font-semibold">{s.customerName ?? "Walk-in"} · {kes(s.chargedTotal)}</span>
                          <Badge tone={s.status === "conflict" ? "rose" : "amber"}>{s.status === "conflict" ? "Needs attention" : "Waiting"}</Badge></div>
                        <p className="text-sm text-ink-muted">{s.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")} · {formatDateTime(s.offlineAt)}</p>
                        {s.error && <p className="mt-1 text-sm text-rose-fg">{s.error}</p>}
                        {s.status === "conflict" && (
                          <div className="mt-2 flex gap-2">
                            {!s.clientRef.endsWith("-note") && <Button size="sm" variant="secondary" onClick={() => { const next = queue.map((x) => (x.clientRef === s.clientRef ? { ...x, status: "pending" as const, error: undefined } : x)); setQueue(next); saveQueue(next); }}>Retry</Button>}
                            <Button size="sm" variant="ghost" onClick={() => { const next = queue.filter((x) => x.clientRef !== s.clientRef); setQueue(next); saveQueue(next); }}>Mark resolved</Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-ink-muted">Nothing waiting to sync.</p>}
                {online && waiting > 0 && <Button size="sm" onClick={syncNow} disabled={syncing}><RefreshCw className="size-4" /> Sync now</Button>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phones: the cart bar sits just above the admin bottom menu. */}
      {!cartOpen && (
        <div className="fixed inset-x-0 bottom-[calc(3.875rem+env(safe-area-inset-bottom))] z-30 px-3 pb-2 lg:hidden">
          {(added || error) && <p className={cx("mb-2 rounded-xl px-3 py-1.5 text-sm font-medium shadow-sm", error ? "bg-rose-bg text-rose-fg" : "bg-mint-bg text-mint-fg")} role="status">{error ?? added}</p>}
          <button onClick={() => setCartOpen(true)} className="flex w-full items-center gap-3 rounded-2xl bg-brand-600 px-4 py-2.5 text-left text-white shadow-[0_8px_24px_-8px_rgba(190,24,93,0.55)]">
            <ShoppingCart className="size-6 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 flex-1"><span className="block font-bold">{units ? `${units} item${units === 1 ? "" : "s"} · ${kes(total)}` : "Cart is empty"}</span>
              <span className="block text-[13px] leading-snug text-white/85">{units ? (discount > 0 ? `Subtotal ${kes(subtotal)} · discount ${kes(discount)}` : "Review and take payment") : "Add products to start a sale"}</span></span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-2 text-sm font-bold text-brand-700">{units ? "Checkout" : <span>Open<span className="max-[359px]:hidden"> Cart</span></span>}<ChevronRight className="size-4" /></span>
          </button>
        </div>
      )}

      {receipt && <ReceiptDialog receipt={receipt} store={store} onNewSale={newSale} onClose={() => { setLastReceipt(receipt); setReceipt(null); }} />}
    </div>
  );
}

/** The notes a customer hands over (Nicholas, 2026-12-27). Tapping one adds it to the cash received. */
const CASH_NOTES = [50, 100, 200, 500, 1000];

function PaymentPanel({ chosenBelow, tenders, pay, online, total, hasItems, mpesaLive, payTo, onUpdate, onAdd, onRemove, onBack }: {
  /** A computer: the way of paying is chosen in the row along the foot of the screen, so it is not offered again here. */
  chosenBelow: boolean;
  tenders: Tender[]; pay: ReturnType<typeof settle>; online: boolean; total: number; hasItems: boolean;
  /** Real M-Pesa is on: only the code from the customer's message is asked for. */
  mpesaLive: boolean;
  /** Shown large with real M-Pesa on, for the cashier to read out to a customer paying from their own phone. */
  payTo: PayTo | null;
  onUpdate: (id: string, patch: Partial<Tender>) => void; onAdd: (m: PosPaymentMethod) => void; onRemove: (id: string) => void;
  /** Back to the cart (discount, customer, suspend). */
  onBack: () => void;
}) {
  const split = tenders.length > 1;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="-ml-1 flex items-center gap-0.5 rounded-lg px-1 py-0.5 text-sm font-semibold text-ink-muted hover:text-ink"><ChevronLeft className="size-4" /> Cart</button>
        <p className="mr-auto font-semibold">{chosenBelow && !split ? `Paying by ${SHORT_LABEL[tenders[0].method]}` : "Payment"}</p>
        {!chosenBelow && !split && hasItems && <button onClick={() => onAdd(tenders[0].method === "cash" ? "mpesa" : "cash")} className="text-sm font-semibold text-brand-700">Split payment</button>}
      </div>
      <ul className="space-y-3">
        {tenders.map((t, i) => (
          <li key={t.id} className={cx("space-y-2", split && "rounded-xl border border-line p-3")}>
            {split && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">Payment {i + 1}{t.amount === "" && t.method !== "cash" ? " · balance" : ""}</span>
                <span className="flex items-center gap-2"><strong>{kes(pay.amounts[i])}</strong>
                  <button onClick={() => onRemove(t.id)} aria-label={`Remove payment ${i + 1}`} className="text-rose-fg"><X className="size-4" /></button></span>
              </div>
            )}
            {(split || !chosenBelow) && <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={`Payment ${i + 1} method`}>
              {METHODS.map(([m, Icon]) => {
                const disabled = !online && m !== "cash" && m !== "mpesa";
                return (
                  <button key={m} role="radio" aria-checked={t.method === m} disabled={disabled} onClick={() => onUpdate(t.id, { method: m, reference: "" })}
                    title={disabled ? "Needs a connection" : undefined}
                    className={cx("flex flex-col items-center gap-1 rounded-xl border text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 lg:flex-row lg:justify-center lg:gap-1.5 lg:py-2.5", split ? "py-2" : "py-3",
                      t.method === m ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line hover:border-brand-200")}>
                    <Icon className={cx("lg:max-2xl:hidden", split ? "size-5" : "size-6 lg:size-5")} strokeWidth={1.7} /> {SHORT_LABEL[m]}
                  </button>
                );
              })}
            </div>}
            {(t.method === "cash" || split) && (
              <input value={t.amount} onChange={(e) => onUpdate(t.id, { amount: e.target.value.replace(/[^\d]/g, "") })} className={inputClass} inputMode="numeric"
                placeholder={t.method === "cash" ? "Cash received (KES)" : `Amount (KES), blank = balance ${kes(pay.amounts[i])}`}
                aria-label={t.method === "cash" ? `Cash received, payment ${i + 1}` : `Amount, payment ${i + 1}`} />
            )}
            {t.method === "cash" && !split && hasItems && (
              <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Cash received, quick amounts">
                <button type="button" onClick={() => onUpdate(t.id, { amount: String(total) })}
                  className={cx("h-10 rounded-xl border text-sm font-semibold transition", Number(t.amount) === total ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white hover:border-brand-200")}>Exact</button>
                {CASH_NOTES.map((n) => (
                  <button key={n} type="button" onClick={() => onUpdate(t.id, { amount: String((Number(t.amount) || 0) + n) })} aria-label={`Add ${n} shillings`}
                    className="h-10 rounded-xl border border-line bg-white text-sm font-semibold transition hover:border-brand-200 active:bg-brand-50">{n.toLocaleString("en-KE")}</button>
                ))}
              </div>
            )}
            {t.method === "mpesa" && !t.promptId && mpesaLive && payTo && (
              <div className="rounded-2xl bg-mint-bg px-4 py-3 text-center text-mint-fg" role="group" aria-label={payTo.kind === "till" ? "Till number for the customer" : "Paybill number for the customer"}>
                <p className="text-sm font-bold uppercase tracking-wide">Lipa na M-Pesa · {payTo.kind === "till" ? "Buy Goods" : "Pay Bill"}</p>
                <p className="text-sm">{payTo.kind === "till" ? "Till Number" : "Business Number"}</p>
                <p className="font-mono text-4xl font-bold tracking-[0.12em] text-ink">{payTo.number}</p>
              </div>
            )}
            {t.method === "mpesa" && !t.promptId && !online && (
              <div className="space-y-1.5">
                <input value={t.reference} onChange={(e) => onUpdate(t.id, { reference: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) })}
                  className={cx(inputClass, "font-mono")} placeholder="M-Pesa code from the customer's message" aria-label="M-Pesa code from the customer's message" />
                <p className="text-sm text-ink-muted">Customer pays the till first. Checked with Safaricom when internet returns.</p>
              </div>
            )}
            {t.method === "mpesa" && !t.promptId && online && (
              <div className="grid grid-cols-2 gap-2">
                <input value={t.phone} onChange={(e) => onUpdate(t.id, { phone: e.target.value })} className={inputClass} placeholder={mpesaLive ? "Customer's M-Pesa number" : "Customer M-Pesa number"}
                  inputMode="tel" aria-label="M-Pesa phone" disabled={isMpesaCode(t.reference)} />
                <input value={t.reference} onChange={(e) => onUpdate(t.id, { reference: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) })}
                  className={cx(inputClass, "font-mono")} placeholder="or M-Pesa code" aria-label="M-Pesa code, if the customer already paid" />
              </div>
            )}
            {(t.method === "card" || t.method === "bank_transfer") && (
              <input value={t.reference} onChange={(e) => onUpdate(t.id, { reference: e.target.value.slice(0, 40) })} className={inputClass}
                placeholder={t.method === "card" ? "Card approval code (optional)" : "Bank reference (optional)"} aria-label={`${SHORT_LABEL[t.method]} reference`} />
            )}
          </li>
        ))}
      </ul>
      {hasItems && (split || pay.cash > 0) && (
        <div className="mt-3 space-y-2 rounded-xl bg-surface px-3 py-2.5 text-[15px]">
          <div className="flex justify-between"><span>Paid</span><span>{kes(pay.paid)} of {kes(total)}</span></div>
          {pay.balance > 0 ? <div className="flex justify-between font-bold text-rose-fg"><span>Balance</span><span>{kes(pay.balance)}</span></div>
            : <div className="flex justify-between font-bold"><span>Change</span><span>{kes(pay.change)}</span></div>}
          {pay.balance > 0 && tenders.length < MAX_TENDERS && (
            <div>
              <p className="mb-1.5 text-sm text-ink-muted">Pay the {kes(pay.balance)} balance by:</p>
              <div className="grid grid-cols-4 gap-2">
                {METHODS.filter(([m]) => online || m === "cash" || m === "mpesa").map(([m, Icon]) => (
                  <button key={m} onClick={() => onAdd(m)} className="flex flex-col items-center gap-1 rounded-xl border border-line bg-white py-2 text-xs font-semibold hover:border-brand-200">
                    <Icon className="size-5" strokeWidth={1.7} /> {SHORT_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ManualProduct({ items, onAdd }: { items: PosItem[]; onAdd: (item: PosItem, qty: number) => void }) {
  const [sku, setSku] = useState("");
  const [qty, setQty] = useState("1");
  const hit = items.find((i) => i.sku.toLowerCase() === sku.trim().toLowerCase());
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (hit) onAdd(hit, Math.max(1, Number(qty) || 1)); }}>
      <input autoFocus value={sku} onChange={(e) => setSku(e.target.value)} className={inputClass} placeholder="Product code (SKU), e.g. DARLINGSUP-1" aria-label="SKU" />
      <input value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} className={inputClass} inputMode="numeric" aria-label="Quantity" />
      <p className="text-sm text-ink-muted">{sku.trim() ? (hit ? `${hit.name}${hit.variantName ? ` – ${hit.variantName}` : ""} · ${hit.available} in stock` : "No product with this code.") : "Type a product code and quantity."}</p>
      <Button type="submit" disabled={!hit}>Add to sale</Button>
    </form>
  );
}

function ReceiptDialog({ receipt, store, onNewSale, onClose }: { receipt: Receipt; store: StoreSettings; onNewSale: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4" role="dialog" aria-modal="true" aria-label="Receipt">
      <div className="my-auto w-full max-w-sm space-y-4">
        <p className="no-print flex items-center justify-center gap-2 font-semibold text-white">
          {receipt.offline ? <WifiOff className="size-5" /> : <CheckCircle2 className="size-5" />} {receipt.offline ? "Saved on this device" : "Sale complete"}
        </p>
        <ReceiptDocument receipt={receipt} store={store} />
        {/* Stays at the bottom of the screen while the receipt scrolls, so Print is never out of sight. */}
        <div className="no-print sticky bottom-0 space-y-2 rounded-3xl bg-white p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.18)]">
          <ReceiptActions receipt={receipt} store={store} phone={receipt.customerRef?.phone ?? ""} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" className="border border-line" onClick={onClose}>Close</Button>
            <Button onClick={onNewSale}>New Sale</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
