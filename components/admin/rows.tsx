import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cx } from "@/components/ui";

// Shared list pieces for admin pages, so every list behaves the same way:
//   ViewTabs   the views of one list (chips on phones, underlined tabs on desktops);
//   PhoneRows  compact rows for phones and tablets, shown instead of the wide table;
//   the table itself gets `DESKTOP_TABLE` so it only shows on desktops.

/** Hides a wide table below desktop width, where PhoneRows shows the same records. */
export const DESKTOP_TABLE = "max-lg:hidden";

export type ViewTab = { key: string; label: string; count?: number | null; href: string };

/** The views of a list. Each is a link, so the choice lives in the URL. */
export function ViewTabs({ tabs, current, label }: { tabs: ViewTab[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="flex w-max gap-2 sm:w-auto sm:gap-0 sm:border-b sm:border-line">
        {tabs.map((t) => {
          const on = current === t.key;
          return (
            <Link key={t.key} href={t.href} aria-current={on ? "page" : undefined}
              className={cx("whitespace-nowrap text-sm font-semibold transition",
                "rounded-full border px-3.5 py-2 sm:-mb-px sm:rounded-none sm:border-0 sm:border-b-2 sm:px-4 sm:py-2.5",
                on ? "border-brand-600 bg-brand-600 text-white sm:bg-transparent sm:text-brand-700" : "border-line bg-white text-ink-muted hover:text-ink sm:border-transparent sm:bg-transparent")}>
              {t.label}{t.count != null && <> <span className="tabular-nums">({t.count.toLocaleString("en-KE")})</span></>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** The phone and tablet version of a list: compact rows instead of a table that scrolls sideways. */
export function PhoneRows({ children, empty }: { children: ReactNode; empty?: ReactNode }) {
  return <div className="space-y-2 lg:hidden">{children}{empty}</div>;
}

/**
 * One record on a phone: what it is, a line of supporting detail, badges, and the figure that
 * matters on the right. With `href` the whole row opens the record and shows a chevron.
 */
export function PhoneRow({ href, lead, title, meta, right, children }: {
  href?: string; lead?: ReactNode; title: ReactNode; meta?: ReactNode; right?: ReactNode; children?: ReactNode;
}) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold leading-snug">{title}</span>
        {meta && <span className="mt-0.5 block truncate text-xs text-ink-muted">{meta}</span>}
        {children && <span className="mt-1 flex flex-wrap items-center gap-1.5">{children}</span>}
      </span>
      {right && <span className="shrink-0 text-right text-sm">{right}</span>}
      {href && <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />}
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl border border-line bg-white p-3";
  return href ? <Link href={href} className={cx(cls, "transition active:bg-surface")}>{body}</Link> : <div className={cls}>{body}</div>;
}
