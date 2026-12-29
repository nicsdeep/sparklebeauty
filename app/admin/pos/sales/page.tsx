import Link from "next/link";
import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { FilterInput, FilterSelect, Pagination } from "@/components/admin/list-controls";
import { LiveSearch } from "@/components/live-search";
import { ChevronDown, ChevronRight, Receipt, SlidersHorizontal } from "lucide-react";
import { Badge, ButtonLink, Card, PageHeader, PaymentBadge, cx } from "@/components/ui";
import { DESKTOP_TABLE, PhoneRow, PhoneRows } from "@/components/admin/rows";
import { PreviewButton, PreviewRow, PreviewSpace } from "@/components/admin/preview";
import { OrderPreview } from "../../orders/order-preview";
import { createClient } from "@/lib/supabase/server";
import { channelMeta, formatDateTimeFull, kes, PAYMENT_LABEL, type PaymentMethod } from "@/lib/format";
import { pageParams } from "@/lib/pagination";
import { getPermissions } from "@/lib/auth";
import { homeFor } from "@/lib/permissions";

export const metadata: Metadata = { title: "POS Sales" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || "";

/**
 * Completed till sales (rung up by staff; online orders are on the Orders page), newest first.
 * Search, filters and pages are database queries, 10–50 rows at a time.
 */
export default async function RecentSalesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { page, size, from, to } = pageParams(sp);
  const q = one(sp.q), method = one(sp.method), customer = one(sp.customer), channel = one(sp.channel);
  const dateFrom = one(sp.from), dateTo = one(sp.to), min = Number(one(sp.min)) || 0, max = Number(one(sp.max)) || 0;
  const supabase = await createClient();
  // Someone who only sells sees their own sales, and their menu calls this page My Sales.
  const own = homeFor(await getPermissions()) === "/admin/pos";

  // A payment reference typed in the search box finds its sale.
  let refOrders: string[] = [];
  if (q) {
    const { data } = await supabase.from("payments").select("order_id").ilike("provider_reference", `%${q}%`).limit(50);
    refOrders = (data ?? []).map((p) => p.order_id);
  }

  // A method filter needs an inner join on payments (only sales paid that way).
  const columns: string = `id, order_number, created_at, customer_id, customer_name, channel, total_amount, payment_status, status,
      order_items(quantity), payments${method ? "!inner" : ""}(method, status)`;
  let query = supabase.from("orders").select(columns, { count: "exact" })
    .not("created_by", "is", null).neq("channel", "online");
  if (q) {
    const like = `%${q.replace(/[%,()]/g, " ")}%`;
    query = query.or([`order_number.ilike.${like}`, `customer_name.ilike.${like}`, ...(refOrders.length ? [`id.in.(${refOrders.join(",")})`] : [])].join(","));
  }
  if (method) query = query.eq("payments.method", method);
  if (customer === "walk-in") query = query.is("customer_id", null);
  if (customer === "registered") query = query.filter("customer_id", "not.is", null);
  if (channel) query = query.eq("channel", channel);
  if (dateFrom) query = query.gte("created_at", `${dateFrom}T00:00:00+03:00`);
  if (dateTo) query = query.lte("created_at", `${dateTo}T23:59:59.999+03:00`);
  if (min) query = query.gte("total_amount", min);
  if (max) query = query.lte("total_amount", max);
  const { data, count } = await query.order("created_at", { ascending: false }).range(from, to);
  const sales = (data ?? []) as unknown as {
    id: string; order_number: string; created_at: string; customer_name: string | null; channel: string; total_amount: number; payment_status: string;
    order_items: { quantity: number }[]; payments: { method: PaymentMethod; status: string }[];
  }[];
  const filtersOn = [method, customer, channel, dateFrom, dateTo, min, max].filter(Boolean).length;
  const backQuery = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));

  return (
    <PreviewSpace param="sale"><div className="space-y-4 lg:space-y-5">
      <PageHeader icon={Receipt} title={own ? "My Sales" : "Recent Sales"} subtitle={own ? "Sales you have made. Open one to see it or print its receipt." : "Sales made at the POS. Open one to see it or print its receipt."} back={<BackLink fallback="/admin/pos" label="POS" />}
        action={<ButtonLink href="/admin/pos/close" variant="secondary">Close Shift</ButtonLink>} />

      <LiveSearch placeholder="Search order, customer, payment reference…" className="w-full lg:max-w-md" />
      {/* The seven filters stay closed until wanted, and open by themselves when one is in use. */}
      <details open={filtersOn > 0} className="group rounded-2xl border border-line bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4 text-brand-600" /> Filters{filtersOn > 0 && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{filtersOn}</span>}
          <ChevronDown className="ml-auto size-5 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid grid-cols-2 gap-3 border-t border-line p-4 md:grid-cols-4 xl:grid-cols-7">
          <FilterInput label="From" param="from" type="date" />
          <FilterInput label="To" param="to" type="date" />
          <FilterSelect label="Payment method" param="method" options={[["", "All methods"], ...(["mpesa", "cash", "card", "bank_transfer"] as const).map((m) => [m, PAYMENT_LABEL[m]] as [string, string])]} />
          <FilterSelect label="Customer" param="customer" options={[["", "All customers"], ["walk-in", "Walk-in"], ["registered", "Registered"]]} />
          <FilterSelect label="Sale channel" param="channel" options={[["", "All channels"], ["pos", "In store"], ["wholesale", "Wholesale"]]} />
          <FilterInput label="Min amount (KES)" param="min" type="number" placeholder="0" />
          <FilterInput label="Max amount (KES)" param="max" type="number" placeholder="Any" />
        </div>
      </details>

      <PhoneRows empty={!sales.length && <Card><p className="px-4 py-12 text-center text-ink-muted">{backQuery.size ? "No sales match these filters." : "No POS sales yet."}</p></Card>}>
        {sales.map((s) => {
          const methods = [...new Set(s.payments.filter((p) => p.status !== "failed").map((p) => PAYMENT_LABEL[p.method] ?? p.method))];
          const units = s.order_items.reduce((n, i) => n + i.quantity, 0);
          return (
            <PhoneRow key={s.id} href={`/admin/pos/sales/${s.order_number}`} title={s.order_number}
              meta={<>{s.customer_name ?? "Walk-in customer"} · {formatDateTimeFull(s.created_at)}</>}
              right={<><span className="block font-semibold tabular-nums">{kes(s.total_amount)}</span><span className="block text-xs text-ink-muted">{units} item{units === 1 ? "" : "s"}</span></>}>
              <PaymentBadge status={s.payment_status} />
              {s.channel !== "pos" && <Badge tone={channelMeta(s.channel).tone}>{channelMeta(s.channel).label}</Badge>}
              <span className="text-xs text-ink-muted">{methods.join(" + ")}</span>
            </PhoneRow>
          );
        })}
      </PhoneRows>

      <Card className="overflow-hidden">
        <div className={cx("overflow-x-auto", DESKTOP_TABLE)}>
          <table className="w-full text-left text-[15px]">
            <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted"><tr>
              {["Order", "Date and time", "Customer", "Items", "Payment", "Total", "Status", ""].map((h, i) => (
                <th key={i} className={cx("px-4 py-3 font-medium", h === "Total" && "text-right", (h === "Customer" || h === "Items" || h === "Payment") && "group-data-[preview]:hidden")}>{h}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-line">
              {sales.map((s) => {
                const methods = [...new Set(s.payments.filter((p) => p.status !== "failed").map((p) => PAYMENT_LABEL[p.method] ?? p.method))];
                const units = s.order_items.reduce((n, i) => n + i.quantity, 0);
                const href = `/admin/pos/sales/${s.order_number}`;
                return (
                  <PreviewRow key={s.id} param="sale" id={s.id} className="hover:bg-surface/50">
                    <td className="px-4 py-2.5"><Link href={href} className="font-semibold text-brand-700">{s.order_number}</Link>
                      {s.channel !== "pos" && <Badge tone={channelMeta(s.channel).tone} className="ml-2">{channelMeta(s.channel).label}</Badge>}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-sm">{formatDateTimeFull(s.created_at)}</td>
                    <td className="px-4 py-2.5 group-data-[preview]:hidden">{s.customer_name ?? "Walk-in customer"}</td>
                    <td className="px-4 py-2.5 text-sm group-data-[preview]:hidden">{units} item{units === 1 ? "" : "s"}</td>
                    <td className="px-4 py-2.5 text-sm group-data-[preview]:hidden">{methods.join(" + ") || "-"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums">{kes(s.total_amount)}</td>
                    <td className="px-4 py-2.5"><PaymentBadge status={s.payment_status} /></td>
                    <td className="px-4 py-2.5"><span className="flex items-center justify-end gap-1"><PreviewButton param="sale" id={s.id} label={`Preview ${s.order_number}`} />
                      <Link href={href} aria-label={`View sale ${s.order_number}`} className="inline-grid size-8 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-brand-700"><ChevronRight className="size-5" /></Link></span></td>
                  </PreviewRow>
                );
              })}
              {!sales.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-ink-muted">{backQuery.size ? "No sales match these filters." : "No POS sales yet."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={count ?? 0} noun="sales" /></div>
      </Card>
      <OrderPreview sale />
    </div></PreviewSpace>
  );
}
