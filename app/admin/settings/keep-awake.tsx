"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/ui";
import { safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";
import { setKeepAwake } from "../actions";

/** The automatic visit that keeps the site's server awake, on or off (store_settings.keep_awake). */
export function KeepAwake({ on }: { on: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const flip = () => start(async () => {
    setError(null);
    const res = await safeAction(() => setKeepAwake(!on));
    if (!res.ok) setError(res.error); else { notify(on ? "Turned off." : "Turned on."); router.refresh(); }
  });
  return (
    <div className="space-y-3 border-t border-line px-4 py-4 text-[15px] sm:px-5">
      <p className="flex flex-wrap items-center gap-2"><Badge tone={on ? "mint" : "neutral"}>{on ? "On" : "Off"}</Badge>
        <span className="text-ink-muted">{on ? "The site is opened automatically every 5 minutes." : "Nothing opens the site automatically."}</span></p>
      <p className="text-ink-muted">When nobody has visited for about half an hour, the site goes to sleep and the next person waits about 3 seconds for the first page. With this on, that wait doesn&apos;t happen. It opens the shop&apos;s home page and the sign-in page, and knocks on the staff pages without signing in; it changes nothing.</p>
      <Button size="sm" variant={on ? "secondary" : "primary"} onClick={flip} disabled={pending}>{pending ? "Saving…" : on ? "Turn off" : "Turn on"}</Button>
      {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
    </div>
  );
}
