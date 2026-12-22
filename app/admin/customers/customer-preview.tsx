"use client";

import Link from "next/link";
import { CalendarDays, Mail, Receipt, ShoppingBag } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui";
import { PreviewDrawer, PreviewFacts, usePreviewData } from "@/components/admin/preview";
import { createClient } from "@/lib/supabase/client";
import { formatDate, kes } from "@/lib/format";
import { CustomerLine } from "../orders/order-preview";

type Preview = {
  id: string; full_name: string | null; phone: string | null; email: string | null; created_at: string; business: string | null;
  orders: { id: string; order_number: string; status: string; total_amount: number; created_at: string }[];
};

async function load(id: string): Promise<Preview | null> {
  const supabase = createClient();
  const [{ data: c }, { data: orders }, { data: biz }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, email, created_at").eq("id", id).maybeSingle(),
    supabase.from("orders").select("id, order_number, status, total_amount, created_at").eq("customer_id", id).eq("is_test", false).order("created_at", { ascending: false }),
    supabase.from("wholesale_accounts").select("business_name").eq("profile_id", id).maybeSingle(),
  ]);
  return c ? { ...c, business: biz?.business_name ?? null, orders: (orders ?? []).map((o) => ({ ...o, total_amount: Number(o.total_amount) })) } : null;
}

/** The customer preview drawer beside the Customers list (desktop, `?customer=`): contact, totals and the latest orders. */
export function CustomerPreview() {
  const { current, close, data: c, failed } = usePreviewData<Preview>("customer", load);
  if (!current) return null;
  const valid = c?.orders.filter((o) => o.status !== "cancelled") ?? [];
  const spend = valid.reduce((s, o) => s + o.total_amount, 0);
  const name = c?.business ?? c?.full_name ?? "Customer";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  return (
    <PreviewDrawer label={c ? `Customer ${name}` : "Customer preview"} title={name} close={close} loading={!c} failed={failed}
      fullHref={`/admin/customers/${current}`} fullLabel="View full profile"
      badges={c && <>{c.business ? <Badge tone="info">Wholesale</Badge> : <Badge tone="brand">Retail customer</Badge>}<span>Joined {formatDate(c.created_at)}</span></>}>
      {c && (
        <>
          <div className="flex items-center gap-3 rounded-2xl border border-line p-3"><CustomerLine initials={initials} name={c.full_name} phone={c.phone} /></div>
          <PreviewFacts>
            {c.email && <><dt><Mail className="size-4" aria-hidden /> Email</dt><dd className="break-all"><a href={`mailto:${c.email}`} className="hover:text-brand-700">{c.email}</a></dd></>}
            <dt><ShoppingBag className="size-4" aria-hidden /> Orders</dt><dd>{valid.length}</dd>
            <dt><Receipt className="size-4" aria-hidden /> Total spend</dt><dd className="!font-bold">{kes(spend)}</dd>
            <dt><CalendarDays className="size-4" aria-hidden /> Last purchase</dt><dd>{valid[0] ? formatDate(valid[0].created_at) : "-"}</dd>
          </PreviewFacts>
          <div>
            <h3 className="mb-2 font-bold">Latest orders</h3>
            {c.orders.length ? (
              <ul className="divide-y divide-line">
                {c.orders.slice(0, 6).map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-700">
                      <span><span className="font-semibold">{o.order_number}</span> <span className="text-ink-muted">· {formatDate(o.created_at)}</span></span>
                      <span className="flex items-center gap-2"><StatusBadge status={o.status} /><span className="font-semibold tabular-nums">{kes(o.total_amount)}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-muted">No orders yet.</p>}
          </div>
        </>
      )}
    </PreviewDrawer>
  );
}
