"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button, Card, CardBody, CardHeader } from "@/components/ui";
import { useCan } from "@/components/admin/perms";
import { safeAction } from "@/lib/safe-action";
import type { ReportParams } from "@/lib/report-types";
import { summariseReport } from "../actions";

/**
 * The report on screen in plain words, written by AI only when asked (never on opening the page).
 * The server reads the figures again from the same report; the same figures are answered from the
 * cache. The Admin may also ask for a more detailed summary, which uses the dearer model.
 */
export function ReportInsight() {
  const params = useSearchParams();
  const can = useCan();
  const [busy, setBusy] = useState<null | "plain" | "detailed">(null);
  const [points, setPoints] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The summary belongs to the dates, tab and filters it was made for.
  const [madeFor, setMadeFor] = useState("");
  const now = params.toString();

  async function explain(detailed: boolean) {
    setBusy(detailed ? "detailed" : "plain"); setError(null);
    const res = await safeAction(() => summariseReport(Object.fromEntries(params) as ReportParams, detailed));
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    setPoints(res.data.points); setMadeFor(now);
  }
  const shown = madeFor === now ? points : null;

  return (
    <Card className="no-print">
      <CardHeader icon={Sparkles} title="In plain words" />
      <CardBody className="space-y-3 text-[15px]">
        {shown
          ? <ul className="list-disc space-y-1.5 pl-5">{shown.map((t) => <li key={t}>{t}</li>)}</ul>
          : <p className="text-ink-muted">A short summary of this report, written by AI from the figures on this page.</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => explain(false)} disabled={!!busy}>
            {busy === "plain" && <Loader2 className="size-4 animate-spin" />} {busy === "plain" ? "Writing…" : shown ? "Write again" : "Explain this report"}
          </Button>
          {can("settings.shop") && (
            <Button size="sm" variant="ghost" onClick={() => explain(true)} disabled={!!busy} title="Uses the dearer model set in Settings">
              {busy === "detailed" && <Loader2 className="size-4 animate-spin" />} {busy === "detailed" ? "Writing…" : "More detailed (costs more)"}
            </Button>
          )}
        </div>
        {shown && <p className="text-sm text-ink-muted">Written by AI. The tables below are the record; check any figure against them.</p>}
        {error && <p className="text-sm text-rose-fg" role="alert">{error}</p>}
      </CardBody>
    </Card>
  );
}
