"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { keepValues, safeAction } from "@/lib/safe-action";

// A form that posts straight to a server action (sign in, sign out, preferences), following
// AGENTS.md §10: the call goes through safeAction, so a request that never completes shows
// "Couldn't reach the server" under the form instead of crashing the page, and keepValues keeps
// what was typed. An action that redirects (sign-in, sign-out) navigates as before.
// SubmitButton inside it shows the spinner while it runs.

const Pending = createContext(false);

/** True while the surrounding ActionForm is submitting. */
export const useActionFormPending = () => useContext(Pending);

export function ActionForm({ action, className, children }: {
  action: (form: FormData) => Promise<unknown>;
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
        const res = (await safeAction(() => action(form))) as { ok?: boolean; error?: string } | undefined;
        if (res?.ok === false) setError(res.error ?? "Something went wrong. Please try again.");
      });
    })}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {error && <p className="mt-2 text-sm text-rose-fg" role="alert">{error}</p>}
    </form>
  );
}
