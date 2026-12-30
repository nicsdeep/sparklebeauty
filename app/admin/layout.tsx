import { AdminShell, type AdminAlert } from "@/components/admin/shell";
import { getPermissions, requireStaff } from "@/lib/auth";
import { roleLabel } from "@/lib/team";
import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/store";
import { telHref, whatsappHref } from "@/lib/store-types";

export const metadata = { title: { default: "Admin", template: "%s · Sparkle Admin" } };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireStaff();
  const [supabase, perms] = await Promise.all([createClient(), getPermissions()]);
  const [{ count: newOrders }, { data: stockCounts }, store, { count: unmatched }] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending").eq("is_test", false),
    supabase.rpc("admin_stock_alert_counts").single<{ out_of_stock: number; low_stock: number }>(),
    getStoreSettings(),
    supabase.from("payment_transactions").select("id", { count: "exact", head: true }).eq("status", "unmatched"),
  ]);
  const out = stockCounts?.out_of_stock ?? 0;
  const low = stockCounts?.low_stock ?? 0;

  // The bell lists what needs this person's attention (only what their role works on);
  // each line links to the list that resolves it.
  const alerts: AdminAlert[] = [
    ...(newOrders && perms["orders.view"] ? [{ text: `${plural(newOrders, "new order", "new orders")} waiting`, href: "/admin/orders?tab=new", tone: "brand" as const }] : []),
    ...(unmatched && perms["payments.view"] ? [{ text: `${plural(unmatched, "M-Pesa payment needs", "M-Pesa payments need")} matching`, href: "/admin/payments?tab=attention", tone: "rose" as const }] : []),
    ...(out && perms["inventory.view"] ? [{ text: `${plural(out, "item is", "items are")} out of stock`, href: "/admin/inventory?filter=low", tone: "rose" as const }] : []),
    ...(low && perms["inventory.view"] ? [{ text: `${plural(low, "item is", "items are")} running low`, href: "/admin/inventory?filter=low", tone: "amber" as const }] : []),
  ];
  const wa = store.whatsapp_number;
  const support = wa ? whatsappHref(wa, "Hi, I need help with the Sparkle admin.") : store.phones[0] ? telHref(store.phones[0].number) : null;

  return (
    <AdminShell user={{ name: profile.full_name || "Sparkle team", role: roleLabel(profile.role) }} perms={perms} newOrders={perms["orders.view"] ? newOrders ?? 0 : 0}
      lowStock={perms["inventory.view"] ? out + low : 0} alerts={alerts} supportHref={support} developerSupport={!!perms["settings.users"]}>
      {children}
    </AdminShell>
  );
}
