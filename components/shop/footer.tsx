import Link from "next/link";
import { Banknote, Clock, MapPin } from "lucide-react";
import { Logo } from "@/components/logo";
import { whatsappHref, type StoreSettings } from "@/lib/store-types";
import { SocialIcon, WhatsAppLogo, type Social } from "@/components/shop/social-icons";

// The shop footer (Nicholas, 2026-12-31): one colour only. Charcoal grey, the logo in white, white
// headings, light grey text, hairline dividers, payment marks in outline. No pink, no gradients,
// no boxes; the rest of the shop keeps Sparkle's colours. Five columns on a computer (who we are,
// shop, help, policies, visit or call); tablets and phones stack the same five in the same order.

const COLUMNS = [
  { title: "Shop", links: [
    { label: "Hair and Wigs", href: "/shop?category=hair" },
    { label: "Cosmetics", href: "/shop?category=cosmetics" },
    { label: "Skincare", href: "/shop?category=skincare" },
    { label: "Perfumes", href: "/shop?category=perfumes" },
    { label: "Health and Wellness", href: "/shop?category=health-wellness" },
  ] },
  { title: "Help", links: [
    { label: "Track Order", href: "/account#orders" },
    { label: "Delivery", href: "/delivery" },
    { label: "Returns and Refunds", href: "/returns" },
    { label: "FAQs", href: "/faqs" },
    { label: "Contact Us", href: "/contact" },
  ] },
  { title: "Policies", links: [
    { label: "Shipping Policy", href: "/shipping-policy" },
    { label: "Terms", href: "/terms" },
    { label: "Privacy", href: "/privacy" },
    { label: "Cookies", href: "/cookies" },
  ] },
];

/** "0797 468 963" → "+254 797 468 963" */
function intlPhone(phone: string) {
  const d = phone.replace(/\D/g, "");
  const n = d.startsWith("0") ? d.slice(1) : d.startsWith("254") ? d.slice(3) : d;
  return n.length === 9 ? `+254 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : phone;
}

/** How to pay, as plain outlined marks in the footer's own grey. */
function PaymentMarks() {
  const mark = "flex h-7 items-center gap-1 rounded-md border border-white/20 px-2 text-xs font-bold tracking-wide text-white/75";
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="We accept M-Pesa, Visa, Mastercard and cash">
      <span className={mark}>M-PESA</span>
      <span className={`${mark} italic`}>VISA</span>
      <span className={mark} title="Mastercard">
        <svg viewBox="0 0 30 18" className="h-3.5 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><circle cx="11" cy="9" r="7" /><circle cx="19" cy="9" r="7" /></svg>
      </span>
      <span className={mark}><Banknote className="size-4" aria-hidden /> Cash</span>
    </div>
  );
}

export function ShopFooter({ store }: { store: StoreSettings }) {
  const wa = store.whatsapp_number;
  const socials = ([
    ["instagram", store.instagram_url], ["facebook", store.facebook_url], ["tiktok", store.tiktok_url], ["youtube", store.youtube_url],
  ] as [Social, string | null][]).filter(([, url]) => url);
  const heading = "text-sm font-bold uppercase tracking-[0.08em] text-white lg:text-base";
  const link = "block py-1.5 text-[15px] text-white/75 hover:text-white lg:py-2 lg:text-[17px]";

  return (
    // The bottom padding on phones keeps the last line clear of the bottom menu.
    // On a computer it is a tall closing page of its own, about three quarters of the screen
    // (Nicholas, 2026-12-31: room for what the shop adds later), with the columns kept close together.
    <footer className="bg-charcoal pb-20 text-white md:pb-0 lg:flex lg:min-h-[75vh] lg:flex-col">
      <div className="shop-container flex flex-1 flex-col py-8 lg:py-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-3 lg:mx-auto lg:w-full lg:max-w-6xl lg:grid-cols-[1.5fr_1fr_1fr_1fr_1.5fr] lg:gap-x-8">
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <Logo size="xl" tone="dark" />
            <p className="mt-3 text-[15px] italic text-white/75 lg:text-lg">Beauty for a brighter you.</p>
            {socials.length > 0 && (
              <ul className="mt-3 flex gap-2">
                {socials.map(([kind, url]) => (
                  <li key={kind}>
                    <a href={url!} target="_blank" rel="noopener" aria-label={`Sparkle on ${kind[0].toUpperCase()}${kind.slice(1)}`}
                      className="grid size-11 place-items-center rounded-lg border border-white/20 text-white hover:border-white/50 lg:size-9">
                      <SocialIcon kind={kind} className="size-[18px]" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className={heading}>{col.title}</p>
              <ul className="mt-2 lg:mt-3">
                {col.links.map((l) => <li key={l.href}><Link href={l.href} className={link}>{l.label}</Link></li>)}
              </ul>
            </nav>
          ))}

          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <p className={heading}>Visit or call</p>
            <div className="mt-3 space-y-2.5 text-[15px] text-white/75 lg:space-y-3.5 lg:text-[17px]">
              {wa && (
                <a href={whatsappHref(wa)} target="_blank" rel="noopener" className="flex items-center gap-2.5 text-lg font-bold text-white hover:underline lg:text-2xl">
                  <WhatsAppLogo className="size-5 shrink-0" />{intlPhone(wa)}
                </a>
              )}
              <p className="flex items-start gap-2.5"><MapPin className="mt-0.5 size-[18px] shrink-0 text-white" strokeWidth={1.75} aria-hidden />{store.address}{store.landmark && `, ${store.landmark}`}</p>
              <p className="flex items-start gap-2.5"><Clock className="mt-0.5 size-[18px] shrink-0 text-white" strokeWidth={1.75} aria-hidden />{store.hours}</p>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-white/15 pt-4 text-sm text-white/70 lg:mx-auto lg:mt-auto lg:w-full lg:max-w-6xl lg:pt-6 lg:text-base">
          <p>© {new Date().getFullYear()} Sparkle Beauty and Cosmetics</p>
          {/* Right padding keeps the marks clear of the floating WhatsApp chat button. */}
          <div className="md:pr-16"><PaymentMarks /></div>
        </div>
        <p className="mt-3 text-center text-xs text-white/50">Powered by Nicholas Kyoko</p>
      </div>
    </footer>
  );
}
