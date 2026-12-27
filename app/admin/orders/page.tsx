import Link from "next/link";
import { CheckCircle2, ChevronRight, Clock3, Layers, Monitor, Package, Plus, RotateCcw, ShoppingBag, Store } from "lucide-react";
import { LiveSearch } from "@/components/live-search";
import { Pagination } from "@/components/admin/list-controls";
import { PeriodPicker } from "@/components/admin/period-picker";
import { Badge, Card, EmptyState, PaymentMark, StatusBadge, buttonClass, cx } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, kes, channelMeta } from "@/lib/format";
import { pageParams } from "@/lib/pagination";
import { readOptionalPeriod } from "@/lib/period";
import { OrdersFilters } from "./orders-filters";
import { PreviewButton, PreviewRow, PreviewSpace } from "@/components/admin/preview";
import { OrderPreview } from "./order-preview";
import { ORDER_TABS } from "./tabs";

export const metadata = { title: "Orders" };

const CHANNELS = [
  { id: "", label: "All Channels", Icon: null },
  { id: "online", label: "Online", Icon: Monitor },
  { id: "pos", label: "POS", Icon: Store },
  { id: "wholesale", label: "Wholesale", Icon: Layers },
] as const;

const CARDS = [
  { tab: "all", label: "All Orders", note: "In this view", Icon: ShoppingBag, tone: "bg-brand-50 text-brand-600" },
  { tab: "new", label: "New", note: "Need processing", Icon: Clock3, tone: "bg-amber-bg text-amber-fg" },
  { tab: "progress", label: "In Progress", note: "Being prepared", Icon: Package, tone: "bg-info-bg text-info-fg" },
  { tab: "completed", label: "Completed", note: "Fulfilled", Icon: CheckCircle2, tone: "bg-mint-bg text-mint-fg" },
] as const;

type Row = {
  id: string; order_number: string; customer_name: string | null; customer_phone: string | null; channel: string; status: string;
  payment_status: string; total_amount: number; created_at: string; tier: unknown; order_items: { quantity: number }[];
};

type Search = { tab?: string; channel?: string; q?: string; page?: string; size?: string; period?: string; from?: string; to?: string; order?: string };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = ORDER_TABS.find((t) => t.id === sp.tab) ?? ORDER_TABS[0];
  const channel = CHANNELS.some((c) => c.id && c.id === sp.channel) ? sp.channel! : "";
  const period = readOptionalPeriod(sp);
  const { page, size, from, to } = pageParams(sp);
  const supabase = await createClient();

  // Search: order number, customer name, phone (spaces and the 0 / 254 prefix ignored) and M-Pesa code.
  const term = (sp.q ?? "").replace(/[%,()\\]/g, "").trim();
  const digits = term.replace(/\D/g, "").replace(/^(254|0)/, "");
  const [{ data: paidWith }] = await Promise.all([
    /^[A-Za-z0-9]{4,}$/.test(term)
      ? supabase.from("payments").select("order_id").ilike("provider_reference", `%${term}%`).limit(50)
      : Promise.resolve({ data: [] as { order_id: string }[] }),
  ]);
  const search = term && [
    `order_number.ilike.%${term}%`,
    `customer_name.ilike.%${term}%`,
    ...(digits.length >= 4 && /^[\d\s+]+$/.test(term) ? [`customer_phone.imatch.${digits.split("").join("\\s?")}`] : []),
    ...((paidWith ?? []).length ? [`id.in.(${[...new Set(paidWith!.map((p) => p.order_id))].join(",")})`] : []),
  ].join(",");

  // Every count and the list share the same channel, dates and search; the cards split by status.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scoped = (q: any) => {
    q = q.eq("is_test", false);
    if (channel) q = q.eq("channel", channel);
    if (period) q = q.gte("created_at", period.from).lt("created_at", period.to);
    if (search) q = q.or(search);
    return q;
  };
  const count = (statuses: readonly string[] | null) => {
    const q = scoped(supabase.from("orders").select("id", { count: "exact", head: true }));
    return statuses ? q.in("status", statuses) : q;
  };
  let list = scoped(supabase.from("orders")
    .select("id, order_number, customer_name, customer_phone, channel, status, payment_status, total_amount, created_at, tier:pricing_tiers(code), order_items(quantity)", { count: "exact" }))
    .order("created_at", { ascending: false }).order("id").range(from, to);
  if (tab.statuses) list = list.in("status", tab.statuses);
  const [{ data, count: total }, ...counts] = await Promise.all([list, ...CARDS.map((c) => count(ORDER_TABS.find((t) => t.id === c.tab)!.statuses))]);
  const orders = data as Row[] | null;
  const tally = Object.fromEntries(CARDS.map((c, i) => [c.tab, (counts[i] as { count: number | null }).count ?? 0]));

  const link = (patch: Partial<Search>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, page: undefined, order: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/admin/orders${p.toString() ? `?${p}` : ""}`;
  };
  const filtered = tab.id !== "all" || !!channel || !!period || !!term;
  const items = (o: { order_items: { quantity: number }[] }) => o.order_items.reduce((s, i) => s + i.quantity, 0);
  const wholesaleTier = (o: { tier: unknown }) => (o.tier as { code: string } | null)?.code === "wholesale";

  return (
    <PreviewSpace param="order"><div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight lg:text-3xl">Orders</h1>
          <p className="mt-0.5 text-sm text-ink-muted lg:text-[15px]">Online orders and in-store sales in one list.</p>
        </div>
        <Link href="/admin/pos" className={cx(buttonClass({ size: "sm" }), "shrink-0")}><Plus className="size-4" aria-hidden /> Create Order</Link>
      </div>

      {/* Status at a glance; each card is also the status filter. */}
      <div className="grid grid-cols-4 gap-2 lg:gap-4">
        {CARDS.map(({ tab: id, label, note, Icon, tone }) => {
          const on = tab.id === id;
          return (
            <Link key={id} href={link({ tab: id === "all" ? undefined : id })} aria-current={on ? "true" : undefined} scroll={false}
              className={cx("flex min-w-0 flex-col items-center gap-1 rounded-2xl border bg-white px-1 py-2.5 text-center transition hover:border-brand-200 lg:flex-row lg:items-start lg:gap-4 lg:p-4 lg:text-left",
                on ? "border-brand-300 bg-brand-50/50" : "border-line")}>
              <span className={cx("grid size-8 shrink-0 place-items-center rounded-xl lg:size-12 lg:rounded-2xl", tone)}><Icon className="size-[18px] lg:size-6" strokeWidth={1.7} /></span>
              <span className="min-w-0">
                <span className="hidden text-sm font-medium text-ink-muted lg:block">{label}</span>
                <span className="block text-lg font-extrabold leading-tight lg:text-[1.6rem]">{tally[id]}</span>
                <span className="block truncate text-[11px] text-ink-muted lg:hidden">{label}</span>
                <span className="hidden text-sm text-ink-muted lg:block">{note}</span>
              </span>
            </Link>
          );
        })}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          {/* Channel chips scroll sideways on a narrow phone rather than wrapping. */}
          <div className="-mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0">
            {CHANNELS.map(({ id, label, Icon }) => (
              <Link key={id} href={link({ channel: id || undefined })} scroll={false} aria-current={channel === id ? "true" : undefined}
                className={cx("flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                  channel === id ? "bg-brand-600 text-white" : "border border-line bg-white hover:border-brand-200")}>
                {Icon && <Icon className="size-4" strokeWidth={1.8} aria-hidden />}{label}
              </Link>
            ))}
          </div>
          <PeriodPicker className="hidden shrink-0 lg:block" allLabel="All dates"
            period={period && { key: period.key, label: period.label, fromDay: period.fromDay, toDay: period.toDay }} />
        </div>
        <div className="flex items-center gap-2">
          <LiveSearch placeholder="Search orders, phone or M-Pesa code" className="min-w-0 flex-1" />
          <OrdersFilters tab={tab.id} channel={channel} period={period && { key: period.key, fromDay: period.fromDay, toDay: period.toDay }} />
          {filtered && (
            <Link href="/admin/orders" scroll={false} className="hidden shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2 text-sm font-semibold hover:border-brand-200 lg:flex">
              <RotateCcw className="size-4" aria-hidden /> Reset</Link>
          )}
        </div>
      </div>

      <Card>
        {orders?.length ? (
          <>
            {/* Phones and tablets: short rows, each opening the order. */}
            <ul className="divide-y divide-line lg:hidden">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-3.5 py-3 hover:bg-surface/60">
                    <span className="w-[5.25rem] shrink-0">
                      <span className="block font-bold text-brand-700">{o.order_number}</span>
                      <span className="block text-xs text-ink-muted">{formatDateTime(o.created_at)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium leading-snug">{o.customer_name || "Walk-in customer"}</span>
                      <Badge tone={channelMeta(o.channel).tone} className="mt-1 px-2 text-[11px]">{channelMeta(o.channel).label}</Badge>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="whitespace-nowrap font-bold">{kes(o.total_amount)}</span>
                      <StatusBadge status={o.status} />
                      <PaymentMark status={o.payment_status} className="text-xs [&>svg]:size-3.5" />
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Desktop: the table. A row (or the eye) opens a preview beside the list; the number opens the full order. */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-[15px]">
                <thead className="bg-surface text-sm text-ink-muted"><tr>
                  <th className="px-5 py-3 font-medium">Number</th><th className="px-3 py-3 font-medium">Customer</th><th className="px-3 py-3 font-medium group-data-[preview]:max-2xl:hidden">Channel</th>
                  <th className="px-3 py-3 text-center font-medium group-data-[preview]:hidden">Items</th><th className="px-3 py-3 text-right font-medium">Amount</th>
                  <th className="px-3 py-3 font-medium">Order</th><th className="px-3 py-3 font-medium">Payment</th><th className="px-3 py-3 font-medium group-data-[preview]:hidden">Date and Time</th>
                  <th className="px-4 py-3 text-right font-medium"><span className="group-data-[preview]:max-2xl:sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <PreviewRow key={o.id} param="order" id={o.id} className="border-b border-line last:border-0 hover:bg-surface/60">
                      <td className="whitespace-nowrap px-5 py-3"><Link href={`/admin/orders/${o.id}`} className="font-bold text-brand-700 hover:underline">{o.order_number}</Link></td>
                      <td className="px-3 py-3">
                        <span className="block max-w-[11rem] truncate font-medium group-data-[preview]:max-2xl:max-w-[8rem] 2xl:max-w-[14rem]">{o.customer_name || "Walk-in customer"}</span>
                        {o.customer_phone && <span className="block text-sm text-ink-muted">{o.customer_phone}</span>}
                      </td>
                      <td className="px-3 py-3 group-data-[preview]:max-2xl:hidden"><div className="flex gap-1">
                        <Badge tone={channelMeta(o.channel).tone}>{channelMeta(o.channel).label}</Badge>
                        {wholesaleTier(o) && o.channel !== "wholesale" && <Badge tone="info">Wholesale</Badge>}</div></td>
                      <td className="px-3 py-3 text-center group-data-[preview]:hidden">{items(o)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-bold">{kes(o.total_amount)}</td>
                      <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                      <td className="px-3 py-3"><PaymentMark status={o.payment_status} /></td>
                      <td className="whitespace-nowrap px-3 py-3 text-sm text-ink-muted group-data-[preview]:hidden">{formatDateTime(o.created_at)}</td>
                      <td className="px-4 py-3"><div className="flex items-center justify-end gap-1">
                        <PreviewButton param="order" id={o.id} label={`Preview ${o.order_number}`} />
                        <Link href={`/admin/orders/${o.id}`} aria-label={`Open ${o.order_number}`} className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><ChevronRight className="size-5" /></Link>
                      </div></td>
                    </PreviewRow>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="p-5"><EmptyState title="No orders match">{filtered && (
            <><p>Try another status, channel, date or search.</p>
              <Link href="/admin/orders" className={cx(buttonClass({ variant: "secondary", size: "sm" }), "mt-3")}>Clear filters</Link></>)}</EmptyState></div>
        )}
        {!!total && <div className="border-t border-line px-3.5 py-3 lg:px-5"><Pagination page={page} size={size} total={total} noun="orders" /></div>}
      </Card>

      <OrderPreview />
    </div></PreviewSpace>
  );
}
