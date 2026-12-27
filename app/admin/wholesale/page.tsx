import Link from "next/link";
import { Banknote, Briefcase, Tag, Users } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatusBadge, buttonClass, cx } from "@/components/ui";
import { Stat, StatGrid } from "@/components/admin/charts";
import { DESKTOP_TABLE, PhoneRow, PhoneRows } from "@/components/admin/rows";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, kes } from "@/lib/format";

export const metadata = { title: "Wholesale" };

export default async function WholesalePage() {
  const supabase = await createClient();
  const [{ data: accounts }, { data: tier }, { data: orders }] = await Promise.all([
    supabase.from("wholesale_accounts").select("profile_id, business_name, business_location, created_at, profile:profiles(full_name, phone, email)"),
    supabase.from("pricing_tiers").select("id, min_order_quantity").eq("code", "wholesale").single(),
    supabase.from("orders").select("id, order_number, customer_id, customer_name, status, total_amount, created_at, tier:pricing_tiers!inner(code), order_items(quantity)")
      .eq("tier.code", "wholesale").order("created_at", { ascending: false }),
  ]);
  const byAccount = new Map<string, { orders: number; spend: number; last: string }>();
  for (const o of orders ?? []) {
    if (o.status === "cancelled" || !o.customer_id) continue;
    const s = byAccount.get(o.customer_id) ?? { orders: 0, spend: 0, last: "" };
    s.orders += 1; s.spend += Number(o.total_amount); if (o.created_at > s.last) s.last = o.created_at;
    byAccount.set(o.customer_id, s);
  }
  const revenue = [...byAccount.values()].reduce((s, a) => s + a.spend, 0);

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={Briefcase} title="Wholesale" subtitle="Salons and resellers buying in bulk at wholesale prices."
        action={(await can("pos.sell")) && <Link href="/admin/pos" className={cx(buttonClass(), "flex-1 sm:flex-none")}>New Wholesale Sale</Link>} />
      <StatGrid cols={3}>
        <Stat icon={Users} label="Wholesale accounts" value={String(accounts?.length ?? 0)} />
        <Stat icon={Banknote} iconTone="bg-mint-bg text-mint-fg" label="Wholesale revenue" value={kes(revenue)} note="All time" />
        <div className="max-lg:col-span-2"><Stat icon={Tag} iconTone="bg-info-bg text-info-fg" label="Pricing rule" value={`${tier?.min_order_quantity ?? 10}+ units`} note="Wholesale price per product at this quantity; wholesale accounts always" /></div>
      </StatGrid>

      <h2 className="text-base font-semibold lg:hidden">Accounts</h2>
      <PhoneRows>
        {(accounts ?? []).map((a) => {
          const p = a.profile as unknown as { full_name: string; phone: string; email: string };
          const st = byAccount.get(a.profile_id);
          return (
            <PhoneRow key={a.profile_id} href={`/admin/customers/${a.profile_id}`} title={a.business_name} meta={<>{p.full_name} · {p.phone}</>}
              right={<><span className="block font-semibold tabular-nums">{kes(st?.spend ?? 0)}</span><span className="block text-xs text-ink-muted">{st?.orders ?? 0} order{st?.orders === 1 ? "" : "s"}</span></>}>
              <span className="text-xs text-ink-muted">{a.business_location}{st?.last ? ` · Last order ${formatDate(st.last)}` : ""}</span>
            </PhoneRow>
          );
        })}
      </PhoneRows>
      <Card className={DESKTOP_TABLE}>
        <CardHeader title="Accounts" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted"><tr>
              <th className="px-4 py-3 font-medium">Business</th><th className="px-3 py-3 font-medium">Contact</th><th className="px-3 py-3 font-medium">Phone</th>
              <th className="px-3 py-3 text-right font-medium">Orders</th><th className="px-3 py-3 text-right font-medium">Total spend</th><th className="px-4 py-3 font-medium">Last order</th></tr></thead>
            <tbody className="divide-y divide-line">
              {(accounts ?? []).map((a) => {
                const p = a.profile as unknown as { full_name: string; phone: string; email: string };
                const st = byAccount.get(a.profile_id);
                return (
                  <tr key={a.profile_id} className="hover:bg-surface/50">
                    <td className="px-4 py-2.5"><Link href={`/admin/customers/${a.profile_id}`} className="font-semibold text-brand-700">{a.business_name}</Link><span className="block text-xs text-ink-muted">{a.business_location}</span></td>
                    <td className="px-3 py-2.5">{p.full_name}<span className="block text-xs text-ink-muted">{p.email}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium">{p.phone}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{st?.orders ?? 0}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{kes(st?.spend ?? 0)}</td>
                    <td className="px-4 py-2.5">{st?.last ? formatDate(st.last) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <CardHeader title="Wholesale orders" />
        <ul className="divide-y divide-line">
          {(orders ?? []).map((o) => (
            <li key={o.id}>
              <Link href={`/admin/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-[15px] hover:bg-surface/50 sm:px-5">
                <span className="min-w-0"><span className="font-semibold text-brand-700">{o.order_number}</span> <span className="text-sm text-ink-muted">· {o.customer_name} · {formatDate(o.created_at)}</span></span>
                <span className="flex items-center gap-2"><Badge tone="info">{o.order_items.reduce((n: number, i: { quantity: number }) => n + i.quantity, 0)} items</Badge><StatusBadge status={o.status} /><strong className="tabular-nums">{kes(o.total_amount)}</strong></span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
