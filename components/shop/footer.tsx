import Link from "next/link";
import { Banknote, Clock, MapPin } from "lucide-react";
import { Logo } from "@/components/logo";
import { mainWhatsapp, whatsappHref, type StoreSettings } from "@/lib/store-types";
import { SocialIcon, WhatsAppLogo, type Social } from "@/components/shop/social-icons";

// Navy footer from Nicholas's design (2026-12-02), cut to what a shopper needs (his ask): who we are,
// how to reach us, the help and legal pages, and how to pay. Shop categories live in the header and
// order tracking in the bottom bar, so they aren't repeated here.

/** Help pages first, then the legal ones; one wrapped line instead of columns. */
const LINKS = [
  { label: "Delivery", href: "/delivery" },
  { label: "Returns & Refunds", href: "/returns" },
  { label: "FAQs", href: "/faqs" },
  { label: "Contact Us", href: "/contact" },
  { label: "Shipping Policy", href: "/shipping-policy" },
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
  { label: "Cookies", href: "/cookies" },
];

/** Same navy as receipts, order pages and checkout. */
const NAVY = "#0F1738";

/** "0797 468 963" → "+254 797 468 963" */
function intlPhone(phone: string) {
  const d = phone.replace(/\D/g, "");
  const n = d.startsWith("0") ? d.slice(1) : d.startsWith("254") ? d.slice(3) : d;
  return n.length === 9 ? `+254 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : phone;
}

function PaymentMarks() {
  const badge = "flex h-7 items-center rounded-md bg-white px-2 text-xs font-extrabold tracking-tight";
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="We accept M-Pesa, Visa, Mastercard and cash">
      <span className={`${badge} text-[#3c9a2e]`}>M<span className="text-[#e4002b]">-</span>PESA</span>
      <span className={`${badge} italic text-[#1a1f71]`}>VISA</span>
      <span className={badge} title="Mastercard"><svg viewBox="0 0 38 24" className="h-4 w-6" aria-hidden><circle cx="14" cy="12" r="8" fill="#eb001b" /><circle cx="24" cy="12" r="8" fill="#f79e1b" fillOpacity=".9" /></svg></span>
      <span className={`${badge} gap-1 font-semibold text-ink`}><Banknote className="size-4" aria-hidden /> Cash</span>
    </div>
  );
}

export function ShopFooter({ store }: { store: StoreSettings }) {
  const wa = mainWhatsapp(store);
  const socials = ([
    ["instagram", store.instagram_url], ["facebook", store.facebook_url], ["tiktok", store.tiktok_url], ["youtube", store.youtube_url],
  ] as [Social, string | null][]).filter(([, url]) => url);

  return (
    <footer style={{ backgroundColor: NAVY }} className="border-t-4 border-brand-500 pb-20 text-white md:pb-0">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-4">
            <Logo size="md" tone="dark" />
            <p className="font-bold italic">Beauty for a <span className="whitespace-nowrap text-brand-500">brighter you.</span></p>
          </div>
          <div className="space-y-2 text-sm text-white/85 md:text-right">
            {wa && (
              <a href={whatsappHref(wa)} target="_blank" rel="noopener" className="inline-flex items-center gap-2 text-lg font-bold text-white hover:text-[#5be28f]">
                <span className="grid size-8 place-items-center rounded-full bg-[#25D366]"><WhatsAppLogo className="size-4" /></span>{intlPhone(wa)}
              </a>
            )}
            <p className="flex items-start gap-2 md:justify-end"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />{store.address}{store.landmark && `, ${store.landmark}`}</p>
            <p className="flex items-center gap-2 md:justify-end"><Clock className="size-4 shrink-0 text-brand-500" aria-hidden />{store.hours}</p>
            {socials.length > 0 && (
              <ul className="flex gap-2 pt-1 md:justify-end">
                {socials.map(([kind, url]) => (
                  <li key={kind}>
                    <a href={url!} target="_blank" rel="noopener" aria-label={`Sparkle on ${kind[0].toUpperCase()}${kind.slice(1)}`}
                      className="grid size-9 place-items-center rounded-lg border border-brand-500/70 text-white hover:border-brand-200">
                      <SocialIcon kind={kind} className="size-[18px]" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <nav aria-label="Help and policies">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {LINKS.map((l) => <li key={l.href}><Link href={l.href} className="text-white/80 hover:text-brand-200">{l.label}</Link></li>)}
          </ul>
        </nav>

        <div className="flex flex-col gap-4 border-t border-white/15 pt-5 text-sm text-white/70 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Sparkle Beauty &amp; Cosmetics</p>
          {/* Right padding on desktop keeps the badges clear of the floating WhatsApp chat button. */}
          <div className="md:pr-16"><PaymentMarks /></div>
        </div>
      </div>
    </footer>
  );
}
