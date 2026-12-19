import Link from "next/link";
import { Banknote, ChevronRight, Clock, MapPin, Truck } from "lucide-react";
import { Logo } from "@/components/logo";
import { deliveryPromise, whatsappHref, type StoreSettings } from "@/lib/store-types";
import { SocialIcon, WhatsAppLogo, type Social } from "@/components/shop/social-icons";

// Navy footer from Nicholas's designs (2026-12-02), cut to what a shopper needs: who we are, how to
// reach us, the help and policy pages, and how to pay. Phones get his mobile design (a quick-links
// list with chevrons, plain payment marks); tablets and desktops get the compact row layout.

/** Tablet and desktop: help pages first, then the legal ones, on one wrapped line. */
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

/** Phones: Nicholas's quick links. Policies opens the page that lists every help and policy page. */
const QUICK_LINKS = [
  { label: "Shop", href: "/shop" },
  { label: "Track Order", href: "/account#orders" },
  { label: "Delivery", href: "/delivery" },
  { label: "Returns", href: "/returns" },
  { label: "Contact Us", href: "/contact" },
  { label: "Policies", href: "/policies" },
];

/** Same navy as receipts, order pages and checkout. */
const NAVY = "var(--color-navy)";

/** "0797 468 963" → "+254 797 468 963" */
function intlPhone(phone: string) {
  const d = phone.replace(/\D/g, "");
  const n = d.startsWith("0") ? d.slice(1) : d.startsWith("254") ? d.slice(3) : d;
  return n.length === 9 ? `+254 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : phone;
}

function Mastercard({ className }: { className: string }) {
  return <svg viewBox="0 0 38 24" className={className} aria-hidden><circle cx="14" cy="12" r="8" fill="var(--color-mastercard-red)" /><circle cx="24" cy="12" r="8" fill="var(--color-mastercard-yellow)" fillOpacity=".9" /></svg>;
}

/** Tablet and desktop: small white badges. */
function PaymentBadges() {
  const badge = "flex h-7 items-center rounded-md bg-white px-2 text-xs font-extrabold tracking-tight";
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="We accept M-Pesa, Visa, Mastercard and cash">
      <span className={`${badge} text-mpesa`}>M<span className="text-mpesa-red">-</span>PESA</span>
      <span className={`${badge} italic text-visa`}>VISA</span>
      <span className={badge} title="Mastercard"><Mastercard className="h-4 w-6" /></span>
      <span className={`${badge} gap-1 font-semibold text-ink`}><Banknote className="size-4" aria-hidden /> Cash</span>
    </div>
  );
}

/** Phones: plain marks on the navy, divided by thin lines. */
function PaymentMarks() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-white [&>*:not(:first-child)]:border-l [&>*:not(:first-child)]:border-white/40 [&>*:not(:first-child)]:pl-3"
      aria-label="We accept M-Pesa, Visa, Mastercard and cash">
      <span className="text-xl font-extrabold tracking-tight">M<span className="text-mpesa-red">-</span>PESA</span>
      <span className="text-xl font-extrabold italic tracking-tight">VISA</span>
      <span><Mastercard className="h-7 w-11" /></span>
      <span className="flex items-center gap-1.5 text-lg font-semibold"><Banknote className="size-6" aria-hidden /> Cash</span>
    </div>
  );
}

export function ShopFooter({ store }: { store: StoreSettings }) {
  const wa = store.whatsapp_number;
  const socials = ([
    ["instagram", store.instagram_url], ["facebook", store.facebook_url], ["tiktok", store.tiktok_url], ["youtube", store.youtube_url],
  ] as [Social, string | null][]).filter(([, url]) => url);
  const social = (kind: Social) => `Sparkle on ${kind[0].toUpperCase()}${kind.slice(1)}`;
  const year = new Date().getFullYear();

  return (
    <footer className="text-white">
      {/* Phones */}
      <div className="md:hidden">
        <svg aria-hidden className="block h-10 w-full" preserveAspectRatio="none" viewBox="0 0 390 40"><path d="M0 18 C 110 0 250 0 390 14 L390 40 L0 40 Z" fill={NAVY} /></svg>
        <div style={{ backgroundColor: NAVY }} className="relative overflow-hidden px-5 pb-24">
          <div className="flex items-center gap-4">
            <Logo size="lg" tone="dark" />
            <span aria-hidden className="h-20 w-px bg-white/40" />
            <p className="text-2xl font-extrabold italic leading-tight tracking-tight">Beauty for a<br /><span className="text-brand-500">brighter you.</span></p>
          </div>

          <div className="mt-7 space-y-4">
            {wa && (
              <a href={whatsappHref(wa)} target="_blank" rel="noopener" className="flex items-center gap-3 text-2xl font-bold">
                <WhatsAppLogo className="size-8 text-brand-500" />{intlPhone(wa)}
              </a>
            )}
            <p className="flex items-center gap-3 text-white/90"><MapPin className="size-6 shrink-0 fill-brand-500 text-navy" aria-hidden />{store.address}</p>
            <p className="flex items-center gap-3 text-white/90"><Clock className="size-6 shrink-0 text-brand-500" aria-hidden />{store.hours}</p>
            <p className="flex items-center gap-3 text-white/90"><Truck className="size-6 shrink-0 text-brand-500" aria-hidden />{deliveryPromise(store)}</p>
            {socials.length > 0 && (
              <ul className="flex gap-5 pt-1">
                {socials.map(([kind, url]) => (
                  <li key={kind}><a href={url!} target="_blank" rel="noopener" aria-label={social(kind)} className="block text-white"><SocialIcon kind={kind} className="size-8" /></a></li>
                ))}
              </ul>
            )}
          </div>

          <nav aria-label="Quick links" className="mt-6 border-t border-white/20 pt-5">
            <p className="text-lg font-bold text-brand-500">Quick Links</p>
            <ul className="mt-2">
              {QUICK_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex items-center justify-between py-2 text-lg text-white/90">{l.label}<ChevronRight className="size-5 text-white/80" aria-hidden /></Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-5 border-t border-white/20 pt-5">
            <p className="text-lg font-bold text-brand-500">We Accept</p>
            <div className="mt-3"><PaymentMarks /></div>
          </div>

          <svg aria-hidden className="mt-6 block h-8 w-full" preserveAspectRatio="none" viewBox="0 0 390 32">
            <defs><linearGradient id="footer-line" x1="0" x2="1"><stop offset="0" stopColor="var(--color-brand-500)" stopOpacity=".2" /><stop offset=".5" stopColor="var(--color-brand-200)" stopOpacity=".7" /><stop offset="1" stopColor="var(--color-ai-fg)" stopOpacity=".3" /></linearGradient></defs>
            <path d="M0 26 C 90 4 200 4 280 18 S 370 26 390 20" fill="none" stroke="url(#footer-line)" strokeWidth="2" />
          </svg>
          <p className="mt-3 text-white/80">© {year} Sparkle Beauty &amp; Cosmetics</p>
        </div>
      </div>

      {/* Tablets and desktops */}
      <div style={{ backgroundColor: NAVY }} className="hidden border-t-4 border-brand-500 md:block">
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
          <div className="flex flex-row items-start justify-between gap-6">
            <div className="flex items-center gap-4">
              <Logo size="md" tone="dark" />
              <p className="font-bold italic">Beauty for a <span className="whitespace-nowrap text-brand-500">brighter you.</span></p>
            </div>
            <div className="space-y-2 text-right text-sm text-white/85">
              {wa && (
                <a href={whatsappHref(wa)} target="_blank" rel="noopener" className="inline-flex items-center gap-2 text-lg font-bold text-white hover:text-mint-solid">
                  <span className="grid size-8 place-items-center rounded-full bg-whatsapp"><WhatsAppLogo className="size-4" /></span>{intlPhone(wa)}
                </a>
              )}
              <p className="flex items-start justify-end gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />{store.address}{store.landmark && `, ${store.landmark}`}</p>
              <p className="flex items-center justify-end gap-2"><Clock className="size-4 shrink-0 text-brand-500" aria-hidden />{store.hours}</p>
              <p className="flex items-center justify-end gap-2"><Truck className="size-4 shrink-0 text-brand-500" aria-hidden />{deliveryPromise(store)}</p>
              {socials.length > 0 && (
                <ul className="flex justify-end gap-2 pt-1">
                  {socials.map(([kind, url]) => (
                    <li key={kind}>
                      <a href={url!} target="_blank" rel="noopener" aria-label={social(kind)}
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

          <div className="flex flex-row items-center justify-between gap-4 border-t border-white/15 pt-5 text-sm text-white/70">
            <p>© {year} Sparkle Beauty &amp; Cosmetics</p>
            {/* Right padding keeps the badges clear of the floating WhatsApp chat button. */}
            <div className="pr-16"><PaymentBadges /></div>
          </div>
        </div>
      </div>
    </footer>
  );
}
