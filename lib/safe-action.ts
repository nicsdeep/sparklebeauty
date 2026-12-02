import type { FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";

// Calling a server action from the browser (UX doctrine §13: current work must not disappear).
// - A request that never completes (connection dropped, or the page is from before a site update)
//   throws instead of returning { ok: false }. Uncaught, it crashes the page to a blank
//   "Application error" and loses everything typed. safeAction turns it into an ordinary error.
//   An action that calls redirect() (sign-in, sign-out) also rejects, with Next.js's own redirect
//   signal; unstable_rethrow hands that back to Next.js, which navigates as usual.
// - React's <form action> clears uncontrolled fields after every submit, even when saving failed.
//   keepValues submits the same FormData without that reset; a form that should clear on success
//   resets itself there.

/** Shown when a save request never reaches the server. */
export const UNREACHABLE = "Couldn't reach the server, so this may not have gone through. Check your internet connection and try again. If it keeps failing, reload the page (the site may have just been updated).";

/** Runs a server action call; a request that never completes returns { ok: false } instead of throwing. */
export async function safeAction<T>(call: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: UNREACHABLE };
  }
}

/** onSubmit for a form: hands over its FormData without React's form-action reset, so a failed save keeps what was typed. */
export const keepValues = (handler: (form: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  handler(new FormData(e.currentTarget));
};
