import { createClient } from "@/lib/supabase/server";
import { openaiReady } from "@/lib/openai";
import { formatDateTime } from "@/lib/format";

/** Studio pictures made with OpenAI in the last 30 days (ai_usage): how many, by whom, and what went wrong. */
export async function AiUsage() {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data } = await supabase.from("ai_usage").select("status, total_tokens, error, created_at, actor:profiles(full_name)")
    .gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
  const rows = (data ?? []) as unknown as { status: string; total_tokens: number | null; error: string | null; created_at: string; actor: { full_name: string | null } | null }[];
  const done = rows.filter((r) => r.status === "done");
  const failed = rows.filter((r) => r.status === "failed");
  const by = new Map<string, number>();
  for (const r of done) by.set(r.actor?.full_name ?? "Someone", (by.get(r.actor?.full_name ?? "Someone") ?? 0) + 1);
  const tokens = rows.reduce((a, r) => a + (r.total_tokens ?? 0), 0);
  return (
    <div className="space-y-3 px-4 py-3 text-[15px] sm:px-5">
      {!openaiReady() && <p className="rounded-xl bg-amber-bg p-3 text-sm text-amber-fg">Not set up yet: add OPENAI_API_KEY in the hosting settings, then redeploy.</p>}
      <p>
        <strong>{done.length}</strong> studio {done.length === 1 ? "picture" : "pictures"} made in the last 30 days
        {failed.length > 0 && <>, <strong>{failed.length}</strong> not completed</>}.
        {tokens > 0 && <span className="text-ink-muted"> OpenAI counted {tokens.toLocaleString("en-KE")} tokens for them; the amount charged is on the OpenAI billing page.</span>}
      </p>
      {by.size > 0 && (
        <ul className="text-sm text-ink-muted">
          {[...by].sort((a, b) => b[1] - a[1]).map(([name, n]) => <li key={name}>{name}: {n}</li>)}
        </ul>
      )}
      {failed[0] && <p className="text-sm text-ink-muted">Last one not completed: {formatDateTime(failed[0].created_at)}. {failed[0].error}</p>}
      <p className="text-sm text-ink-muted">Limits: 30 pictures a person in an hour and 300 for the shop in a day. Who may make them is set in Team, Roles and Permissions.</p>
    </div>
  );
}
