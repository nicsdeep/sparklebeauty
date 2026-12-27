import type { Metadata } from "next";
import Link from "next/link";
import { Activity, CheckCircle2, ChevronLeft, ClipboardCheck, Hammer, Hourglass, Target } from "lucide-react";
import { Badge, Card, CollapsibleCard, PageHeader, cx } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { loadCompleteness, prioritise, scoreOf, type Gap, type GapStatus } from "@/lib/completeness";
import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/store";
import { alertEmailReady } from "@/lib/alerts";
import { AutoRefresh } from "./auto-refresh";
import { TestAlert } from "./test-alert";

export const metadata: Metadata = { title: "System health and completeness", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TONE: Record<GapStatus, "mint" | "amber" | "rose" | "neutral"> = { Done: "mint", Partial: "amber", Open: "rose", Waiting: "neutral" };
type Check = { label: string; value: string; ok: boolean; note: string };

/** Live, read-only checks. Each one says what it found; none changes anything. */
async function healthChecks(): Promise<Check[]> {
  const supabase = await createClient();
  const started = Date.now();
  const count = (q: PromiseLike<{ count: number | null; error: unknown }>) => q.then((r) => (r.error ? null : r.count ?? 0));
  const [active, stock, etims, unmatched, waiting, errors, returns, store] = await Promise.all([
    count(supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true)),
    supabase.rpc("admin_stock_alert_counts").single<{ out_of_stock: number; low_stock: number }>().then((r) => r.data),
    count(supabase.from("invoices").select("id", { count: "exact", head: true }).eq("etims_status", "pending").eq("is_test", false)),
    count(supabase.from("payment_transactions").select("id", { count: "exact", head: true }).eq("status", "unmatched")),
    count(supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending").eq("is_test", false)),
    count(supabase.from("error_log").select("id", { count: "exact", head: true }).gte("last_seen_at", new Date(Date.now() - 86400000).toISOString())),
    count(supabase.from("return_requests").select("id", { count: "exact", head: true }).eq("status", "requested")),
    getStoreSettings(),
  ]);
  const ms = Date.now() - started;
  const n = (v: number | null) => (v === null ? "Could not read" : v.toLocaleString("en-KE"));
  return [
    { label: "Database", value: active === null ? "Not answering" : "Answering", ok: active !== null, note: `${ms.toLocaleString("en-KE")} ms for these checks` },
    { label: "Server errors, last 24 hours", value: n(errors), ok: errors === 0, note: alertEmailReady() ? "Emailed as they happen" : "Recorded here; email not set up yet" },
    { label: "M-Pesa at checkout", value: store.mpesa_live ? "Live" : "Test mode", ok: store.mpesa_live, note: store.mpesa_live ? "Real payments are taken" : "Payments are simulated; no money moves" },
    { label: "M-Pesa payments to match", value: n(unmatched), ok: unmatched === 0, note: "Admin, Payments" },
    { label: "New orders waiting", value: n(waiting), ok: waiting === 0, note: "Admin, Orders" },
    { label: "Returns to decide", value: n(returns), ok: returns === 0, note: "On each order's page" },
    { label: "Invoices not yet sent to KRA", value: n(etims), ok: etims === 0, note: "eTIMS is not connected" },
    { label: "Out of stock or running low", value: stock ? `${n(stock.out_of_stock)} out, ${n(stock.low_stock)} low` : "Could not read", ok: !!stock && stock.out_of_stock + stock.low_stock === 0, note: `Of ${n(active)} products on sale` },
  ];
}

function GapRow({ gap, place }: { gap: Gap; place?: number }) {
  return (
    <li className="flex flex-col gap-1.5 px-3 py-3 sm:flex-row sm:items-start sm:gap-3 sm:px-4">
      <span className="w-14 shrink-0 text-sm font-semibold tabular-nums text-ink-muted">{place ? `${place}. ` : ""}{gap.id}</span>
      <div className="min-w-0 flex-1">
        <p className={cx("text-[15px]", gap.status === "Done" && "text-ink-muted")}>{gap.item}</p>
        {gap.next && <p className="mt-0.5 text-sm text-ink-muted"><span className="font-semibold">Next:</span> {gap.next}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:max-w-[45%] sm:justify-end">
        {gap.blocks && gap.status !== "Done" && <Badge tone="rose">Blocks go-live</Badge>}
        {gap.waitingOn && gap.status !== "Done" && <Badge>Waiting on {gap.waitingOn}</Badge>}
        <Badge>{gap.side}</Badge>
        <Badge tone={TONE[gap.status]}>{gap.status}</Badge>
      </div>
    </li>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Bar({ percent, tone }: { percent: number; tone: string }) {
  return <div className="h-2.5 overflow-hidden rounded-full bg-surface" role="img" aria-label={`${percent}%`}><div className={cx("h-full rounded-full", tone)} style={{ width: `${percent}%` }} /></div>;
}

export default async function CompletenessPage() {
  await requireStaff("/devCH");
  const [sections, checks] = await Promise.all([Promise.resolve(loadCompleteness()), healthChecks()]);
  const gaps = sections.flatMap((s) => s.gaps);
  const { queue, waiting, done } = prioritise(gaps);
  const [next, ...later] = queue;
  const blockers = gaps.filter((g) => g.blocks);
  const closed = blockers.filter((g) => g.status === "Done").length;
  const score = scoreOf(gaps);
  const attention = checks.filter((c) => !c.ok).length;
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);

  return (
    <main className="mx-auto max-w-[1200px] space-y-4 px-4 py-5 lg:space-y-5 lg:px-8 lg:py-6">
      <AutoRefresh seconds={20} />
      <PageHeader icon={ClipboardCheck} title="System health and completeness"
        subtitle={<>Order to cash, in the order to work. Updates by itself{commit ? <>; version {commit}</> : null}.</>}
        back={<Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"><ChevronLeft className="size-4" aria-hidden /> Back to Admin</Link>} />

      <div className="grid gap-3 lg:grid-cols-[2fr_3fr] lg:gap-4">
        <Card className="space-y-4 p-4 sm:p-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-ink-muted">Complete</p>
              <p className="text-3xl font-semibold tabular-nums">{score}%</p>
            </div>
            <Bar percent={score} tone="bg-brand-500" />
            <p className="mt-1.5 text-sm text-ink-muted">{done.length} of {gaps.length} items done</p>
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-ink-muted">Ready to go live</p>
              <p className="text-3xl font-semibold tabular-nums">{closed} of {blockers.length}</p>
            </div>
            <Bar percent={blockers.length ? Math.round((100 * closed) / blockers.length) : 100} tone="bg-mint-fg" />
            <p className="mt-1.5 text-sm text-ink-muted">go-live blockers closed</p>
          </div>
        </Card>

        {next ? (
          <section aria-labelledby="next" className="sparkle-glow rounded-2xl border-2 border-brand-500 bg-brand-50 p-4 sm:p-5">
            <p id="next" className="flex items-center gap-2 text-sm font-semibold text-brand-700"><Target className="size-5" aria-hidden /> Do this next</p>
            <h2 className="mt-2 text-xl font-semibold sm:text-2xl">{next.id} · {next.item}</h2>
            {next.next && <p className="mt-2 text-[15px]"><span className="font-semibold">Change to make:</span> {next.next}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {next.blocks && <Badge tone="rose">Blocks go-live</Badge>}
              <Badge tone="brand">{next.side}</Badge>
              <Badge tone={TONE[next.status]}>{next.status}</Badge>
            </div>
            {later.length > 0 && <p className="mt-3 border-t border-brand-200 pt-3 text-sm text-ink-muted"><span className="font-semibold">Then:</span> {later.slice(0, 3).map((g) => g.id).join(", ")}{later.length > 3 ? `, and ${later.length - 3} more below` : ""}</p>}
          </section>
        ) : (
          <Card className="grid place-items-center p-5 text-center"><p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5 text-mint-fg" aria-hidden /> Nothing left to build. What remains is waiting on a decision.</p></Card>
        )}
      </div>

      <CollapsibleCard title="Health now" subtitle={attention ? `${attention} to look at` : "All clear"} icon={Activity}
        badge={<Badge tone={attention ? "amber" : "mint"}>{checks.length - attention} of {checks.length} clear</Badge>}>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:px-5 lg:grid-cols-4">
          {checks.map((c) => (
            <li key={c.label}>
              <p className="text-sm text-ink-muted">{c.label}</p>
              <p className="mt-0.5 flex items-center gap-2 font-semibold">
                <span className={cx("size-2.5 shrink-0 rounded-full", c.ok ? "bg-mint-fg" : "bg-amber-fg")} aria-hidden />{c.value}
              </p>
              <p className="text-sm text-ink-muted">{c.note}</p>
            </li>
          ))}
        </ul>
        <TestAlert />
      </CollapsibleCard>

      {later.length > 0 && (
        <CollapsibleCard title="Build queue" subtitle={`${later.length} to build, in order`} icon={Hammer}
          badge={later.some((g) => g.blocks) ? <Badge tone="rose">{plural(later.filter((g) => g.blocks).length, "blocker")}</Badge> : undefined}>
          <ol className="divide-y divide-line">{later.map((g, n) => <GapRow key={g.id} gap={g} place={n + 2} />)}</ol>
        </CollapsibleCard>
      )}

      {waiting.length > 0 && (
        <CollapsibleCard title="Waiting on" subtitle={`${waiting.length} for people to decide`} icon={Hourglass}
          badge={waiting.some((g) => g.blocks) ? <Badge tone="rose">{plural(waiting.filter((g) => g.blocks).length, "blocker")}</Badge> : undefined}>
          <ul className="divide-y divide-line">{waiting.map((g) => <GapRow key={g.id} gap={g} />)}</ul>
        </CollapsibleCard>
      )}

      <CollapsibleCard title="Done" subtitle={`${done.length} finished`} icon={CheckCircle2}>
        <ul className="divide-y divide-line">{done.map((g) => <GapRow key={g.id} gap={g} />)}</ul>
      </CollapsibleCard>
    </main>
  );
}
