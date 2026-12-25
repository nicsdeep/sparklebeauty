import { Settings, Tag } from "lucide-react";
import { CollapsibleCard, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/store";
import { StoreSettingsForm } from "./store-form";
import { StaffUsers, type StaffUser } from "./staff-users";
import { HeroForm } from "./hero-form";
import { getHeroBanner } from "@/lib/hero";
import { getAnnouncements } from "@/lib/announcements";
import { AnnouncementsForm } from "./announcements-form";
import { Shortcuts, type Shortcut } from "./shortcuts";

export const metadata = { title: "Settings" };

const SHORTCUTS: Shortcut[] = [
  { id: "shop", title: "Shop Details", note: "Name, address, hours" },
  { id: "users", title: "Work Users", note: "Staff and admin access" },
  { id: "delivery", title: "Delivery", note: "Fees and free areas" },
  { id: "tax", title: "Tax and KRA", note: "KRA PIN and VAT" },
  { id: "prices", title: "Price Lists", note: "Retail and wholesale" },
  { id: "channels", title: "Channels and Links", note: "Maps and social" },
];

export default async function SettingsPage() {
  const profile = await requireStaff();
  const isAdmin = profile.role === "admin";
  const supabase = await createClient();
  const [store, hero, announcements, { data: tiers }, users] = await Promise.all([
    getStoreSettings(),
    getHeroBanner(),
    getAnnouncements(),
    supabase.from("pricing_tiers").select("name, code, min_order_quantity, is_wholesale"),
    // Includes sign-in status, so it's admin-only (admin_list_users checks the caller).
    isAdmin ? supabase.rpc("admin_list_users").then((r) => (r.data ?? []) as StaffUser[]) : Promise.resolve([] as StaffUser[]),
  ]);

  return (
    <div className="space-y-4 lg:space-y-5">
      <div>
        <PageHeader icon={Settings} title="Settings" subtitle={isAdmin ? "Manage your shop details, users, delivery, taxes and more." : "Shop details and price lists. Ask an admin to make changes."} />
        <Shortcuts items={SHORTCUTS.filter((s) => isAdmin || s.id !== "users")} />
      </div>

      {/* Two columns on desktops: the shop's own settings (one form, one Save) beside users, prices and the storefront.
          Below that the columns dissolve into one list, ordered: shop sections, Work Users, Save Settings, the rest. */}
      <div className="flex flex-col gap-3 xl:grid xl:grid-cols-2 xl:items-start xl:gap-5">
        <div className="contents min-w-0 xl:block xl:space-y-3">
          <StoreSettingsForm settings={store} canEdit={isAdmin} />
        </div>

        <div className="contents min-w-0 xl:block xl:space-y-3">
          {isAdmin && <div className="min-w-0 max-xl:order-2"><StaffUsers users={users} currentUserId={profile.id} /></div>}
          <div className="min-w-0 space-y-3 max-xl:order-4">

          <CollapsibleCard id="prices" icon={Tag} title="Price Lists" subtitle="Retail and wholesale price rules.">
            <ul className="divide-y divide-line">
              {(tiers ?? []).map((t) => (
                <li key={t.code} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 px-4 py-3 text-[15px] sm:px-5"><span className="font-semibold">{t.name}</span>
                  <span className="text-ink-muted">{t.is_wholesale ? `Automatic at ${t.min_order_quantity}+ units of a product, and always for wholesale customers` : "Standard shelf price"}</span></li>
              ))}
            </ul>
            <p className="border-t border-line px-4 py-3 text-sm text-ink-muted sm:px-5">Each product&apos;s own retail and wholesale prices are set on the product.</p>
          </CollapsibleCard>

          {isAdmin && (
            <>
              <h2 className="px-1 pt-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">Storefront</h2>
              <AnnouncementsForm items={announcements} />
              <HeroForm banner={hero} />
            </>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
