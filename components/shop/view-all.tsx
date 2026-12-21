import Link from "next/link";
import { cx } from "@/components/ui";

/** "View all" link for a section: a soft pill button, no arrow (Nicholas, 2026-12-10). `onBrand` is the white pill for a pink section bar. */
export function ViewAll({ href, label, onBrand }: { href: string; label: string; onBrand?: boolean }) {
  return (
    <Link href={href} aria-label={label}
      className={cx("shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
        onBrand ? "border-white bg-white text-brand-700 hover:bg-brand-50" : "border-brand-200 bg-brand-50 text-brand-700 hover:border-brand-300 hover:bg-brand-100")}>
      View all
    </Link>
  );
}
