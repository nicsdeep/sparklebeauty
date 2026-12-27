import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { Card, Field, inputClass } from "@/components/ui";
import { signIn } from "./actions";
import { ActionForm } from "@/components/action-form";

export const metadata: Metadata = { title: "Sign in" };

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
              That sign-in didn&apos;t match. Check the username or email, and the password.
            </p>
          )}
          <ActionForm action={signIn} className="mt-5 space-y-4">
            {next && <input type="hidden" name="next" value={next} />}
            <Field label="Username or email"><input name="email" type="text" required className={inputClass} autoComplete="username" autoCapitalize="none" spellCheck={false} /></Field>
            <Field label="Password"><input name="password" type="password" required className={inputClass} autoComplete="current-password" /></Field>
            <SubmitButton className="w-full">Sign In</SubmitButton>
          </ActionForm>
        </Card>
        <p className="mt-6 text-center"><Link href="/" className="font-semibold text-brand-700 inline-flex items-center gap-1"><ChevronLeft className="size-4" aria-hidden />Back to the shop</Link></p>
      </div>
    </div>
  );
}
