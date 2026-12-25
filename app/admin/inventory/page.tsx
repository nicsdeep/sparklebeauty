import Link from "next/link";
import { LiveSearch } from "@/components/live-search";
import { AlertTriangle, Boxes, Lock, Package } from "lucide-react";
import { Badge, Card, CollapsibleCard, PageHeader, cx } from "@/components/ui";
import { Stat, StatGrid } from "@/components/admin/charts";
import { DESKTOP_TABLE, PhoneRow, PhoneRows, ViewTabs } from "@/components/admin/rows";
import { RestockButton } from "@/components/admin/restock-button";
import { loadStock, stockState } from "@/lib/sales-data";
import { createClient } from "@/lib/supabase/server";
import { pageParams } from "@/lib/pagination";
import { Pagination } from "@/components/admin/list-controls";
import { formatDateTime } from "@/lib/format";
import { getStoreSettings } from "@/lib/store";

export const metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string; page?: string; size?: string }> }) {
  const sp = await searchParams;
  const store = await getStoreSettings();
  const supabase = await createClient();
  const [stock, { data: movements }] = await Promise.all([
    loadStock(),
    supabase.from("stock_movements").select("id, movement_type, quantity_change, notes, created_at, variant:product_variants(sku, product:products(name))")
      .order("created_at", { ascending: false }).limit(12),
  ]);
  const q = sp.q?.toLowerCase().trim();
  const rows = stock
    .filter((r) => !q || `${r.product_name} ${r.variant_name ?? ""} ${r.sku}`.toLowerCase().includes(q))
    .filter((r) => sp.filter !== "low" || stockState(r) !== "ok")
    .sort((a, b) => ({ out: 0, low: 1, ok: 2 })[stockState(a)] - ({ out: 0, low: 1, ok: 2 })[stockState(b)] || a.product_name.localeCompare(b.product_name));
  // One page of rows (UX doctrine §8): rendering all ~3,600 options made the page slow.
  const { page, size, from } = pageParams(sp);
  const shown = rows.slice(from, from + size);
  const low = stock.filter((r) => stockState(r) === "low").length;
  const out = stock.filter((r) => stockState(r) === "out").length;

  const stateBadge = (st: string) => st === "out" ? <Badge tone="rose">Out of stock</Badge> : st === "low" ? <Badge tone="amber">Low stock</Badge> : <Badge tone="mint">In stock</Badge>;
  const movementCard = (
    <CollapsibleCard title="Recent stock movements" subtitle="The last 12 changes to stock: sales, reservations, releases and deliveries.">
      <ul className="divide-y divide-line">
        {(movements ?? []).map((m) => {
          const v = m.variant as unknown as { sku: string; product: { name: string } } | null;
          return (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[15px] sm:px-5">
              <span><Badge tone={m.movement_type === "sale" ? "info" : m.movement_type === "reservation" ? "amber" : m.movement_type === "purchase" ? "mint" : "neutral"}>{m.movement_type}</Badge>
                <span className="ml-2">{v?.product.name}</span> <span className="text-sm text-ink-muted">{m.notes}</span></span>
              <span className="text-sm text-ink-muted"><strong className={m.quantity_change < 0 ? "text-rose-fg" : "text-mint-fg"}>{m.quantity_change > 0 ? "+" : ""}{m.quantity_change}</strong> · {formatDateTime(m.created_at)}</span>
            </li>
          );
        })}
      </ul>
    </CollapsibleCard>
  );

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={Boxes} title="Inventory" subtitle={`Main Store, ${store.address}. Online orders reserve stock; dispatch and POS sales deduct it.`} />
      <StatGrid>
        <Stat icon={Boxes} label="Options" value={stock.length.toLocaleString()} note="Sizes and colours" />
        <Stat icon={Package} label="Units on hand" value={stock.reduce((s, r) => s + r.quantity, 0).toLocaleString()} />
        <Stat icon={Lock} iconTone="bg-info-bg text-info-fg" label="Reserved" value={stock.reduce((s, r) => s + r.reserved, 0).toLocaleString()} />
        <Stat icon={AlertTriangle} iconTone="bg-amber-bg text-amber-fg" label="Low / out" value={`${low} / ${out}`} tone={low + out ? "amber" : undefined} href="/admin/inventory?filter=low" />
      </StatGrid>
      <LiveSearch placeholder="Search product or SKU" className="w-full lg:max-w-md" />
      <ViewTabs label="Inventory views" current={sp.filter === "low" ? "low" : ""} tabs={[
        { key: "", label: "All items", count: stock.length, href: "/admin/inventory" },
        { key: "low", label: "Low and out of stock", count: low + out, href: "/admin/inventory?filter=low" },
      ]} />

      <PhoneRows>
        {shown.map((r) => (
          <PhoneRow key={r.variant_id} title={r.product_name} meta={<>{r.variant_name ? `${r.variant_name} · ` : ""}<span className="font-mono">{r.sku}</span></>}
            right={<><span className="block text-lg font-bold tabular-nums leading-tight">{r.available}</span><span className="block text-xs text-ink-muted">available</span></>}>
            {stateBadge(stockState(r))}
            {r.reserved > 0 && <span className="text-xs text-ink-muted">{r.reserved} reserved</span>}
            <RestockButton variantId={r.variant_id} />
          </PhoneRow>
        ))}
      </PhoneRows>

      <Card>
        <div className={cx("overflow-x-auto", DESKTOP_TABLE)}>
          <table className="w-full text-left text-[15px]">
            <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted"><tr>
              <th className="px-4 py-3 font-medium">Product</th><th className="px-3 py-3 font-medium">SKU</th><th className="px-3 py-3 text-right font-medium">On hand</th>
              <th className="px-3 py-3 text-right font-medium">Reserved</th><th className="px-3 py-3 text-right font-medium">Available</th><th className="px-3 py-3 text-right font-medium">Reorder at</th>
              <th className="px-3 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Adjust</th></tr></thead>
            <tbody className="divide-y divide-line">
              {shown.map((r) => (
                <tr key={r.variant_id} className="hover:bg-surface/50">
                  <td className="px-4 py-2.5"><Link href={`/product/${r.product_slug}`} className="font-semibold hover:text-brand-700">{r.product_name}</Link>{r.variant_name && <span className="block text-xs text-ink-muted">{r.variant_name}</span>}</td>
                  <td className="px-3 py-2.5 font-mono text-sm">{r.sku}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.quantity}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.reserved || "-"}</td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">{r.available}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink-muted">{r.reorder_level}</td>
                  <td className="px-3 py-2.5">{stateBadge(stockState(r))}</td>
                  <td className="px-4 py-2.5"><RestockButton variantId={r.variant_id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="px-5 py-8 text-center text-ink-muted">No items match.</p>}
        <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={rows.length} noun="items" /></div>
      </Card>
      {movementCard}
    </div>
  );
}
