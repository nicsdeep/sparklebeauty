"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, ChevronDown, Download, ExternalLink, ImagePlus, MoreHorizontal, Package, Pencil, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useDismiss } from "@/components/use-dismiss";
import { FilterCombobox, UrlFilterChips } from "@/components/admin/list-controls";
import { LiveSearch } from "@/components/live-search";
import { useCan } from "@/components/admin/perms";
import { cx } from "@/components/ui";

// Products list controls: search, a Filters panel (a bottom sheet on phones, a panel on wider
// screens) and Sort. Every choice is a URL parameter, so the list is read from the server and Back,
// refresh and links keep it.

export const SORTS = [["", "Featured first"], ["name", "Name A–Z"], ["price-asc", "Price: low to high"], ["price-desc", "Price: high to low"], ["stock", "Stock: lowest first"], ["newest", "Newest first"]] as const;
export const STOCK_FILTERS = { in: "In stock", low: "Low or out (needs reorder)", out: "Has an option out of stock" } as const;
export const SHOW_FILTERS = { featured: "Featured", hidden: "Hidden from shop", visible: "Visible in shop" } as const;
const FILTER_PARAMS = ["category", "brand", "stock", "show"];

export function ProductsToolbar({ categories, brands }: { categories: { value: string; label: string; hint?: string }[]; brands: string[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const active = FILTER_PARAMS.filter((p) => params.get(p)).length;
  const [open, setOpen] = useState(false);
  const panel = useDismiss(open, () => setOpen(false));
  const sort = params.get("sort") ?? "";
  const setSort = (v: string) => {
    const next = new URLSearchParams(params.toString());
    if (v) next.set("sort", v); else next.delete("sort");
    next.delete("page");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const clear = () => {
    const next = new URLSearchParams(params.toString());
    for (const p of FILTER_PARAMS) next.delete(p);
    next.delete("page");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const sortSelect = (className: string) => (
    <label className={cx("relative flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold", className)}>
      <ArrowUpDown className="size-4 shrink-0 text-ink-muted" />
      <select value={sort} onChange={(e) => setSort(e.target.value)} className="min-w-0 flex-1 appearance-none bg-transparent pr-5 outline-none" aria-label="Sort products">
        {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-ink-muted" />
    </label>
  );

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <LiveSearch placeholder="Search products, brands or SKU…" className="min-w-0 flex-1" />
        <div ref={panel} className="relative">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" aria-label={`Filters${active ? `, ${active} on` : ""}`}
            className={cx("flex h-11 items-center gap-2 rounded-xl border bg-white px-3 text-sm font-semibold transition", active ? "border-brand-300 text-brand-700" : "border-line hover:border-brand-200")}>
            <SlidersHorizontal className="size-4" /><span className="max-sm:sr-only">Filters</span>
            {active > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{active}</span>}
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-40 bg-ink/30 sm:hidden" aria-hidden onClick={() => setOpen(false)} />
              <div role="dialog" aria-label="Filter products"
                className="drawer-up fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] space-y-3 overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[22rem] sm:overflow-visible sm:rounded-2xl sm:border sm:border-line">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4 text-brand-600" /> Filter products</p>
                  <button type="button" onClick={() => setOpen(false)} aria-label="Close filters" className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-surface"><X className="size-5" /></button>
                </div>
                <FilterCombobox label="Category" param="category" options={categories} allLabel="All categories" />
                <FilterCombobox label="Brand / Supplier" param="brand" options={brands.map((b) => ({ value: b, label: b }))} allLabel="All brands" />
                <FilterCombobox label="Stock" param="stock" options={Object.entries(STOCK_FILTERS).map(([value, label]) => ({ value, label }))} allLabel="All stock" />
                <FilterCombobox label="Shop" param="show" options={Object.entries(SHOW_FILTERS).map(([value, label]) => ({ value, label }))} allLabel="All products" />
                <div className="sm:hidden"><span className="mb-1 block text-xs font-medium text-ink-muted">Sort</span>{sortSelect("w-full")}</div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" onClick={clear} disabled={!active} className="h-11 rounded-xl border border-line text-sm font-semibold disabled:opacity-40">Clear</button>
                  <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-xl bg-brand-600 text-sm font-semibold text-white">Done</button>
                </div>
              </div>
            </>
          )}
        </div>
        {sortSelect("max-sm:hidden w-52")}
      </div>
      <UrlFilterChips params={FILTER_PARAMS} labels={{
        category: Object.fromEntries(categories.map((c) => [c.value, c.label])), stock: STOCK_FILTERS, show: SHOW_FILTERS,
      }} />
    </div>
  );
}

/**
 * The secondary actions beside Add Product: bulk photos for many existing products (one product's
 * photos are managed in Add/Edit Product) and the CSV export of the list as filtered.
 */
export function ProductsMore() {
  const can = useCan();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  const exportQuery = new URLSearchParams(params.toString());
  exportQuery.delete("page"); exportQuery.delete("size");
  const item = "flex items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-surface";
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="More product actions"
        className="flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:border-brand-200">
        <MoreHorizontal className="size-5" /><span className="max-sm:sr-only">More</span><ChevronDown className="size-4 text-ink-muted max-sm:hidden" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-line bg-white p-1 text-sm shadow-xl">
          {can("products.edit") && <Link href="/admin/products/photos" role="menuitem" className={item}><ImagePlus className="size-4 text-ink-muted" /> Bulk add photos</Link>}
          {can("products.edit") && <Link href="/admin/products/descriptions" role="menuitem" className={item}><Sparkles className="size-4 text-ink-muted" /> Card descriptions</Link>}
          <a href={`/admin/products/export${exportQuery.size ? `?${exportQuery}` : ""}`} download role="menuitem" className={item}><Download className="size-4 text-ink-muted" /> Export CSV</a>
        </div>
      )}
    </div>
  );
}

/** The row's ⋯ menu: edit (details, prices and photos), the product in the shop and its stock in Inventory. */
export function RowMenu({ id, name, slug, sku, active }: { id: string; name: string; slug: string; sku: string; active: boolean }) {
  const can = useCan();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={`More actions for ${name}`} aria-expanded={open} className="grid size-9 place-items-center rounded-lg hover:bg-surface">
        <MoreHorizontal className="size-5" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-48 rounded-xl border border-line bg-white p-1 text-left text-sm shadow-xl" role="menu">
          {can("products.edit") && <Link href={`/admin/products/${id}/edit`} role="menuitem" className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-surface"><Pencil className="size-4" /> Edit product and photos</Link>}
          {active && <Link href={`/product/${slug}`} target="_blank" role="menuitem" className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-surface"><ExternalLink className="size-4" /> View in shop</Link>}
          <Link href={`/admin/inventory?q=${encodeURIComponent(sku)}`} role="menuitem" className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-surface"><Package className="size-4" /> Stock in Inventory</Link>
        </div>
      )}
    </div>
  );
}
