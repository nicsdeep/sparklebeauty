import Link from "next/link";
import { cx } from "@/components/ui";

const HEIGHT = { sm: "h-12", md: "h-[64px] lg:h-[84px]", lg: "h-24" };
const FILE = { brand: "/brand/sparkle-logo.svg", dark: "/brand/sparkle-logo-dark.svg" };
const SIZE = { brand: { width: 1466, height: 1073 }, dark: { width: 1313, height: 1116 } };

/**
 * The Sparkle Beauty and Cosmetics logo. `brand` is the approved full-colour logo: a true vector with a
 * transparent background, traced from the picture Nicholas supplied and approved by him on
 * 2026-12-27, used exactly as it is everywhere the normal logo is shown (AGENTS §10 rule 13). `dark` is the all-white version for the navy shop footer, kept until Nicholas supplies
 * the approved black-and-white logo. Never redraw, crop, recolour, stretch or restyle either.
 */
export function Logo({ href = "/", subtitle, size = "md", tone = "brand" }: {
  href?: string;
  subtitle?: string;
  size?: keyof typeof HEIGHT;
  tone?: keyof typeof FILE;
}) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-3" aria-label="Sparkle Beauty and Cosmetics home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={FILE[tone]} alt="Sparkle Beauty and Cosmetics" {...SIZE[tone]} className={cx("w-auto", HEIGHT[size])} />
      {subtitle && <span className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">{subtitle}</span>}
    </Link>
  );
}
