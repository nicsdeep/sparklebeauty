import { CreditCard, Settings, Sparkles, Tag, Zap } from "lucide-react";
import { ButtonLink, CollapsibleCard, PageHeader } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/store";
import { StoreSettingsForm } from "./store-form";
import { KeepAwake } from "./keep-awake";
import { AiUsage } from "./ai-usage";
import { AiSettingsForm, type AiSettingsRow } from "./ai-settings";
import { HeroForm } from "./hero-form";
import { getHeroBanner } from "@/lib/hero";
import { getAnnouncements } from "@/lib/announcements";
import { AnnouncementsForm } from "./announcements-form";
import { Shortcuts, type Shortcut } from "./shortcuts";

export const metadata = { title: "Settings" };

const SHORTCUTS: Shortcut[] = [
  { id: "shop", title: "Shop Details", note: "Name, address, hours" },
  { id: "delivery", title: "Delivery", note: "Fees and free areas" },
  { id: "tax", title: "Tax and KRA", note: "KRA PIN and VAT" },
  { id: "prices", title: "Price Lists", note: "Retail and wholesale" },
  { id: "channels", title: "Channels and Links", note: "Maps and social" },
];

export default async function SettingsPage() {
  await requireStaff();
  const canShop = await can("settings.shop");
  const canContent = await can("settings.content");
  const canStudio = await can("products.ai_photo");
  const canMpesa = await can("settings.mpesa");
  const supabase = await createClient();
  const [store, hero, announcements, { data: tiers }, { data: ai }] = await Promise.all([
    getStoreSettings(),
    getHeroBanner(),
    getAnnouncements(),
    supabase.from("pricing_tiers").select("name, code, min_order_quantity, is_wholesale"),
    supabase.from("ai_settings").select("enabled, default_model, complex_model, image_model, monthly_limit_usd, describe_on, studio_on, insights_on, assistant_on").maybeSingle<AiSettingsRow>(),
  ]);

  return (
    <div className="space-y-4 lg:space-y-5">
      <div>
        <PageHeader icon={Settings} title="Settings" subtitle={canShop ? "Manage your shop details, delivery, taxes and more." : "Shop details and price lists. Ask an admin to make changes."}
          action={canMpesa ? <ButtonLink href="/admin/settings/payments" variant="secondary"><CreditCard className="size-4" aria-hidden /> Payment integration</ButtonLink> : undefined} />
        <Shortcuts items={SHORTCUTS} />
      </div>

      {/* Two columns on desktops: the shop's own settings (one form, one Save) beside prices and the storefront.
          Below that the columns dissolve into one list, ordered: shop sections, Save Settings, the rest. */}
      <div className="flex flex-col gap-3 xl:grid xl:grid-cols-2 xl:items-start xl:gap-5">
        <div className="contents min-w-0 xl:block xl:space-y-3">
          <StoreSettingsForm settings={store} canEdit={canShop} />
        </div>

        <div className="contents min-w-0 xl:block xl:space-y-3">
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

          {canShop && (
            <CollapsibleCard id="keep-awake" icon={Zap} title="Keep the site awake" subtitle={store.keep_awake ? "On: the first page opens quickly, even after a quiet spell." : "Off: the first visitor after a quiet spell waits a few seconds."}>
              <KeepAwake on={store.keep_awake} />
            </CollapsibleCard>
          )}

          {(canShop || canStudio) && ai && (
            <CollapsibleCard id="ai" icon={Sparkles} title="AI (OpenAI)" subtitle={ai.enabled ? "On. This month's spending, the limit and the models." : "Off: no AI request is made."}>
              <AiUsage limit={Number(ai.monthly_limit_usd)} />
              {canShop && <AiSettingsForm settings={{ ...ai, monthly_limit_usd: Number(ai.monthly_limit_usd) }} />}
            </CollapsibleCard>
          )}

          {canContent && (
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
