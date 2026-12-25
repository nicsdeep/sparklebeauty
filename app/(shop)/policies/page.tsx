import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PolicyPage, POLICY_PAGES } from "@/components/shop/policy-page";

export const metadata: Metadata = { title: "Policies and Help" };

/** One place for every help and policy page, so the phone footer needs one "Policies" link. */
export default function PoliciesPage() {
  return (
    <PolicyPage href="/policies" title="Policies and Help" menu={false} intro="How we deliver, take returns and look after your information.">
      <ul className="!mt-0 !list-none divide-y divide-line rounded-xl border border-line bg-white !pl-0">
        {[...POLICY_PAGES, { href: "/contact", label: "Contact Us" }].map((p) => (
          <li key={p.href} className="!mt-0">
            <Link href={p.href} className="flex items-center justify-between px-4 py-3.5 !font-semibold !text-ink hover:!no-underline hover:bg-surface">
              {p.label}<ChevronRight className="size-5 text-ink-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </PolicyPage>
  );
}
