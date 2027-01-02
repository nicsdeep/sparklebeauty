import Link from "next/link";
import { AlertTriangle, Box, ChevronRight, EyeOff, PackageX, Pencil, Plus, Star } from "lucide-react";
import { Pagination } from "@/components/admin/list-controls";
import { ProductImage } from "@/components/shop/product-image";
import { ButtonLink, Card, cx } from "@/components/ui";
import { can } from "@/lib/auth";
import { getCategories } from "@/lib/catalog";
import { pageParams } from "@/lib/pagination";
import { loadProductList, optionsSummary, priceRange, type ProductListParams } from "./list-data";
import { ProductsMore, ProductsToolbar, RowMenu } from "./toolbar";

export const metadata = { title: "Products" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * The product catalogue for staff (Nicholas's design, 2026-11-04; revamped 2026-12-21): one main
 * action (Add Product; a product's photos are part of it), More for bulk photos and the CSV export,
 * summary cards and tabs that filter, search / Filters / Sort, compact rows on phones and a table
 * on wider screens. Everything is in the URL.
 */
export default async function ProductsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const filters: ProductListParams = { q: one(sp.q), category: one(sp.category), brand: one(sp.brand), stock: one(sp.stock), show: one(sp.show), sort: one(sp.sort) };
  const { page, size, from } = pageParams(sp);
  const canEdit = await can("products.edit");
  const [{ rows: shown, total, totals, items, brands }, cats] = await Promise.all([loadProductList(filters, from, size), getCategories()]);
  const parents = cats.filter((c) => !c.parent_id);
  const categoryOptions = parents.flatMap((c) => [
    { value: c.slug, label: c.name },
    ...cats.filter((k) => k.parent_id === c.id).map((k) => ({ value: k.slug, label: k.name, hint: c.name })),
  ]);
  // A tab or summary card keeps the search, category, brand and sort, and replaces the stock/shop filter.
  const keep = new URLSearchParams();
  for (const k of ["q", "category", "brand", "sort", "size"] as const) { const v = one(sp[k]); if (v) keep.set(k, v); }
  const viewHref = (patch: Record<string, string>) => {
    const next = new URLSearchParams(keep);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    return `/admin/products${next.size ? `?${next}` : ""}`;
  };
  const view = !filters.stock && !filters.show ? "all" : !filters.stock && filters.show === "featured" ? "featured" : !filters.stock && filters.show === "hidden" ? "hidden"
    : !filters.show && filters.stock === "low" ? "low" : !filters.show && filters.stock === "out" ? "out" : "";

  const fmt = (n: number) => n.toLocaleString("en-KE");
  const cards = [
    { key: "all", label: "Total Products", value: totals.products, note: `${fmt(items)} items (every shade and size)`, noteTone: "", Icon: Box, tone: "bg-brand-50 text-brand-600", href: viewHref({}) },
    { key: "low", label: "Low Stock", value: totals.low, note: `${fmt(totals.lowOnly)} low · ${fmt(totals.out)} out: reorder`, noteTone: "", Icon: AlertTriangle, tone: "bg-amber-bg text-amber-fg", href: viewHref({ stock: "low" }) },
    { key: "out", label: "Out of Stock", value: totals.out, note: "Options not sellable", noteTone: "text-rose-fg", Icon: PackageX, tone: "bg-rose-bg text-rose-fg", href: viewHref({ stock: "out" }) },
    { key: "featured", label: "Featured", value: totals.featured, note: "On the homepage", noteTone: "", Icon: Star, tone: "bg-brand-50 text-brand-600", href: viewHref({ show: "featured" }) },
  ];
  const tabs = [
    { key: "all", label: "All", count: totals.products, href: viewHref({}) },
    { key: "featured", label: "Featured", count: totals.featured, href: viewHref({ show: "featured" }) },
    { key: "hidden", label: "Hidden", count: totals.hidden, href: viewHref({ show: "hidden" }) },
    // Stock counts are options (as on the cards and Inventory's badge); these tabs list their products.
    { key: "low", label: "Low Stock", count: null, href: viewHref({ stock: "low" }) },
    { key: "out", label: "Out of Stock", count: null, href: viewHref({ stock: "out" }) },
  ];
  const empty = (
    <p className="px-4 py-12 text-center text-ink-muted">
      {filters.q ? <>No products found for “{filters.q}”.</> : "No products match these filters."}{" "}
      <Link href="/admin/products" className="font-semibold text-brand-700">Clear search and filters</Link>
    </p>
  );

  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 sm:size-12"><Box className="size-6" /></span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight">Products</h1>
            <p className="text-sm text-ink-muted" data-product-count><strong className="text-ink">{fmt(items)} items</strong> in {fmt(totals.products)} products · an item is one shade, length or size</p>
          </div>
        </div>
        {/* One main action. Photos belong to a product (Add/Edit Product); bulk photos and the export are under More. */}
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {canEdit && <ButtonLink href="/admin/products/new" className="h-11 flex-1 sm:flex-none"><Plus className="size-4" /> Add Product</ButtonLink>}
          <ProductsMore />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {cards.map(({ key, label, value, note, noteTone, Icon, tone, href }) => (
          <Link key={label} href={href} aria-current={view === key ? "true" : undefined}
            className={cx("flex items-center gap-3 rounded-2xl border bg-white p-3 transition sm:p-4", view === key && key !== "all" ? "border-brand-300 ring-1 ring-brand-200" : "border-line hover:border-brand-200")}>
            <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", tone)}><Icon className="size-5" /></span>
            <span className="min-w-0">
              <span className="block text-xl font-bold leading-tight tabular-nums sm:text-2xl">{fmt(value)}</span>
              <span className="block truncate text-sm">{label}</span>
              <span className={cx("block truncate text-xs text-ink-muted max-sm:hidden", noteTone)}>{note}</span>
            </span>
          </Link>
        ))}
      </div>

      <ProductsToolbar categories={categoryOptions} brands={brands} />

      <nav aria-label="Product views" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-2 sm:w-auto sm:gap-0 sm:border-b sm:border-line">
          {tabs.map((t) => {
            const on = view === t.key;
            return (
              <Link key={t.key} href={t.href} aria-current={on ? "page" : undefined}
                className={cx("whitespace-nowrap text-sm font-semibold transition",
                  "rounded-full border px-3.5 py-2 sm:-mb-px sm:rounded-none sm:border-0 sm:border-b-2 sm:px-4 sm:py-2.5",
                  on ? "border-brand-600 bg-brand-600 text-white sm:bg-transparent sm:text-brand-700" : "border-line bg-white text-ink-muted hover:text-ink sm:border-transparent sm:bg-transparent")}>
                {t.label}{t.count !== null && <> <span className="tabular-nums">({fmt(t.count)})</span></>}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Phones and tablets: compact rows that open the product. */}
      <div className="space-y-2 lg:hidden">
        {shown.map(({ p, s, state }) => (
          <Link key={p.id} href={canEdit ? `/admin/products/${p.id}/edit` : `/product/${p.slug}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-2.5 transition active:bg-surface">
            <span className="size-16 shrink-0"><ProductImage category={p.category.slug} name={p.name} image={p.image} size="sm" className="rounded-xl" /></span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-semibold leading-snug">{p.name}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                <span className="truncate">{p.brand}</span><span aria-hidden>·</span><span className="truncate">{p.category.name}</span>
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-semibold tabular-nums">{priceRange(p.variants.map((v) => v.price))}</span>
                <StockPill state={state} available={s.available} />
                <StatusBadges featured={p.is_featured} hidden={!p.is_active} />
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-ink-muted" />
          </Link>
        ))}
        {!shown.length && <Card>{empty}</Card>}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto max-lg:hidden">
          <table className="w-full text-left text-[15px]">
            <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted"><tr>
              <th className="px-4 py-3 font-medium">Product</th><th className="px-3 py-3 font-medium">Category</th>
              <th className="px-3 py-3 text-center font-medium">Stock</th>
              <th className="px-3 py-3 text-right font-medium">Retail (KES)</th><th className="px-3 py-3 text-right font-medium">Wholesale (KES)</th>
              <th className="px-3 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {shown.map(({ p, s, state }) => {
                const edit = canEdit ? `/admin/products/${p.id}/edit` : `/product/${p.slug}`; // without edit rights, the name opens the shop page
                const options = optionsSummary(p);
                return (
                  <tr key={p.id} className="align-middle hover:bg-surface/50">
                    <td className="min-w-[15rem] max-w-[26rem] px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <span className="size-12 shrink-0"><ProductImage category={p.category.slug} name={p.name} image={p.image} size="sm" className="rounded-lg" /></span>
                        <span className="min-w-0">
                          <Link href={edit} className="line-clamp-2 font-semibold leading-snug hover:text-brand-700">{p.name}</Link>
                          <span className="line-clamp-1 text-xs text-ink-muted">{p.brand}{options && <> · {p.variants.length} options: {options}</>}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><span className="whitespace-nowrap rounded-full bg-info-bg px-2.5 py-0.5 text-[13px] font-medium text-info-fg">{p.category.name}</span></td>
                    <td className="px-3 py-2.5 text-center"><StockPill state={state} available={s.available} count /></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{priceRange(p.variants.map((v) => v.price)).replace("KES ", "")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-info-fg">{priceRange(p.variants.map((v) => v.wholesale_price ?? v.price)).replace("KES ", "")}</td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-col items-start gap-1">
                        <StatusBadges featured={p.is_featured} hidden={!p.is_active} />
                        {p.is_active && !p.is_featured && <span className="text-xs text-ink-muted">In the shop</span>}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        {canEdit && <Link href={edit} aria-label={`Edit ${p.name}`} title="Edit product and photos" className="grid size-9 place-items-center rounded-lg text-ink-muted hover:bg-surface hover:text-brand-700"><Pencil className="size-4" /></Link>}
                        <RowMenu id={p.id} name={p.name} slug={p.slug} sku={p.variants[0]?.sku ?? ""} active={p.is_active} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!shown.length && empty}
        </div>
        <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={total} noun="products" /></div>
      </Card>
    </div>
  );
}

/** Featured and Hidden, the two shop flags, as small badges. */
function StatusBadges({ featured, hidden }: { featured: boolean; hidden: boolean }) {
  return (
    <>
      {featured && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700"><Star className="size-3 fill-current" /> Featured</span>}
      {hidden && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-bg px-2 py-0.5 text-xs font-semibold text-amber-fg"><EyeOff className="size-3" /> Hidden</span>}
    </>
  );
}

/** Units available, coloured by stock state (out, low, in). */
function StockPill({ state, available, count = false }: { state: string; available: number; count?: boolean }) {
  const tone = state === "out" ? "bg-rose-bg text-rose-fg" : state === "low" ? "bg-amber-bg text-amber-fg" : "bg-mint-bg text-mint-fg";
  const words = state === "out" ? "Out of stock" : state === "low" ? `Low stock, ${available} left` : `${available} in stock`;
  return <span title={words} className={cx("inline-flex min-w-8 justify-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", tone)}>{count ? <><span aria-hidden>{available}</span><span className="sr-only">{words}</span></> : words}</span>;
}
