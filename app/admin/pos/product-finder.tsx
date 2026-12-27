"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, Flame, History, Plus, Search, SlidersHorizontal, TriangleAlert, X, Zap } from "lucide-react";
import { useDismiss } from "@/components/use-dismiss";
import { Combobox, FilterChips, type ComboOption } from "@/components/combobox";
import { ProductResultRow, variantText } from "@/components/product-result-row";
import { ProductImage } from "@/components/shop/product-image";
import { cx } from "@/components/ui";
import { kes } from "@/lib/format";
import { breakFor, nextBreak, type PriceBreak } from "@/lib/pricing";
import type { PosCategory, PosItem } from "./terminal";

// The till's product area, following the UX doctrine (§22–§38): search first, and every
// result and card is one exact sellable variant (SKU) with its price and stock. Nothing is listed
// until the cashier searches, filters or opens a section (Quick Picks, Recent, Fast-Moving, Low
// Stock, from real sales and stock). Filter values come from the catalogue the page loaded from the
// database and narrow each other. Search, filters and section are kept for this tab, so they're
// still there after visiting Recent Sales or a sale.

type Sheet = Record<string, PriceBreak[]>;
type Section = "quick" | "recent" | "fast" | "low";
const SECTIONS: { id: Section; label: string; short: string; Icon: typeof Zap; empty: string }[] = [
  { id: "quick", label: "Quick Picks", short: "Quick Picks", Icon: Zap, empty: "Best sellers of the last 90 days appear here." },
  { id: "recent", label: "Recent Products", short: "Recent", Icon: History, empty: "Products you sell appear here." },
  { id: "fast", label: "Fast-Moving", short: "Fast-Moving", Icon: Flame, empty: "No sales in the last 7 days yet." },
  { id: "low", label: "Low Stock", short: "Low Stock", Icon: TriangleAlert, empty: "Nothing is running low." },
];
const STOCK: ComboOption[] = [{ value: "in", label: "In stock" }, { value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" }];
type Filters = { category: string; color: string; length: string; brand: string; stock: string };
const NO_FILTERS: Filters = { category: "", color: "", length: "", brand: "", stock: "" };
const STATE_KEY = "sparkle-pos-finder-v1";
const MAX_RESULTS = 10;
/** Cards per page: whole rows at 2, 3, 4 and 6 across. */
const PAGE_SIZE = 12;

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const stockOf = (i: PosItem) => (i.available <= 0 ? "out" : i.low ? "low" : "in");
const searchText = (v: PosItem) => `${v.name} ${v.brand ?? ""} ${v.category} ${v.group} ${v.variantName ?? ""} ${v.color ?? ""} ${v.shade ?? ""} ${v.length ?? ""} ${v.size ?? ""} ${v.sku} ${v.barcode ?? ""}`.toLowerCase();

export function ProductFinder({ items, categories, sheet, activity, online, searchRef, qtyOf, onAdd }: {
  items: PosItem[]; categories: PosCategory[]; sheet: Sheet | undefined;
  activity: { quick: string[]; fast: string[]; recent: string[] };
  online: boolean; searchRef: RefObject<HTMLInputElement | null>;
  qtyOf: (variantId: string) => number;
  onAdd: (item: PosItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [section, setSection] = useState<Section>("quick");
  const [restored, setRestored] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Keep search, filters and section for this tab (doctrine §27).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? "null") as { query: string; filters: Filters; section: Section } | null;
      if (saved) { setQuery(saved.query); setFilters({ ...NO_FILTERS, ...saved.filters }); setSection(saved.section); }
    } catch { /* storage unavailable */ }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify({ query, filters, section })); } catch { /* ignore */ }
  }, [restored, query, filters, section]);

  const itemsBy = useMemo(() => new Map(items.map((i) => [i.variantId, i])), [items]);
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;

  // Filters work together; each list only offers values that exist with the other filters applied (§24, §25).
  const match = (i: PosItem, skip?: keyof Filters) =>
    (skip === "category" || !filters.category || i.group === filters.category || i.category === filters.category)
    && (skip === "color" || !filters.color || i.color === filters.color || i.shade === filters.color)
    && (skip === "length" || !filters.length || i.length === filters.length || i.size === filters.length)
    && (skip === "brand" || !filters.brand || i.brand === filters.brand)
    && (skip === "stock" || !filters.stock || stockOf(i) === filters.stock);
  const options = {
    category: categories.filter((c) => items.some((i) => match(i, "category") && (i.group === c.slug || i.category === c.slug))).map((c) => ({ value: c.slug, label: c.name })),
    color: uniq(items.filter((i) => match(i, "color")).flatMap((i) => [i.color, i.shade])).map((v) => ({ value: v, label: v })),
    length: uniq(items.filter((i) => match(i, "length")).flatMap((i) => [i.length, i.size])).map((v) => ({ value: v, label: v })),
    brand: uniq(items.filter((i) => match(i, "brand")).map((i) => i.brand)).map((v) => ({ value: v, label: v })),
  };
  const filtering = Object.values(filters).some(Boolean);
  const set = (key: keyof Filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const chips = ([
    ["category", filters.category && categoryName(filters.category)], ["color", filters.color], ["length", filters.length],
    ["brand", filters.brand], ["stock", STOCK.find((s) => s.value === filters.stock)?.label],
  ] as [keyof Filters, string | undefined][]).filter(([, label]) => label).map(([key, label]) => ({ key, label: label!, onRemove: () => set(key, "") }));

  // Type-ahead: one row per exact variant whose name, brand, category, attributes or SKU match every
  // word typed, within the active filters; names starting with the text come first (§26, §34).
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = useMemo(() => {
    if (!words.length) return [];
    const hits = items.filter((v) => match(v) && words.every((w) => searchText(v).includes(w)));
    const first = words[0];
    return hits.sort((a, b) => Number(!a.name.toLowerCase().startsWith(first)) - Number(!b.name.toLowerCase().startsWith(first))
      || Number(a.available <= 0) - Number(b.available <= 0) || a.name.localeCompare(b.name)).slice(0, MAX_RESULTS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, items, filters]);
  const filtered = useMemo(() => (filtering && !words.length ? items.filter((i) => match(i)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, filters, filtering, query]);

  useEffect(() => { setActive(0); }, [query, filters]);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  useEffect(() => {
    const close = (e: MouseEvent | TouchEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); };
  }, []);

  const left = (i: PosItem) => i.available - qtyOf(i.variantId);
  function add(i: PosItem) {
    if (left(i) <= 0) return;
    onAdd(i);
    setQuery(""); setOpen(false);
    searchRef.current?.focus();
  }

  // Arrow keys move through the results; Enter adds the highlighted one, or an exact SKU/barcode
  // straight away; Escape closes the list.
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Escape") { setOpen(false); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const code = query.trim().toLowerCase();
      // A typed code followed by Enter: an exact product code (SKU or the code on the label) adds that item.
      const exact = items.find((i) => i.barcode?.toLowerCase() === code) ?? items.find((i) => i.sku.toLowerCase() === code);
      const pick = exact ?? results[active];
      if (pick) add(pick);
    }
  }

  const sectionIds: Record<Section, string[]> = {
    quick: activity.quick, recent: activity.recent, fast: activity.fast,
    low: items.filter((i) => i.low && i.available > 0).sort((a, b) => a.available - b.available).slice(0, 12).map((i) => i.variantId),
  };
  const sectionItems = sectionIds[section].map((id) => itemsBy.get(id)).filter((x): x is PosItem => !!x);
  const meta = (i: PosItem) => [categoryName(i.category), i.brand].filter(Boolean).join(" · ");
  const showList = open && words.length > 0;

  // More Filters (colour, size, stock) is a bottom sheet on phones and a panel on wider screens;
  // where the product area is wide enough, all five filters sit in one row instead.
  const [more, setMore] = useState(false);
  const moreRef = useDismiss(more, () => setMore(false));
  const moreCount = [filters.color, filters.length, filters.stock].filter(Boolean).length;
  const allCount = moreCount + [filters.category, filters.brand].filter(Boolean).length;
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [filters, section, query]);

  const browsing = filtering && !words.length;
  const list = browsing ? filtered : sectionItems;
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const at = Math.min(page, pages - 1);
  const shown = list.slice(at * PAGE_SIZE, at * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="@container space-y-3">
      <div className="flex gap-2">
        <div ref={boxRef} className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-muted sm:left-4" />
          <input ref={searchRef} autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
            className="h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-11 text-[15px] sm:pl-12 sm:text-base shadow-sm focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
            placeholder="Search name or code…" aria-label="Search products" autoComplete="off"
            role="combobox" aria-expanded={showList} aria-controls="pos-results" aria-activedescendant={showList && results[active] ? `pos-result-${active}` : undefined} />
          {query && <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} aria-label="Clear search"
            className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><X className="size-5" /></button>}
          {showList && (
            <div className="absolute z-30 mt-1.5 w-full rounded-2xl border border-line bg-white p-1.5 shadow-xl">
              {results.length ? (
                <ul id="pos-results" ref={listRef} role="listbox" aria-label="Matching products" className="max-h-[min(28rem,60vh)] overflow-y-auto">
                  {results.map((i, n) => (
                    <li key={i.variantId} id={`pos-result-${n}`} data-index={n} role="option" aria-selected={n === active} aria-disabled={left(i) <= 0}>
                      <button type="button" onClick={() => add(i)} onMouseEnter={() => setActive(n)} disabled={left(i) <= 0} className="block w-full">
                        <ProductResultRow image={i.image} category={i.category} name={i.name} variant={variantText(i)} meta={meta(i)} sku={i.sku}
                          price={breakFor(sheet?.[i.variantId], 1)?.unit_price ?? i.retail} available={i.available} low={i.low} active={n === active} lastKnown={!online} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-6 text-center" role="status">
                  <p className="text-sm">No products found for “{query.trim()}”{filtering ? " with these filters" : ""}.</p>
                  <div className="mt-3 flex justify-center gap-2">
                    {filtering && <button type="button" onClick={() => setFilters(NO_FILTERS)} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold">Clear filters</button>}
                    <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold">Try another search</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div ref={moreRef} className="relative @3xl:hidden">
          <button type="button" onClick={() => setMore((o) => !o)} aria-expanded={more} aria-haspopup="dialog" aria-label="Filters"
            className={cx("flex h-12 items-center gap-1.5 rounded-2xl border bg-white px-3.5 text-sm font-semibold shadow-sm", allCount ? "border-brand-300 text-brand-700" : "border-line text-ink hover:border-brand-200")}>
            <SlidersHorizontal className="size-4" strokeWidth={1.75} /><span className="max-[359px]:sr-only">Filters</span>
            {allCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white sm:hidden">{allCount}</span>}
            {moreCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white max-sm:hidden">{moreCount}</span>}
          </button>
          {more && (
            <>
              <div className="fixed inset-0 z-40 bg-ink/30 sm:hidden" aria-hidden onClick={() => setMore(false)} />
              <div role="dialog" aria-label="Filters"
                className="drawer-up fixed inset-x-0 bottom-0 z-50 space-y-3 rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-80 sm:rounded-2xl sm:border sm:border-line">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4 text-brand-600" /> Filters</p>
                  <button type="button" onClick={() => setMore(false)} aria-label="Close filters" className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-surface"><X className="size-5" /></button>
                </div>
                {/* Phones: every filter is in here, so the products start higher up the screen. */}
                <div className="space-y-3 sm:hidden">
                  <Combobox label="Category" value={filters.category} options={options.category} onChange={(v) => set("category", v)} allLabel="All categories" />
                  <Combobox label="Brand / Supplier" value={filters.brand} options={options.brand} onChange={(v) => set("brand", v)} allLabel="All brands" />
                </div>
                <Combobox label="Color" value={filters.color} options={options.color} onChange={(v) => set("color", v)} allLabel="All colours" />
                <Combobox label="Size / Length" value={filters.length} options={options.length} onChange={(v) => set("length", v)} allLabel="All sizes" />
                <Combobox label="Stock" value={filters.stock} options={STOCK} onChange={(v) => set("stock", v)} allLabel="All stock" />
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" onClick={() => setFilters(NO_FILTERS)} className="h-11 rounded-xl border border-line text-sm font-semibold">Clear</button>
                  <button type="button" onClick={() => setMore(false)} className="h-11 rounded-xl bg-brand-600 text-sm font-semibold text-white">Done</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 items-end gap-2 max-sm:hidden @3xl:grid-cols-5">
        <Combobox label="Category" value={filters.category} options={options.category} onChange={(v) => set("category", v)} allLabel="All categories" />
        <Combobox label="Brand / Supplier" value={filters.brand} options={options.brand} onChange={(v) => set("brand", v)} allLabel="All brands" />
        <Combobox className="hidden @3xl:block" label="Color" value={filters.color} options={options.color} onChange={(v) => set("color", v)} allLabel="All colours" />
        <Combobox className="hidden @3xl:block" label="Size / Length" value={filters.length} options={options.length} onChange={(v) => set("length", v)} allLabel="All sizes" />
        <Combobox className="hidden @3xl:block" label="Stock" value={filters.stock} options={STOCK} onChange={(v) => set("stock", v)} allLabel="All stock" />
      </div>
      <FilterChips chips={chips} onClearAll={() => setFilters(NO_FILTERS)} />

      {browsing ? (
        <p className="text-sm font-semibold">{filtered.length} match{filtered.length === 1 ? "" : "es"}</p>
      ) : (
        <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 [scrollbar-width:none]" role="tablist" aria-label="Product sections">
          {SECTIONS.map(({ id, label, short, Icon }) => (
            <button key={id} role="tab" aria-selected={section === id} onClick={() => setSection(id)}
              className={cx("-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2 text-sm font-semibold transition",
                section === id ? "border-brand-600 text-brand-700" : "border-transparent text-ink-muted hover:text-ink")}>
              <Icon className={cx("size-4", section === id && "text-brand-600")} strokeWidth={1.75} />
              <span className="@xl:hidden">{short}</span><span className="hidden @xl:inline">{label}</span>
            </button>
          ))}
        </div>
      )}
      <ProductGrid list={shown} sheet={sheet} online={online} qtyOf={qtyOf} onAdd={add}
        empty={browsing ? <>No products match these filters. <button onClick={() => setFilters(NO_FILTERS)} className="font-semibold text-brand-700">Clear filters</button></> : SECTIONS.find((s) => s.id === section)!.empty} />
      {list.length > PAGE_SIZE && (
        <nav aria-label="Product pages" className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-sm text-ink-muted">Showing {at * PAGE_SIZE + 1}–{Math.min(list.length, (at + 1) * PAGE_SIZE)} of {list.length} products</p>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setPage(at - 1)} disabled={at === 0} aria-label="Previous page" className="grid size-9 place-items-center rounded-lg border border-line bg-white disabled:opacity-40"><ChevronLeft className="size-4" /></button>
            {Array.from({ length: pages }, (_, n) => n).filter((n) => pages <= 5 || Math.abs(n - at) <= 1 || n === 0 || n === pages - 1).map((n, k, shownPages) => (
              <span key={n} className="flex items-center gap-1">
                {k > 0 && n - shownPages[k - 1] > 1 && <span className="px-0.5 text-sm text-ink-muted" aria-hidden>…</span>}
                <button type="button" onClick={() => setPage(n)} aria-current={n === at ? "page" : undefined} aria-label={`Page ${n + 1}`}
                  className={cx("grid h-9 min-w-9 place-items-center rounded-lg border px-1.5 text-sm font-semibold tabular-nums", n === at ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white")}>{n + 1}</button>
              </span>
            ))}
            <button type="button" onClick={() => setPage(at + 1)} disabled={at >= pages - 1} aria-label="Next page" className="grid size-9 place-items-center rounded-lg border border-line bg-white disabled:opacity-40"><ChevronRight className="size-4" /></button>
          </div>
        </nav>
      )}
    </div>
  );
}

/**
 * Compact cards, one per exact SKU (§29–§32): photo, name, variant, price, stock and one Add.
 * The whole card adds it; a product that is out of stock (or all in the cart) is greyed out and
 * can't be added. White with a subtle border; pink only for the price-side Add.
 */
function ProductGrid({ list, sheet, online, qtyOf, onAdd, empty }: {
  list: PosItem[]; sheet: Sheet | undefined; online: boolean; qtyOf: (id: string) => number; onAdd: (i: PosItem) => void; empty: React.ReactNode;
}) {
  if (!list.length) return <p className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-ink-muted">{empty}</p>;
  return (
    <div className="grid grid-cols-2 gap-2 @xl:grid-cols-3 @3xl:grid-cols-4 @6xl:grid-cols-6">
      {list.map((i) => {
        const inCart = qtyOf(i.variantId);
        const left = i.available - inCart;
        const price = breakFor(sheet?.[i.variantId], 1)?.unit_price ?? i.retail;
        const bulk = nextBreak(sheet?.[i.variantId], 1);
        const variant = variantText(i);
        const out = i.available <= 0;
        const stock = out ? { text: "Out of stock", Icon: CircleX, tone: "bg-rose-bg text-rose-fg" }
          : left <= 0 ? { text: "All in cart", Icon: CircleCheck, tone: "bg-surface text-ink-muted" }
          : i.low ? { text: `Low stock (${i.available})`, Icon: TriangleAlert, tone: "bg-amber-bg text-amber-fg" }
          : { text: `In stock (${i.available})`, Icon: CircleCheck, tone: "bg-mint-bg text-mint-fg" };
        return (
          <button key={i.variantId} type="button" onClick={() => onAdd(i)} disabled={left <= 0}
            aria-label={`Add ${i.name}${variant ? ` (${variant})` : ""}, ${kes(price)}`}
            title={[`SKU ${i.sku}`, bulk && `Wholesale: ${bulk.min_qty}+ at ${kes(bulk.unit_price)} each`, !online && "Stock is the last known count"].filter(Boolean).join(" · ")}
            className={cx("group flex flex-col gap-2 rounded-2xl border border-line bg-white p-2 text-left shadow-[0_1px_2px_rgba(15,23,56,0.04)] transition",
              left > 0 ? "hover:border-brand-200 hover:shadow-md active:scale-[0.99]" : "cursor-not-allowed", out && "opacity-60")}>
            <span className="flex gap-2">
              <span className="relative size-14 shrink-0">
                <ProductImage category={i.category} name={i.name} image={i.image} size="sm" className="rounded-xl" />
                {inCart > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white tabular-nums">{inCart}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13px] font-semibold leading-snug">{i.name}</span>
                {variant && <span className="block truncate text-xs text-ink-muted">{variant}</span>}
                <span className="mt-0.5 block text-[15px] font-bold tabular-nums">{kes(price)}</span>
              </span>
            </span>
            <span className="mt-auto flex items-center justify-between gap-1">
              <span className={cx("inline-flex min-w-0 items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-semibold", stock.tone)}>
                <stock.Icon className="size-3.5 shrink-0" strokeWidth={2} /><span className="truncate">{stock.text}</span>
              </span>
              <span aria-hidden className={cx("grid size-8 shrink-0 place-items-center rounded-full transition",
                left > 0 ? "bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white" : "bg-surface text-ink-muted")}><Plus className="size-4" strokeWidth={2.25} /></span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
