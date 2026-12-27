"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

/** The password box, with a button that shows or hides what is typed. */
export function PasswordField() {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted" strokeWidth={1.75} aria-hidden />
      <input name="password" type={shown ? "text" : "password"} required aria-label="Password" placeholder="Password" autoComplete="current-password"
        className="h-13 w-full rounded-xl border border-line bg-white pl-12 pr-13 text-base outline-none transition placeholder:text-ink-muted focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
      <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} aria-label={shown ? "Hide what is typed" : "Show what is typed"}
        className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink">
        {shown ? <Eye className="size-5" strokeWidth={1.75} /> : <EyeOff className="size-5" strokeWidth={1.75} />}
      </button>
    </div>
  );
}
