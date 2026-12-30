import { createClient } from "@/lib/supabase/server";
import { openaiReady } from "@/lib/openai";
import { formatDateTime } from "@/lib/format";

const FEATURE: Record<string, string> = { assistant: "Ask Sparkle (customer questions)", describe: "Product descriptions", insights: "Report summaries", studio_photo: "Studio pictures" };
const usd = (n: number) => `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.01 ? 4 : 2 })}`;

/** This month's AI use (ai_usage): estimated spend against the limit, by feature, and the last failure. */
export async function AiUsage({ limit }: { limit: number }) {
  const supabase = await createClient();
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  const { data } = await supabase.from("ai_usage").select("feature, status, cost_usd, from_cache, error, created_at")
    .gte("created_at", monthStart).order("created_at", { ascending: false }).limit(5000);
  const rows = (data ?? []) as { feature: string; status: string; cost_usd: number; from_cache: boolean; error: string | null; created_at: string }[];
  const spent = rows.reduce((a, r) => a + Number(r.cost_usd), 0);
  const failed = rows.filter((r) => r.status === "failed");
  return (
    <div className="space-y-3 px-4 py-3 text-[15px] sm:px-5">
      {!openaiReady() && <p className="rounded-xl bg-amber-bg p-3 text-sm text-amber-fg">Not set up yet: add OPENAI_API_KEY in the hosting settings, then redeploy.</p>}
      <p><strong>{usd(spent)}</strong> of {usd(limit)} used this month (estimated).</p>
      <div className="h-2 overflow-hidden rounded-full bg-surface" role="img" aria-label={`${limit ? Math.min(100, Math.round((spent / limit) * 100)) : 100}% of the monthly limit used`}>
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${limit ? Math.min(100, (spent / limit) * 100) : 100}%` }} />
      </div>
      <ul className="divide-y divide-line text-sm">
        {Object.entries(FEATURE).map(([key, label]) => {
          const mine = rows.filter((r) => r.feature === key && r.status === "done");
          const saved = mine.filter((r) => r.from_cache).length;
          return (
            <li key={key} className="flex flex-wrap justify-between gap-x-4 py-2">
              <span className="font-semibold">{label}</span>
              <span className="text-ink-muted">{mine.length - saved} made{saved > 0 && `, ${saved} answered from memory at no cost`} · {usd(mine.reduce((a, r) => a + Number(r.cost_usd), 0))}</span>
            </li>
          );
        })}
      </ul>
      {failed[0] && <p className="text-sm text-ink-muted">{failed.length} not completed this month. Last: {formatDateTime(failed[0].created_at)}. {failed[0].error}</p>}
      <p className="text-sm text-ink-muted">Each staff member may ask 60 times an hour (30 studio pictures); a shop visitor may type 10 questions an hour. Product suggestions, stock alerts and the Suggestions page do not use AI.</p>
    </div>
  );
}
