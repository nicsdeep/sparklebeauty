import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ArrowUp, Check, ChevronDown, type LucideIcon } from "lucide-react";
import { STATUS_META, stageNote, type OrderStatus, type Tone } from "@/lib/format";
import type { Stock } from "@/lib/catalog";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BUTTON = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-200",
  secondary: "border border-brand-600 bg-white text-brand-700 hover:bg-brand-50 disabled:opacity-50",
  ghost: "text-ink hover:bg-surface disabled:opacity-50",
  danger: "border border-rose-fg/30 bg-white text-rose-fg hover:bg-rose-bg disabled:opacity-50",
};
const SIZE = { sm: "h-9 px-3 text-sm", md: "h-11 px-5 text-[15px]", lg: "h-13 px-6 text-base" };

export type ButtonStyle = { variant?: keyof typeof BUTTON; size?: keyof typeof SIZE };

export function buttonClass({ variant = "primary", size = "md" }: ButtonStyle = {}) {
  return cx("inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed", BUTTON[variant], SIZE[size]);
}

export function Button({ variant, size, className, ...props }: ComponentProps<"button"> & ButtonStyle) {
  return <button {...props} className={cx(buttonClass({ variant, size }), className)} />;
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link {...props} className={cx(buttonClass({ variant, size }), className)} />;
}

const TONE: Record<Tone, string> = {
  mint: "bg-mint-bg text-mint-fg",
  amber: "bg-amber-bg text-amber-fg",
  rose: "bg-rose-bg text-rose-fg",
  info: "bg-info-bg text-info-fg",
  teal: "bg-teal-bg text-teal-fg",
  neutral: "bg-surface text-ink-muted",
  brand: "bg-brand-50 text-brand-700",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold", TONE[tone], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status as OrderStatus] ?? { label: status, tone: "neutral" as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const PAYMENT_WORDS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Not paid yet", tone: "amber" },
  failed: { label: "Payment failed", tone: "rose" },
  refunded: { label: "Money returned", tone: "rose" },
  partially_refunded: { label: "Part returned", tone: "rose" },
};

/** Whether the money is in, for the team's screens. "Paid" is the one green label with a tick. */
export function PaymentBadge({ status }: { status: string }) {
  if (status === "paid") return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-paid-bg py-0.5 pl-1.5 pr-2.5 text-[13px] font-semibold text-paid-fg">
      <span className="grid size-4 place-items-center rounded-full bg-paid text-white"><Check className="size-3" strokeWidth={3.5} aria-hidden /></span>Paid
    </span>
  );
  const meta = PAYMENT_WORDS[status] ?? { label: status, tone: "neutral" as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

/**
 * An order's one status in the team's lists: the payment, then a short note of what the shop
 * still has to do (nothing for a finished order). A cancelled order that was never paid shows
 * "Cancelled" alone, so it does not look like money is still expected.
 */
export function OrderState({ status, payment, className }: { status: string; payment: string; className?: string }) {
  const note = stageNote(status as OrderStatus);
  const cancelled = status === "cancelled";
  const unpaid = payment === "pending" || payment === "failed";
  return (
    <span className={cx("inline-flex flex-wrap items-center gap-x-2 gap-y-1", className)}>
      {cancelled && unpaid ? <Badge tone="rose">{note}</Badge> : <PaymentBadge status={payment} />}
      {note && !(cancelled && unpaid) && <span className={cx("whitespace-nowrap text-[13px]", cancelled ? "text-rose-fg" : "text-ink-muted")}>{note}</span>}
    </span>
  );
}

export function StockBadge({ stock, showCount = false }: { stock?: Stock; showCount?: boolean }) {
  if (!stock || !stock.inStock) return <Badge tone="rose">Out of Stock</Badge>;
  if (stock.low) return <Badge tone="amber">! Low Stock{showCount ? ` · ${stock.available} left` : ""}</Badge>;
  return <Badge tone="mint">✓ In Stock{showCount ? ` · ${stock.available} available` : ""}</Badge>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  // min-w-0: inside a grid or flex row, a wide table scrolls within the card instead of widening the page.
  return <div className={cx("min-w-0 rounded-2xl border border-line bg-white", className)}>{children}</div>;
}

export function CardHeader({ title, action, subtitle, icon: Icon }: { title: string; action?: ReactNode; subtitle?: string; icon?: LucideIcon }) {
  return (
    // One look for every card heading: the same height, a soft pink band, an outline icon where one is given.
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-t-[15px] border-b border-line bg-brand-50/70 px-5 py-3.5">
      {/* On a narrow phone the action moves under the title rather than pushing the card wider. */}
      <div className="flex min-w-0 flex-1 basis-40 items-center gap-2.5">
        {Icon && <Icon className="size-5 shrink-0 text-brand-600" aria-hidden />}
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

// "wide": a main card with a narrower one beside it (an order's Customer and Next Step).
const CARD_COLS = { 1: "", wide: "xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]", 2: "md:grid-cols-2", 3: "md:grid-cols-2 xl:grid-cols-3", 4: "md:grid-cols-2 2xl:grid-cols-4" };

/**
 * Cards side by side: the same width, and the same height within a row, however much each holds;
 * one per row on phones. Each child is a `Card` made of `CardHeader`, `CardBody` and, for its
 * actions, `CardFooter`, which stays at the bottom of the card. For cards of information and
 * forms, not for a wide table or a chart beside a narrow panel (those keep their own widths).
 */
export function CardRow({ cols = 2, children, className }: { cols?: 1 | 2 | 3 | 4 | "wide"; children: ReactNode; className?: string }) {
  return <div className={cx("grid items-stretch gap-4 lg:gap-5 [&>*]:flex [&>*]:min-w-0 [&>*]:flex-col", CARD_COLS[cols], className)}>{children}</div>;
}

/** The content of a card. In a `CardRow` it takes the spare height, so the footer sits at the bottom. */
export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex min-w-0 flex-1 flex-col p-5 text-[15px] [overflow-wrap:anywhere]", className)}>{children}</div>;
}

/** A card's actions, in a strip along its bottom edge. */
export function CardFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3", className)}>{children}</div>;
}

/**
 * A card that is closed until asked for: history, technical set-up, rarely used tools. Its content
 * stays in the page while closed, so a form inside keeps what was typed.
 */
export function CollapsibleCard({ title, subtitle, badge, defaultOpen = false, children, id, icon: Icon }: { title: string; subtitle?: string; badge?: ReactNode; defaultOpen?: boolean; children: ReactNode; id?: string; icon?: LucideIcon }) {
  return (
    <details id={id} open={defaultOpen} className="group min-w-0 scroll-mt-24 rounded-2xl border border-line bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
        {Icon && <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{title}</span>
          {subtitle && <span className="mt-0.5 block text-sm text-ink-muted">{subtitle}</span>}
        </span>
        {badge}
        <ChevronDown className="size-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

/**
 * The top of every admin page: an icon tile, the title, one summary line, and the page's actions
 * (one primary action; the rest go in a More menu). `back` is the Back link of a child page.
 */
export function PageHeader({ title, subtitle, action, icon: Icon, back }: { title: string; subtitle?: ReactNode; action?: ReactNode; icon?: LucideIcon; back?: ReactNode }) {
  return (
    <div className="mb-4 lg:mb-5">
      {back && <div className="mb-2">{back}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {Icon && <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 sm:size-12"><Icon className="size-6" /></span>}
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight">{title}</h1>
            {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
          </div>
        </div>
        {action && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{action}</div>}
      </div>
    </div>
  );
}

/**
 * A suggestion worked out by fixed rules from live data (lib/insights.ts), not by AI: purple and the
 * Sparkles icon stay reserved for real AI features (ALL_SYSTEMS.md §11). One insight, one
 * recommendation, one figure and one action; a suggestion never acts by itself.
 */
export function SuggestionCard({ lead, title, badge, insight, recommendation, metric, action, className }: {
  lead: ReactNode; title: string; badge?: { label: string; tone: Tone }; insight: string; recommendation?: string;
  metric?: { label: string; value: string; up?: boolean }; action?: ReactNode; className?: string;
}) {
  return (
    <article className={cx("@container rounded-2xl border border-line bg-white p-3 sm:p-4", className)}>
      {/* Laid out by the card's own width: the figure and action sit beside the text only where the card is wide. */}
      <div className="flex h-full flex-col gap-3 @lg:flex-row @lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-50 text-brand-600 sm:size-14">{lead}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-semibold leading-snug">{title}</h3>
            {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">{insight}</p>
          {recommendation && <p className="mt-1 text-sm"><strong className="font-semibold">Recommendation:</strong> {recommendation}</p>}
        </div>
      </div>
      {(metric || action) && (
        <div className="mt-auto flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3 @lg:mt-0 @lg:w-60 @lg:flex-col @lg:items-stretch @lg:justify-center @lg:self-stretch @lg:border-l @lg:border-t-0 @lg:pl-4 @lg:pt-0">
          {metric && (
            <p className="text-sm leading-tight">
              <span className="block text-xs text-ink-muted">{metric.label}</span>
              <span className={cx("inline-flex items-center gap-0.5 font-semibold tabular-nums", metric.up && "text-mint-fg")}>{metric.up && <ArrowUp className="size-3.5" aria-hidden />}{metric.value}</span>
            </p>
          )}
          {action}
        </div>
      )}
      </div>
    </article>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-2 text-ink-muted">{children}</div>}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-ink-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
