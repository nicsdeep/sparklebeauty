import { Settings } from "lucide-react";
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

export const metadata = { title: "Settings" };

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
      <PageHeader icon={Settings} title="Settings" subtitle={isAdmin ? "Shop details, phone numbers, delivery pricing, and work users." : "Shop details and price lists. Ask an admin to make changes."} />

      <StoreSettingsForm settings={store} canEdit={isAdmin} />

      {isAdmin && <AnnouncementsForm items={announcements} />}

      {isAdmin && <HeroForm banner={hero} />}

      {isAdmin && <StaffUsers users={users} currentUserId={profile.id} />}

      <CollapsibleCard title="Price lists" subtitle="Retail and wholesale price rules.">
        <ul className="divide-y divide-line">
          {(tiers ?? []).map((t) => (
            <li key={t.code} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 px-4 py-3 text-[15px] sm:px-5"><span className="font-semibold">{t.name}</span>
              <span className="text-ink-muted">{t.is_wholesale ? `Automatic at ${t.min_order_quantity}+ units of a product, and always for wholesale customers` : "Standard shelf price"}</span></li>
          ))}
        </ul>
      </CollapsibleCard>
    </div>
  );
}
