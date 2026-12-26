import type { Metadata } from "next";
import Link from "next/link";
import { Activity, CheckCircle2, ChevronLeft, CircleAlert, ClipboardCheck, Hourglass, ListTodo } from "lucide-react";
import { Badge, Card, PageHeader, cx } from "@/components/ui";
import { Stat, StatGrid } from "@/components/admin/charts";
import { requireStaff } from "@/lib/auth";
import { loadCompleteness, scoreOf, type Gap, type GapStatus } from "@/lib/completeness";
import { createClient } from "@/lib/supabase/server";
import { getStoreSettings } from "@/lib/store";

export const metadata: Metadata = { title: "System health and completeness", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TONE: Record<GapStatus, "mint" | "amber" | "rose" | "neutral"> = { Done: "mint", Partial: "amber", Open: "rose", Waiting: "neutral" };
type Check = { label: string; value: string; ok: boolean; note: string };

/** Live, read-only checks. Each one says what it found; none changes anything. */
async function healthChecks(): Promise<Check[]> {
  const supabase = await createClient();
  const started = Date.now();
  const count = (q: PromiseLike<{ count: number | null; error: unknown }>) => q.then((r) => (r.error ? null : r.count ?? 0));
  const [active, stock, etims, unmatched, waiting, store] = await Promise.all([
    count(supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true)),
    supabase.rpc("admin_stock_alert_counts").single<{ out_of_stock: number; low_stock: number }>().then((r) => r.data),
    count(supabase.from("invoices").select("id", { count: "exact", head: true }).eq("etims_status", "pending").eq("is_test", false)),
    count(supabase.from("payment_transactions").select("id", { count: "exact", head: true }).eq("status", "unmatched")),
    count(supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending").eq("is_test", false)),
    getStoreSettings(),
  ]);
  const ms = Date.now() - started;
  const n = (v: number | null) => (v === null ? "Could not read" : v.toLocaleString("en-KE"));
  return [
    { label: "Database", value: active === null ? "Not answering" : "Answering", ok: active !== null, note: `${ms.toLocaleString("en-KE")} ms for these checks` },
    { label: "M-Pesa at checkout", value: store.mpesa_live ? "Live" : "Test mode", ok: store.mpesa_live, note: store.mpesa_live ? "Real payments are taken" : "Payments are simulated; no money moves" },
    { label: "M-Pesa payments to match", value: n(unmatched), ok: unmatched === 0, note: "Admin, Payments" },
    { label: "New orders waiting", value: n(waiting), ok: waiting === 0, note: "Admin, Orders" },
    { label: "Invoices not yet sent to KRA", value: n(etims), ok: etims === 0, note: "eTIMS is not connected" },
    { label: "Out of stock or running low", value: stock ? `${n(stock.out_of_stock)} out, ${n(stock.low_stock)} low` : "Could not read", ok: !!stock && stock.out_of_stock + stock.low_stock === 0, note: `Of ${n(active)} products on sale` },
  ];
}

function GapRow({ gap }: { gap: Gap }) {
  return (
    <li className="flex flex-col gap-1.5 px-3 py-3 sm:flex-row sm:items-start sm:gap-3 sm:px-4">
      <span className="w-10 shrink-0 text-sm font-semibold tabular-nums text-ink-muted">{gap.id}</span>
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

export default async function CompletenessPage() {
  await requireStaff();
  const [sections, checks] = await Promise.all([Promise.resolve(loadCompleteness()), healthChecks()]);
  const gaps = sections.flatMap((s) => s.gaps);
  const left = gaps.filter((g) => g.status !== "Done");
  const blockers = left.filter((g) => g.blocks);
  const waiting = left.filter((g) => g.waitingOn);
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);

  return (
    <main className="mx-auto max-w-[1200px] space-y-4 px-4 py-5 lg:space-y-5 lg:px-8 lg:py-6">
      <PageHeader icon={ClipboardCheck} title="System health and completeness"
        subtitle={<>Order to cash: what is done and what remains. This page shows <code>docs/COMPLETENESS.md</code>{commit ? <>, version {commit}</> : null}.</>}
        back={<Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"><ChevronLeft className="size-4" aria-hidden /> Back to Admin</Link>} />

      <StatGrid>
        <Stat label="Complete" value={`${scoreOf(gaps)}%`} note="by size of each item" icon={CheckCircle2} iconTone="bg-mint-bg text-mint-fg" />
        <Stat label="Items done" value={`${gaps.length - left.length} of ${gaps.length}`} icon={ListTodo} />
        <Stat label="Blocking go-live" value={String(blockers.length)} tone={blockers.length ? "rose" : undefined} icon={CircleAlert} iconTone="bg-rose-bg text-rose-fg" />
        <Stat label="Waiting on a decision" value={String(waiting.length)} note="not on the software" icon={Hourglass} iconTone="bg-amber-bg text-amber-fg" />
      </StatGrid>

      <section aria-labelledby="health">
        <h2 id="health" className="mb-2.5 flex items-center gap-2 text-base font-semibold"><Activity className="size-5 text-brand-600" aria-hidden /> Health now</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          {checks.map((c) => (
            <Card key={c.label} className="p-3 sm:p-4">
              <p className="text-sm text-ink-muted">{c.label}</p>
              <p className="mt-1 flex items-center gap-2 font-semibold">
                <span className={cx("size-2.5 shrink-0 rounded-full", c.ok ? "bg-mint-fg" : "bg-amber-fg")} aria-hidden />{c.value}
              </p>
              <p className="mt-0.5 text-sm text-ink-muted">{c.note}</p>
            </Card>
          ))}
        </div>
      </section>

      {blockers.length > 0 && (
        <section aria-labelledby="blockers">
          <h2 id="blockers" className="mb-2.5 text-base font-semibold">Must close before go-live ({blockers.length})</h2>
          <Card className="p-0"><ul className="divide-y divide-line">{blockers.map((g) => <GapRow key={g.id} gap={g} />)}</ul></Card>
        </section>
      )}

      {sections.map((s) => (
        <section key={s.title} aria-label={s.title}>
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">{s.title}</h2>
            <Badge tone={scoreOf(s.gaps) === 100 ? "mint" : "neutral"}>{scoreOf(s.gaps)}% · {s.gaps.filter((g) => g.status === "Done").length} of {s.gaps.length}</Badge>
          </div>
          <Card className="p-0"><ul className="divide-y divide-line">{s.gaps.map((g) => <GapRow key={g.id} gap={g} />)}</ul></Card>
        </section>
      ))}
    </main>
  );
}
