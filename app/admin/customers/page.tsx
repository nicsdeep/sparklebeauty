import Link from "next/link";
import { LiveSearch } from "@/components/live-search";
import { Pagination } from "@/components/admin/list-controls";
import { UserPlus, Users } from "lucide-react";
import { Badge, ButtonLink, Card, PageHeader, cx } from "@/components/ui";
import { DESKTOP_TABLE, PhoneRow, PhoneRows, ViewTabs } from "@/components/admin/rows";
import { PreviewButton, PreviewRow, PreviewSpace } from "@/components/admin/preview";
import { CustomerPreview } from "./customer-preview";
import { can } from "@/lib/auth";
import { listCustomers } from "@/lib/customers";
import { formatDate, kes } from "@/lib/format";
import { pageParams } from "@/lib/pagination";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; page?: string; size?: string }> }) {
  const canAdd = (await can("customers.lookup")) || (await can("customers.manage"));
  const sp = await searchParams;
  const q = sp.q?.toLowerCase().trim();
  const customers = (await listCustomers())
    .filter((c) => !q || `${c.full_name} ${c.phone} ${c.email} ${c.business ?? ""}`.toLowerCase().includes(q))
    .filter((c) => !sp.type || (sp.type === "wholesale" ? c.business : !c.business))
    .sort((a, b) => b.spend - a.spend);
  const { page, size, from } = pageParams(sp);

  // A view keeps the search and replaces the customer type.
  const viewHref = (type: string) => {
    const next = new URLSearchParams();
    if (sp.q) next.set("q", sp.q);
    if (type) next.set("type", type);
    return `/admin/customers${next.size ? `?${next}` : ""}`;
  };
  const shown = customers.slice(from, from + size);
  const empty = <p className="px-5 py-8 text-center text-ink-muted">No customers match.</p>;

  return (
    <PreviewSpace param="customer"><div className="space-y-4 lg:space-y-5">
      <PageHeader icon={Users} title="Customers" subtitle={`${customers.length.toLocaleString()} customers · Contact details and purchase history`}
        action={canAdd && <ButtonLink href="/admin/customers/new" className="h-11 flex-1 sm:flex-none"><UserPlus className="size-4" /> New Customer</ButtonLink>} />
      <LiveSearch placeholder="Search name, phone or email" className="w-full lg:max-w-md" />
      <ViewTabs label="Customer views" current={sp.type ?? ""} tabs={[
        { key: "", label: "All", href: viewHref("") },
        { key: "retail", label: "Retail", href: viewHref("retail") },
        { key: "wholesale", label: "Wholesale", href: viewHref("wholesale") },
      ]} />

      <PhoneRows empty={!customers.length && <Card>{empty}</Card>}>
        {shown.map((c) => (
          <PhoneRow key={c.id} href={`/admin/customers/${c.id}`} title={c.business ?? c.full_name}
            meta={<>{c.business ? `${c.full_name} · ` : ""}{c.phone}</>}
            right={<><span className="block font-semibold tabular-nums">{kes(c.spend)}</span><span className="block text-xs text-ink-muted">{c.orders} order{c.orders === 1 ? "" : "s"}</span></>}>
            {c.business && <Badge tone="info">Wholesale</Badge>}
            <span className="text-xs text-ink-muted">{c.lastPurchase ? `Last purchase ${formatDate(c.lastPurchase)}` : `Joined ${formatDate(c.created_at)}`}</span>
          </PhoneRow>
        ))}
      </PhoneRows>

      <Card>
        <div className={cx("overflow-x-auto", DESKTOP_TABLE)}>
          <table className="w-full text-left text-[15px]">
            <thead className="whitespace-nowrap border-b border-line bg-surface text-[13px] text-ink-muted"><tr>
              <th className="px-4 py-3 font-medium">Customer</th><th className="px-3 py-3 font-medium">Phone</th><th className="px-3 py-3 font-medium group-data-[preview]:hidden">Email</th>
              <th className="px-3 py-3 text-right font-medium">Orders</th><th className="px-3 py-3 text-right font-medium">Total spend</th>
              <th className="px-3 py-3 font-medium group-data-[preview]:hidden">Last purchase</th><th className="px-4 py-3" /></tr></thead>
            <tbody className="divide-y divide-line">
              {shown.map((c) => (
                <PreviewRow key={c.id} param="customer" id={c.id} className="hover:bg-surface/50">
                  <td className="px-4 py-2.5"><Link href={`/admin/customers/${c.id}`} className="font-semibold text-brand-700">{c.business ?? c.full_name}</Link>
                    <span className="block text-xs text-ink-muted">{c.business ? <>{c.full_name} · <Badge tone="info">Wholesale</Badge></> : `Joined ${formatDate(c.created_at)}`}</span></td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium"><a href={`tel:${c.phone?.replace(/\s/g, "")}`}>{c.phone}</a></td>
                  <td className="px-3 py-2.5 group-data-[preview]:hidden"><a href={`mailto:${c.email}`} className="hover:text-brand-700">{c.email}</a></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{c.orders}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{kes(c.spend)}</td>
                  <td className="px-3 py-2.5 group-data-[preview]:hidden">{c.lastPurchase ? formatDate(c.lastPurchase) : "-"}</td>
                  <td className="px-4 py-2.5 text-right"><PreviewButton param="customer" id={c.id} label={`Preview ${c.business ?? c.full_name}`} /></td>
                </PreviewRow>
              ))}
            </tbody>
          </table>
          {!customers.length && empty}
        </div>
        {!!customers.length && <div className="px-3 py-3 sm:px-4 lg:border-t lg:border-line"><Pagination page={page} size={size} total={customers.length} noun="customers" /></div>}
      </Card>
      <CustomerPreview />
    </div></PreviewSpace>
  );
}
