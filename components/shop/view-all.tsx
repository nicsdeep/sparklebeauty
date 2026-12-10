import Link from "next/link";

/** "View all" link for a section: a soft pill button, no arrow (Nicholas, 2026-12-10). */
export function ViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label}
      className="shrink-0 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm font-semibold text-brand-700 transition hover:border-brand-300 hover:bg-brand-100">
      View all
    </Link>
  );
}
