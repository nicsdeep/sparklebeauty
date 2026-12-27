import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeft, MessageCircle, ShieldCheck } from "lucide-react";
import { getStoreSettings } from "@/lib/store";
import { whatsappHref } from "@/lib/store-types";
import { buttonClass, cx } from "@/components/ui";
import { LoginFrame } from "../frame";

export const metadata: Metadata = { title: "Forgot password" };

// A forgotten password is reset by a person who can check who is asking: the shop for a
// customer, the Admin for a team member. (A reset link by email waits for the shop's own email
// sending: docs/COMPLETENESS.md.)
export default async function ForgotPasswordPage() {
  const store = await getStoreSettings();
  return (
    <LoginFrame>
      <h1 className="text-center text-3xl leading-tight sm:text-4xl">Forgot your password?</h1>
      <p className="mt-1.5 text-center text-ink-muted">We&apos;ll get you back in. Choose the one that fits you.</p>
      <div className="mt-5 space-y-3">
        <section className="rounded-2xl border border-line bg-white p-4">
          <h2 className="flex items-center gap-2 text-base font-bold"><MessageCircle className="size-5 text-brand-600" strokeWidth={1.75} aria-hidden /> I shop with Sparkle</h2>
          <p className="mt-1 text-[15px] text-ink-muted">Message us on WhatsApp with the email or phone number on your account. We&apos;ll confirm it&apos;s you and set a new password.</p>
          {store.whatsapp_number && <a href={whatsappHref(store.whatsapp_number, "Hello Sparkle, I forgot the password for my account. My email or phone number is: ")} target="_blank" rel="noopener noreferrer"
            className={cx(buttonClass(), "mt-3 h-12 w-full rounded-full")}>Message Sparkle on WhatsApp</a>}
        </section>
        <section className="rounded-2xl border border-line bg-white p-4">
          <h2 className="flex items-center gap-2 text-base font-bold"><ShieldCheck className="size-5 text-brand-600" strokeWidth={1.75} aria-hidden /> I work at Sparkle</h2>
          <p className="mt-1 text-[15px] text-ink-muted">Ask your Admin to set a new password for you in Team, then sign in with it.</p>
        </section>
      </div>
      <Link href="/login" className="mx-auto mt-4 flex h-12 w-full items-center justify-center gap-1.5 rounded-full border border-brand-600 bg-white font-semibold text-brand-700 transition hover:bg-brand-50 sm:w-3/4">
        <ChevronLeft className="size-5" aria-hidden /> Back to Sign In
      </Link>
    </LoginFrame>
  );
}
