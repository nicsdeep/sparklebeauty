"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, Eye, X } from "lucide-react";
import { buttonClass, cx } from "@/components/ui";

// A record's preview drawer beside its list on desktops (Orders, Customers, Invoices, Recent Sales,
// Suspended Sales). The open record is `?<param>=<id>` on the list page. The address changes with
// the browser's own history (Next keeps useSearchParams in step), so the list is not fetched again:
// opening adds one history entry, Back, Escape or the X closes it, and the list keeps its filters,
// search, page and scroll. Phones and tablets open the record's own page instead.
let openedHere = false;

export function usePreview(param: string) {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get(param);
  const url = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set(param, id); else next.delete(param);
    return `${pathname}${next.size ? `?${next}` : ""}`;
  };
  const open = (id: string) => {
    if (current === id) return;
    if (current) window.history.replaceState(null, "", url(id));
    else { openedHere = true; window.history.pushState(null, "", url(id)); }
  };
  const close = () => {
    if (openedHere) { openedHere = false; window.history.back(); } else window.history.replaceState(null, "", url(null));
  };
  return { current, open, close };
}

/** Makes room on the right for the preview on desktop, so it sits beside the list instead of over it. */
export function PreviewSpace({ param, children }: { param: string; children: ReactNode }) {
  const open = !!useSearchParams().get(param);
  // `data-preview` lets a table hide the columns the preview already shows.
  return <div data-preview={open || undefined} className={cx("group transition-[margin]", open && "lg:mr-[26rem]")}>{children}</div>;
}

/** A table row that opens the preview when clicked anywhere except its own links and buttons. */
export function PreviewRow({ param, id, className, children }: { param: string; id: string; className?: string; children: ReactNode }) {
  const { current, open } = usePreview(param);
  const onClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("a, button, input, select, [role=dialog]") || e.metaKey || e.ctrlKey) return;
    open(id);
  };
  return <tr onClick={onClick} className={cx("cursor-pointer", className, current === id && "bg-brand-50/60")}>{children}</tr>;
}

/** The eye button at the end of a row: the keyboard's way to open the preview. */
export function PreviewButton({ param, id, label }: { param: string; id: string; label: string }) {
  const { open } = usePreview(param);
  return (
    <button type="button" onClick={() => open(id)} aria-label={label} title="Preview"
      className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><Eye className="size-[18px]" /></button>
  );
}

/**
 * Loads the open record with the staff member's own session. `load` returns null when the record
 * can't be read; the drawer then offers the full page instead. A page that can change the record
 * from the drawer passes a `version` that changes when the page is re-rendered, to load it again.
 */
export function usePreviewData<T>(param: string, load: (id: string) => PromiseLike<T | null>, version?: number) {
  const { current, close } = usePreview(param);
  const [state, setState] = useState<{ id: string; data: T | null } | null>(null);
  useEffect(() => {
    if (!current) { setState(null); return; }
    let live = true;
    Promise.resolve(load(current)).then((data) => { if (live) setState({ id: current, data }); }, () => { if (live) setState({ id: current, data: null }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, version]);
  const loaded = state?.id === current ? state : null;
  return { current, close, data: loaded?.data ?? null, failed: !!loaded && !loaded.data };
}

/** The drawer itself: a title with its badges, the body, and a footer that ends with the full page's link. */
export function PreviewDrawer({ label, title, badges, close, loading, failed, fullHref, fullLabel, footer, children }: {
  label: string; title: string; badges?: ReactNode; close: () => void; loading: boolean; failed: boolean;
  fullHref: string; fullLabel: string; footer?: ReactNode; children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[data-small-dialog]")) close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  return (
    <aside role="dialog" aria-label={label}
      className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-white shadow-2xl sm:w-[26rem]">
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold [overflow-wrap:anywhere]">{title}</h2>
          {badges && <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">{badges}</div>}
        </div>
        <button type="button" onClick={close} aria-label="Close preview" className="grid size-9 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"><X className="size-5" /></button>
      </div>
      {loading || failed ? (
        failed ? <p className="p-5 text-ink-muted">This couldn&apos;t be loaded. <Link href={fullHref} className="font-semibold text-brand-700">Open the full page</Link></p>
          : <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading">{[64, 120, 160].map((h) => <div key={h} className="animate-pulse rounded-2xl bg-surface" style={{ height: h }} />)}</div>
      ) : (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto p-5">{children}</div>
          <div className="space-y-3 border-t border-line p-5">
            {footer}
            <Link href={fullHref} className={cx(buttonClass({ variant: "secondary" }), "w-full")}>{fullLabel} <ChevronRight className="size-4" aria-hidden /></Link>
          </div>
        </>
      )}
    </aside>
  );
}

/** A labelled facts box inside a drawer. */
export function PreviewFacts({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 rounded-2xl border border-line p-4 text-[15px] [&>dt]:flex [&>dt]:items-center [&>dt]:gap-2 [&>dt]:text-ink-muted [&>dd]:font-medium">{children}</dl>;
}
