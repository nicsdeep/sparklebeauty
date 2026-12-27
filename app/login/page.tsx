import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import type { Metadata } from "next";
import { ChevronLeft, LayoutDashboard, ShoppingBag, Store } from "lucide-react";
import { Logo } from "@/components/logo";
import { Card, Field, inputClass } from "@/components/ui";
import { demoSignIn, signIn } from "./actions";
import { ActionForm } from "@/components/action-form";

export const metadata: Metadata = { title: "Sign in" };

const DEMOS = [
  { account: "customer", Icon: ShoppingBag, title: "Shop as Grace Achieng", text: "Customer · grace.achieng@example.com" },
  { account: "admin", Icon: LayoutDashboard, title: "Sparkle Admin", text: "Dashboard, orders, CRM, reports, suggestions" },
  { account: "cashier", Icon: Store, title: "Shop cashier", text: "Point of sale (POS)" },
] as const;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <div className="min-h-screen bg-surface px-4 py-10">
      <div className="mx-auto max-w-md">
        <div className="mb-8 flex justify-center"><Logo size="lg" /></div>
        <Card className="p-6">
          <h1 className="text-2xl font-bold">Sign in</h1>
          <p className="mt-1 text-ink-muted">Customers use their email. Team members use their username.</p>
          {error && (
            <p className="mt-4 rounded-xl bg-rose-bg px-4 py-3 text-sm text-rose-fg" role="alert">
              {error === "demo" ? "Demo sign-in isn't configured. Check DEMO_PASSWORD." : "That sign-in didn't match. Check the username or email, and the password."}
            </p>
          )}
          <ActionForm action={signIn} className="mt-5 space-y-4">
            {next && <input type="hidden" name="next" value={next} />}
            <Field label="Username or email"><input name="email" type="text" required className={inputClass} autoComplete="username" autoCapitalize="none" spellCheck={false} /></Field>
            <Field label="Password"><input name="password" type="password" required className={inputClass} autoComplete="current-password" /></Field>
            <SubmitButton className="w-full">Sign In</SubmitButton>
          </ActionForm>
          {/* Temporary: the one-click demo accounts go once the live checks sign in with a password. */}
          <p className="mt-6 border-t border-line pt-4 text-sm font-semibold text-ink-muted">Demo accounts</p>
          <div className="mt-3 space-y-3">
            {DEMOS.map(({ account, Icon, title, text }) => (
              <ActionForm key={account} action={demoSignIn}>
                <input type="hidden" name="account" value={account} />
                {next && account === "customer" && <input type="hidden" name="next" value={next} />}
                {next?.startsWith("/admin") && account !== "customer" && <input type="hidden" name="next" value={next} />}
                <SubmitButton unstyled className="flex w-full items-center gap-4 rounded-2xl border border-line p-4 text-left transition hover:border-brand-500 hover:bg-brand-50">
                  <span className="rounded-full bg-brand-50 p-3 text-brand-600"><Icon className="size-5" /></span>
                  <span>
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-sm text-ink-muted">{text}</span>
                  </span>
                </SubmitButton>
              </ActionForm>
            ))}
          </div>
        </Card>
        <p className="mt-6 text-center"><Link href="/" className="font-semibold text-brand-700 inline-flex items-center gap-1"><ChevronLeft className="size-4" aria-hidden />Back to the shop</Link></p>
      </div>
    </div>
  );
}
