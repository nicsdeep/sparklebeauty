"use client";

import { useEffect, useState } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button, ButtonLink, cx } from "@/components/ui";
import { Logo } from "@/components/logo";

// What a crashed page shows instead of a blank "Application error" screen. Next.js renders it from
// the nearest error.tsx: inside the admin or shop frame when only the page failed, or as a full
// page with the logo when the frame itself failed (app/error.tsx, app/global-error.tsx).
// Try again reloads the page. Next.js's reset() redraws from the data it already has, so a page whose
// server render failed stays on this screen even after a refresh succeeds (checked on 15.5); a
// reload fetches fresh data and also loads the newest site, which fixes a page opened before a
// deploy. Long forms keep their unsaved work in the browser (AGENTS.md §10), so it comes back.

const RELOADED = "sparkle-reloaded-at";

export function ErrorScreen({ error, home, fullPage }: {
  error: Error & { digest?: string };
  /** Where the way-out link goes, e.g. the shop home or the admin dashboard. */
  home: { href: string; label: string };
  /** No shop or admin frame around it: show the logo and centre it on the screen. */
  fullPage?: boolean;
}) {
  // A crash in the browser (no server error code) is nearly always a page that was open while the
  // site was updated: its program no longer matches the site. Reloading fetches the newest site,
  // so the person carries on without ever seeing this screen. Once a minute at most, so a page
  // that really is broken still shows the message instead of reloading for ever.
  const stale = !error.digest;
  const [reloading, setReloading] = useState(stale);
  useEffect(() => {
    console.error(error);
    if (!stale) return;
    let last = 0;
    try { last = Number(sessionStorage.getItem(RELOADED) ?? 0); } catch { /* storage unavailable */ }
    if (Date.now() - last < 60_000) { setReloading(false); return; }
    try { sessionStorage.setItem(RELOADED, String(Date.now())); } catch { setReloading(false); return; }
    window.location.reload();
  }, [error, stale]);
  if (reloading) return <div className={fullPage ? "min-h-screen bg-surface" : "py-12"} aria-busy="true" />;

  return (
    <div className={cx("flex justify-center px-4", fullPage ? "min-h-screen items-center bg-surface py-10" : "py-12")}>
      <div className="w-full max-w-md text-center">
        {fullPage && <div className="mb-8 flex justify-center"><Logo href={home.href} size="lg" /></div>}
        <div className="rounded-2xl border border-line bg-white p-6 shadow-sm" role="alert">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-bg text-amber-fg"><TriangleAlert className="size-6" /></span>
          <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
          <p className="mt-2 text-ink-muted">This page couldn&apos;t load. Please try again.</p>
          <div className="mt-6 flex flex-col items-center gap-2">
            <Button onClick={() => window.location.reload()}><RefreshCw className="size-4" /> Try again</Button>
            <ButtonLink href={home.href} variant="ghost" size="sm">{home.label}</ButtonLink>
          </div>
          {error.digest && <p className="mt-4 text-xs text-ink-muted">Error code: <span className="font-mono">{error.digest}</span></p>}
        </div>
      </div>
    </div>
  );
}
