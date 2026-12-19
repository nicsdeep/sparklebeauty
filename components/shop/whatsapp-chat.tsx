import { whatsappHref } from "@/lib/store-types";
import { WhatsAppLogo } from "@/components/shop/social-icons";

/** Four-point sparkle, as in the Sparkle brand. */
function Sparkle({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="currentColor" aria-hidden>
      <path d="M12 0c.6 5.4 3.6 8.4 9 9-5.4.6-8.4 3.6-9 9-.6-5.4-3.6-8.4-9-9 5.4-.6 8.4-3.6 9-9z" transform="translate(0 3)" />
    </svg>
  );
}

/**
 * Floating WhatsApp button: the WhatsApp logo on a light Sparkle pink-to-blue, with twinkling
 * sparkles. Opens a chat with the shop's one WhatsApp number (store_settings.whatsapp_number).
 */
export function WhatsAppChat({ number, storeName }: { number: string | null; storeName: string }) {
  if (!number) return null;
  return (
    <div className="fixed bottom-20 right-4 z-30 md:bottom-6">
      <a href={whatsappHref(number, `Hi ${storeName}, I'd like help with…`)} target="_blank" rel="noopener"
        className="sparkle-glow relative grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-logo-blue text-white ring-4 ring-white/80 transition hover:scale-105"
        aria-label="Chat with us on WhatsApp" title="Chat with us on WhatsApp">
        <WhatsAppLogo className="size-8" />
        {/* Small sparkles around the button, twinkling one after another. */}
        <Sparkle className="sparkle-twinkle absolute -left-1.5 -top-1 size-4 text-brand-500" />
        <Sparkle className="sparkle-twinkle absolute -right-2 top-1 size-3 text-logo-blue" style={{ animationDelay: "0.8s" }} />
        <Sparkle className="sparkle-twinkle absolute -bottom-1 -left-2 size-3 text-brand-500" style={{ animationDelay: "1.6s" }} />
      </a>
    </div>
  );
}
