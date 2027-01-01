"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  Bath, ChevronLeft, ChevronRight, CircleCheck, CircleX, Droplets, Flame, Gem, HeartPulse, LayoutGrid, Palette, Plus, Scissors, Search,
  ShoppingBag, SlidersHorizontal, SprayCan, Tag, TriangleAlert, X, type LucideIcon,
} from "lucide-react";
import { useDismiss } from "@/components/use-dismiss";
import { Combobox, FilterChips, type ComboOption } from "@/components/combobox";
import { ProductResultRow, variantText } from "@/components/product-result-row";
import { ProductImage } from "@/components/shop/product-image";
import { cx } from "@/components/ui";
import { kes } from "@/lib/format";
import { breakFor, nextBreak, type PriceBreak } from "@/lib/pricing";
import type { PosCategory, PosItem } from "./terminal";

// The POS's product area, following the UX doctrine (§22–§38): search first, and every result
// and card is one exact sellable option (SKU) with its price and stock. The default view is
// Frequently Sold (this cashier's own best sellers, filled up with the shop's); a category tile,
// a filter or "View all products" lists the catalogue instead. Filter values come from the
// catalogue the page loaded from the database and narrow each other. Search, filters and the
// view are kept for this tab, so they're still there after visiting My Sales or a sale.

type Sheet = Record<string, PriceBreak[]>;
/** One icon per main category; a category added later gets the tag. */
const CATEGORY_ICON: Record<string, LucideIcon> = {
  hair: Scissors, cosmetics: Palette, skincare: Droplets, perfumes: SprayCan, accessories: Gem, "personal-care": Bath, "health-wellness": HeartPulse,
};
const STOCK: ComboOption[] = [{ value: "in", label: "In stock" }, { value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" }];
type Filters = { category: string; color: string; length: string; brand: string; stock: string };
const NO_FILTERS: Filters = { category: "", color: "", length: "", brand: "", stock: "" };
const STATE_KEY = "sparkle-pos-finder-v2";
/** The list scrolls; past this many it says how many there are, so nobody takes a part for the whole. */
const MAX_RESULTS = 50;
/** A page of products is thirty whole rows (Nicholas, 2026-12-31), however many cards fit across. */
const ROWS = 30;
/** Cards across for the width the products have: small cards, two at least on a phone. */
const cardsAcross = (width: number) => Math.max(2, Math.min(12, Math.floor((width + 10) / 138)));

const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const stockOf = (i: PosItem) => (i.available <= 0 ? "out" : i.low ? "low" : "in");
const searchText = (v: PosItem) => `${v.name} ${v.brand ?? ""} ${v.category} ${v.group} ${v.variantName ?? ""} ${v.color ?? ""} ${v.shade ?? ""} ${v.length ?? ""} ${v.size ?? ""} ${v.sku} ${v.barcode ?? ""} ${v.listName ?? ""}`.toLowerCase();

export function ProductFinder({ partial, items, categories, sheet, activity, online, idle, searchRef, searchHost, qtyOf, onAdd }: {
  /** Only the Frequently Sold options have arrived; the rest of the list is still loading. */
  partial: boolean;
  items: PosItem[]; categories: PosCategory[]; sheet: Sheet | undefined;
  activity: { frequent: string[]; own: boolean };
  /** No sale has been started yet: the screen says it is ready for the next customer. */
  online: boolean; idle: boolean; searchRef: RefObject<HTMLInputElement | null>;
  /** On a computer: the place above the sale where the search bar is shown. */
  searchHost: HTMLElement | null;
  qtyOf: (variantId: string) => number;
  onAdd: (item: PosItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  // "View all products": the whole catalogue, paged, instead of Frequently Sold.
  const [all, setAll] = useState(false);
  const [restored, setRestored] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Keep search, filters and section for this tab (doctrine §27).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? "null") as { query: string; filters: Filters; all: boolean } | null;
      if (saved) { setQuery(saved.query); setFilters({ ...NO_FILTERS, ...saved.filters }); setAll(!!saved.all); }
    } catch { /* storage unavailable */ }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify({ query, filters, all })); } catch { /* ignore */ }
  }, [restored, query, filters, all]);

  const itemsBy = useMemo(() => new Map(items.map((i) => [i.variantId, i])), [items]);
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;

  // Filters work together; each list only offers values that exist with the other filters applied (§24, §25).
  const match = (i: PosItem, skip?: keyof Filters) =>
    (skip === "category" || !filters.category || i.group === filters.category || i.category === filters.category)
    && (skip === "color" || !filters.color || i.color === filters.color || i.shade === filters.color)
    && (skip === "length" || !filters.length || i.length === filters.length || i.size === filters.length)
    && (skip === "brand" || !filters.brand || i.brand === filters.brand)
    && (skip === "stock" || !filters.stock || stockOf(i) === filters.stock);
  // What is sold out is not shown at the POS (Nicholas, 2026-12-31); the Stock filter's
  // "Out of stock" is the one place a cashier sees it.
  const sellable = (i: PosItem) => i.available > 0 || filters.stock === "out";
  const options = {
    category: categories.filter((c) => items.some((i) => match(i, "category") && (i.group === c.slug || i.category === c.slug))).map((c) => ({ value: c.slug, label: c.name })),
    color: uniq(items.filter((i) => match(i, "color")).flatMap((i) => [i.color, i.shade])).map((v) => ({ value: v, label: v })),
    length: uniq(items.filter((i) => match(i, "length")).flatMap((i) => [i.length, i.size])).map((v) => ({ value: v, label: v })),
    brand: uniq(items.filter((i) => match(i, "brand")).map((i) => i.brand)).map((v) => ({ value: v, label: v })),
  };
  const filtering = Object.values(filters).some(Boolean);
  const set = (key: keyof Filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));
  const chips = ([
    // A main category shows on its tile; only a type chosen in Filter (Wigs, Braids…) needs a chip.
    ["category", filters.category && !categories.some((c) => c.top && c.slug === filters.category) && categoryName(filters.category)], ["color", filters.color], ["length", filters.length],
    ["brand", filters.brand], ["stock", STOCK.find((s) => s.value === filters.stock)?.label],
  ] as [keyof Filters, string | undefined][]).filter(([, label]) => label).map(([key, label]) => ({ key, label: label!, onRemove: () => set(key, "") }));

  // Type-ahead: one row per exact variant whose name, brand, category, attributes or SKU match every
  // word typed, within the active filters; names starting with the text come first (§26, §34).
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = useMemo(() => {
    if (!words.length) return [];
    const hits = items.filter((v) => sellable(v) && match(v) && words.every((w) => searchText(v).includes(w)));
    const first = words[0];
    // A name may be typed as the screen shows it or as the shop's own list writes it.
    const starts = (v: PosItem) => v.name.toLowerCase().startsWith(first) || !!v.listName?.toLowerCase().startsWith(first);
    return hits.sort((a, b) => Number(!starts(a)) - Number(!starts(b))
      || Number(a.available <= 0) - Number(b.available <= 0) || a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, items, filters]);
  const results = useMemo(() => found.slice(0, MAX_RESULTS), [found]);
  const filtered = useMemo(() => (!words.length ? items.filter((i) => sellable(i) && match(i)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, filters, query]);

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

  // What can be sold now, most sold first.
  // The cards across follow the room the products have (it changes when the sale panel opens).
  const areaRef = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(6);
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setCols(cardsAcross(el.clientWidth));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const PAGE_SIZE = cols * ROWS;
  const frequent = activity.frequent.map((id) => itemsBy.get(id)).filter((x): x is PosItem => !!x && x.available > 0);
  const meta = (i: PosItem) => [categoryName(i.category), i.brand].filter(Boolean).join(" · ");
  const showList = open && words.length > 0;

  // More Filters (colour, size, stock) is a bottom sheet on phones and a panel on wider screens;
  // where the product area is wide enough, all five filters sit in one row instead.
  const [more, setMore] = useState(false);
  const moreRef = useDismiss(more, () => setMore(false));
  // The category has its own tiles, so the button counts the other four filters.
  const filterCount = [filters.brand, filters.color, filters.length, filters.stock].filter(Boolean).length;
  const tiles = categories.filter((c) => c.top);
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [filters, all, query]);

  const browsing = (filtering || all) && !words.length;
  const list = browsing ? filtered : frequent;
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const at = Math.min(page, pages - 1);
  const shown = list.slice(at * PAGE_SIZE, at * PAGE_SIZE + PAGE_SIZE);
  // A new page starts at its first row, not where the last one was left.
  const gridTop = useRef<HTMLDivElement>(null);
  const turn = (n: number) => { setPage(n); gridTop.current?.scrollIntoView({ block: "start", behavior: "smooth" }); };

  // The same short, round-ended search bar as the shop's (Nicholas, 2026-12-31). On a computer it
  // sits above the sale, on the left (searchHost); on a phone or tablet it stays above the products.
  const searchBar = (
    <div className={cx("flex w-full gap-2", !searchHost && "mx-auto max-w-3xl")}>
      <div ref={boxRef} className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-muted sm:left-4" />
        <input ref={searchRef} autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          className="h-12 w-full rounded-full border border-line bg-white pl-11 pr-11 text-[15px] sm:pl-12 sm:text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          placeholder="Search by product, brand, colour or size…" aria-label="Search products" autoComplete="off"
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
                {found.length > results.length && (
                  <li role="presentation" className="px-4 py-2.5 text-center text-sm text-ink-muted">Showing {results.length} of {found.length}. Type more of the name.</li>
                )}
              </ul>
            ) : (
              <div className="px-4 py-6 text-center" role="status">
                <p className="text-sm">{partial ? "Still loading all products. This takes a few seconds…" : <>No products found for “{query.trim()}”{filtering ? " with these filters" : ""}.</>}</p>
                <div className="mt-3 flex justify-center gap-2">
                  {filtering && <button type="button" onClick={() => setFilters(NO_FILTERS)} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold">Clear filters</button>}
                  <button type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }} className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold">Try another search</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <div ref={moreRef} className="relative">
        <button type="button" onClick={() => setMore((o) => !o)} aria-expanded={more} aria-haspopup="dialog" aria-label="Filters"
          className={cx("flex h-12 items-center gap-2 rounded-full border bg-white px-4 text-[15px] font-semibold", filterCount ? "border-brand-600 text-brand-700" : "border-line text-ink hover:border-brand-200")}>
          <SlidersHorizontal className="size-[18px]" strokeWidth={1.75} /><span className="max-[419px]:sr-only">Filter</span>
          {filterCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{filterCount}</span>}
        </button>
        {more && (
          <>
            <div className="fixed inset-0 z-40 bg-ink/30 sm:hidden" aria-hidden onClick={() => setMore(false)} />
            <div role="dialog" aria-label="Filters"
              className="drawer-up fixed inset-x-0 bottom-0 z-50 space-y-3 rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-80 sm:rounded-2xl sm:border sm:border-line sm:pb-4 sm:shadow-xl sm:[animation:none]">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4 text-brand-600" /> Filters</p>
                <button type="button" onClick={() => setMore(false)} aria-label="Close filters" className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-surface"><X className="size-5" /></button>
              </div>
              <Combobox label="Category" value={filters.category} options={options.category} onChange={(v) => set("category", v)} allLabel="All categories" />
              <Combobox label="Brand / Supplier" value={filters.brand} options={options.brand} onChange={(v) => set("brand", v)} allLabel="All brands" />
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
  );

  return (
    <div ref={areaRef} className="space-y-3">
      {searchHost ? createPortal(searchBar, searchHost) : searchBar}

      {/* The main categories, one tap each. On a narrow screen the row scrolls sideways inside itself. */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="group" aria-label="Categories">
        {[{ slug: "", name: "All", top: true }, ...tiles].map((c) => {
          const on = c.slug ? filters.category === c.slug : !filters.category;
          const Icon = c.slug ? CATEGORY_ICON[c.slug] ?? Tag : LayoutGrid;
          return (
            <button key={c.slug} type="button" aria-pressed={on} onClick={() => set("category", c.slug)}
              className={cx("flex h-[4.5rem] min-w-[5.5rem] flex-1 shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl border bg-white px-1.5 text-[13px] leading-[1.1] transition sm:h-20",
                on ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-line text-ink hover:border-brand-200")}>
              <Icon className={cx("size-6", on ? "text-brand-600" : "text-ink-muted")} strokeWidth={1.6} /><span className="line-clamp-2 max-w-full text-center">{c.name}</span>
            </button>
          );
        })}
      </div>
      <FilterChips chips={chips} onClearAll={() => setFilters(NO_FILTERS)} />

      <div ref={gridTop} className="flex scroll-mt-2 flex-wrap items-center gap-x-3 gap-y-1">
        {browsing ? (
          <>
            <h2 className="text-lg font-bold sm:text-xl">{filters.category ? categoryName(filters.category) : "All products"}</h2>
            <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[13px] text-ink-muted" role="status">{partial ? "Loading all products…" : `${filtered.length} option${filtered.length === 1 ? "" : "s"}`}</span>
            <button type="button" onClick={() => { setFilters(NO_FILTERS); setAll(false); }} className="ml-auto flex items-center gap-1 text-sm font-semibold text-brand-700"><ChevronLeft className="size-4" /> Frequently Sold</button>
          </>
        ) : (
          <>
            <Flame className="size-5 text-brand-600" strokeWidth={1.75} aria-hidden />
            <h2 className="-ml-1 text-lg font-bold sm:text-xl">Frequently Sold</h2>
            <span className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[13px] text-ink-muted">{activity.own ? "Based on your sales" : "The shop's best sellers"}</span>
            <button type="button" onClick={() => setAll(true)} className="ml-auto flex items-center gap-1 text-sm font-semibold text-brand-700">View all products <ChevronRight className="size-4" /></button>
          </>
        )}
      </div>
      <ProductGrid cols={cols} list={shown} sheet={sheet} online={online} qtyOf={qtyOf} onAdd={add}
        empty={browsing && partial ? "Still loading all products. This takes a few seconds…" : browsing ? <>No products match these filters. <button onClick={() => setFilters(NO_FILTERS)} className="font-semibold text-brand-700">Clear filters</button></> : "Products you sell often appear here. Search, or choose a category."} />
      {list.length > PAGE_SIZE && (
        <nav aria-label="Product pages" className="flex flex-col items-center gap-2 pt-2">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button type="button" onClick={() => turn(at - 1)} disabled={at === 0} className="flex h-11 items-center gap-1 rounded-full border border-line bg-white pl-3 pr-4 text-sm font-bold hover:border-brand-300 hover:bg-brand-50 disabled:opacity-40"><ChevronLeft className="size-4" /> Previous</button>
            {Array.from({ length: pages }, (_, n) => n).filter((n) => pages <= 5 || Math.abs(n - at) <= 1 || n === 0 || n === pages - 1).map((n, k, shownPages) => (
              <span key={n} className="flex items-center gap-1">
                {k > 0 && n - shownPages[k - 1] > 1 && <span className="px-0.5 text-sm text-ink-muted" aria-hidden>…</span>}
                <button type="button" onClick={() => turn(n)} aria-current={n === at ? "page" : undefined} aria-label={`Page ${n + 1}`}
                  className={cx("grid h-11 min-w-11 place-items-center rounded-full border px-2 text-sm font-bold tabular-nums", n === at ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white hover:border-brand-300 hover:bg-brand-50")}>{n + 1}</button>
              </span>
            ))}
            <button type="button" onClick={() => turn(at + 1)} disabled={at >= pages - 1} className="flex h-11 items-center gap-1 rounded-full border border-line bg-white pl-4 pr-3 text-sm font-bold hover:border-brand-300 hover:bg-brand-50 disabled:opacity-40">Next <ChevronRight className="size-4" /></button>
          </div>
          <p className="text-sm text-ink-muted">Showing {at * PAGE_SIZE + 1}–{Math.min(list.length, (at + 1) * PAGE_SIZE)} of {list.length} products</p>
        </nav>
      )}
      {idle && (
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-white px-4 py-3.5 sm:px-5 max-lg:hidden" role="status">
          <Search className="size-7 shrink-0 text-brand-600" strokeWidth={1.6} aria-hidden />
          <p className="min-w-0 flex-1"><strong className="block text-base">Ready to serve your next customer</strong>
            <span className="text-sm text-ink-muted">Search for a product or choose a category to begin selling.</span></p>
          <ShoppingBag className="size-10 shrink-0 text-brand-200" strokeWidth={1.4} aria-hidden />
        </div>
      )}
    </div>
  );
}

/**
 * Compact cards, one per exact SKU (§29–§32): photo, name, variant, price, stock and one Add.
 * The whole card adds it; a product that is out of stock (or all in the cart) is greyed out and
 * can't be added. White with a subtle border; pink only for the price-side Add.
 */
function ProductGrid({ cols, list, sheet, online, qtyOf, onAdd, empty }: {
  cols: number; list: PosItem[]; sheet: Sheet | undefined; online: boolean; qtyOf: (id: string) => number; onAdd: (i: PosItem) => void; empty: React.ReactNode;
}) {
  if (!list.length) return <p className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-ink-muted">{empty}</p>;
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {list.map((i) => {
        const inCart = qtyOf(i.variantId);
        const left = i.available - inCart;
        const price = breakFor(sheet?.[i.variantId], 1)?.unit_price ?? i.retail;
        const bulk = nextBreak(sheet?.[i.variantId], 1);
        const variant = variantText(i);
        const out = i.available <= 0;
        const stock = out ? { text: "Out of stock", Icon: CircleX, tone: "bg-rose-bg text-rose-fg" }
          : left <= 0 ? { text: "All in cart", Icon: CircleCheck, tone: "bg-surface text-ink-muted" }
          : i.low ? { text: `Low: ${i.available} left`, Icon: TriangleAlert, tone: "bg-amber-bg text-amber-fg" }
          : { text: `Available: ${i.available}`, Icon: CircleCheck, tone: "bg-mint-bg text-mint-fg" };
        return (
          <button key={i.variantId} type="button" onClick={() => onAdd(i)} disabled={left <= 0}
            aria-label={`Add ${i.name}${variant ? ` (${variant})` : ""}, ${kes(price)}`}
            title={[`SKU ${i.sku}`, bulk && `Wholesale: ${bulk.min_qty}+ at ${kes(bulk.unit_price)} each`, !online && "Stock is the last known count"].filter(Boolean).join(" · ")}
            className={cx("group flex flex-col rounded-xl border border-line bg-white p-2 text-left transition",
              left > 0 ? "hover:border-brand-200 hover:shadow-md active:scale-[0.99]" : "cursor-not-allowed", out && "opacity-60")}>
            <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-surface">
              <ProductImage category={i.category} name={i.name} image={i.image} size="sm" className="aspect-auto! size-full rounded-lg" />
              {inCart > 0 && <span className="absolute right-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white tabular-nums">{inCart}</span>}
            </span>
            <span className="mt-1.5 line-clamp-2 min-h-[2.4em] text-[13px] font-semibold leading-tight">{i.name}</span>
            <span className="block min-h-4 truncate text-xs text-ink-muted">{variant}</span>
            <span className="mt-0.5 block text-[15px] font-bold tabular-nums">{kes(price)}</span>
            <span className={cx("mt-1 inline-flex max-w-full items-center gap-1 self-start truncate rounded-full px-1.5 py-0.5 text-[11px] font-semibold", stock.tone)}>
              <stock.Icon className="size-3.5 shrink-0" strokeWidth={2} /><span className="truncate">{stock.text}</span>
            </span>
            <span aria-hidden className={cx("mt-1.5 flex h-8 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition",
              left > 0 ? "border-brand-600 text-brand-700 group-hover:bg-brand-600 group-hover:text-white" : "border-line text-ink-muted")}><Plus className="size-4" strokeWidth={2.25} /> Add</span>
          </button>
        );
      })}
    </div>
  );
}
