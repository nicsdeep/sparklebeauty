import Link from "next/link";
import type { Metadata } from "next";
import { LogIn, Mail } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { signIn } from "./actions";
import { BackToShop } from "./back-to-shop";
import { LoginFrame } from "./frame";
import { PasswordField } from "./password-field";

export const metadata: Metadata = { title: "Sign in" };

// One sign-in for everyone. Nobody picks a role and nobody creates an account here: the account
// decides where the person lands (a customer on their account, each team member on their own
// start page), and team accounts are made by the Admin in Team.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <LoginFrame>
      {/* The button says "Sign In"; a second, large "Sign In" above the form only repeated it. */}
      <h1 className="text-center font-sans text-base font-normal text-ink-muted">Access your Sparkle Beauty and Cosmetics account</h1>
      {error && (
        <p className="mt-4 rounded-xl bg-rose-bg px-4 py-3 text-sm text-rose-fg" role="alert">
          That sign-in didn&apos;t match. Check the username or email, and the password.
        </p>
      )}
      <ActionForm action={signIn} forgetsPos className="mt-5 space-y-3.5">
        {next && <input type="hidden" name="next" value={next} />}
        <div className="relative">
          <Mail className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted" strokeWidth={1.75} aria-hidden />
          <input name="email" type="text" required aria-label="Username or email" placeholder="Email or username" autoComplete="username" autoCapitalize="none" spellCheck={false}
            className="h-13 w-full rounded-xl border border-line bg-white pl-12 pr-4 text-base outline-none transition placeholder:text-ink-muted focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
        </div>
        <PasswordField />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-0.5 pb-1.5">
          <label className="flex items-center gap-2.5 text-[15px]" title="Stay signed in on this device. On a shared shop computer, leave this unticked.">
            <input type="checkbox" name="remember" defaultChecked className="size-5 rounded accent-brand-600" /> Remember me
          </label>
          <Link href="/login/forgot" className="text-[15px] font-semibold text-brand-700 underline-offset-4 hover:underline">Forgot password?</Link>
        </div>
        <SubmitButton className="h-14 w-full rounded-full text-lg"><LogIn className="size-5" aria-hidden /> Sign In</SubmitButton>
      </ActionForm>
      <div className="mt-4"><BackToShop /></div>
    </LoginFrame>
  );
}
