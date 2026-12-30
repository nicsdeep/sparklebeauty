import { Suspense } from "react";
import { LiveRefresh } from "@/components/live-refresh";
import { GridColumns } from "@/components/shop/grid-columns";
import { ShopHeader } from "@/components/shop/header";
import { ShopFooter } from "@/components/shop/footer";
import { StoreProvider } from "@/components/store-provider";
import { CartProvider } from "@/lib/cart";
import { getProfile } from "@/lib/auth";
import { getStoreSettings } from "@/lib/store";
import { getAnnouncements, resolveAnnouncement } from "@/lib/announcements";
import { WhatsAppChat } from "@/components/shop/whatsapp-chat";
import { ShopTrail } from "@/components/shop/shop-back-link";
import { AskSparkle } from "@/components/shop/ask-sparkle";
import { SparkleAiProvider } from "@/components/shop/sparkle-ai";
import { aiAssistantReady } from "@/lib/ai";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const [profile, store, announcements, askOn] = await Promise.all([getProfile(), getStoreSettings(), getAnnouncements(), aiAssistantReady()]);
  const messages = announcements.filter((a) => a.is_active).map((a) => ({
    id: a.id, icon: a.icon, href: a.href,
    text: resolveAnnouncement(a.text, store.free_delivery_threshold),
    mobileText: resolveAnnouncement(a.mobile_text || a.text, store.free_delivery_threshold),
  }));
  return (
    <StoreProvider settings={store}>
      <CartProvider>
      <SparkleAiProvider on={askOn}>
        <Suspense>
          <ShopHeader announcements={messages} userName={profile?.full_name ?? null} isStaff={!!profile && profile.role !== "customer"} />
        </Suspense>
        <LiveRefresh />
        <GridColumns />
        <ShopTrail />
        {/* A white page (Nicholas, 2026-12-30): the product photos carry the pink. */}
        <main className="shop-container pb-8 pt-4 md:pb-10 md:pt-6">{children}</main>
        <ShopFooter store={store} />
        <WhatsAppChat number={store.whatsapp_number} storeName={store.name} />
        {askOn && <AskSparkle />}
      </SparkleAiProvider>
      </CartProvider>
    </StoreProvider>
  );
}
