"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { keepValues, safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";
import { forgetPosOffline } from "@/lib/pos-offline";

// A form that posts straight to a server action (sign in, sign out, preferences), following
// AGENTS.md §10: the call goes through safeAction, so a request that never completes shows
// "Couldn't reach the server" under the form instead of crashing the page, and keepValues keeps
// what was typed. An action that redirects (sign-in, sign-out) navigates as before.
// SubmitButton inside it shows the spinner while it runs.

const Pending = createContext(false);

/** True while the surrounding ActionForm is submitting. */
export const useActionFormPending = () => useContext(Pending);

export function ActionForm({ action, forgetsPos, done, className, children }: {
  action: (form: FormData) => Promise<unknown>;
  /** Signing in or out: the POS kept on this computer for offline use is removed first, so it never opens as someone else. */
  forgetsPos?: boolean;
  /** What to say when it worked, for a form that stays on its page (not sign-in or sign-out). */
  done?: string;
  className?: string;
  children: ReactNode;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    // method="post": pressed before the page's script has loaded, the browser sends the form itself.
    // Without this it would put every field, the password included, in the address bar.
    <form method="post" className={className} onSubmit={keepValues((form) => {
      setError(null);
      start(async () => {
        if (forgetsPos) await forgetPosOffline();
        const res = (await safeAction(() => action(form))) as { ok?: boolean; error?: string } | undefined;
        if (res?.ok === false) setError(res.error ?? "Something went wrong. Please try again.");
        else if (done) notify(done);
      });
    })}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {error && <p className="mt-2 text-sm text-rose-fg" role="alert">{error}</p>}
    </form>
  );
}

/** Where the sign-out form posts (app/api/auth/sign-out/route.ts). */
const SIGN_OUT = "/api/auth/sign-out";

/**
 * Sign out. A plain form post, not a server action: the browser loads the shop's first page in
 * full, so it never fails on a page opened before the site was updated. Works with SubmitButton.
 */
export function SignOutForm({ forgetsPos, className, children }: {
  /** Staff: the POS kept on this computer for offline use is removed first, so it never opens as someone else. */
  forgetsPos?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  return (
    <form method="post" action={SIGN_OUT} className={className} onSubmit={(e) => {
      if (pending) { e.preventDefault(); return; }
      setPending(true);
      if (!forgetsPos) return; // the browser posts the form itself
      e.preventDefault();
      const form = e.currentTarget;
      void forgetPosOffline().catch(() => undefined).then(() => form.submit());
    }}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
    </form>
  );
}
