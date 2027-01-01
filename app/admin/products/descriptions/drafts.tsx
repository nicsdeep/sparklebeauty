"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { ProductImage } from "@/components/shop/product-image";
import { AI_BUSY, AI_DONE_FOR_TODAY } from "@/lib/ai-messages";
import { safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";
import { draftCardLine, keepCardLines, publishCardLines } from "@/app/admin/actions";
import type { WordsRow } from "./data";

const MAX = 150;
type Draft = { text: string; use: boolean };

/**
 * One page of products: draft a line with AI (one product, or the whole page), read and change
 * it, tick the ones to use, and publish. A draft lives only on this screen until it is published;
 * "Keep as it is" marks a product checked without changing its words.
 */
export function Drafts({ rows, checked }: { rows: WordsRow[]; checked: boolean }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [progress, setProgress] = useState("");
  const ticked = rows.filter((r) => drafts[r.id]?.use && drafts[r.id].text.trim().length >= 3);

  const pause = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

  /** One draft. A busy minute is waited out and tried again (three times), so nobody has to press twice. */
  async function draft(id: string): Promise<boolean> {
    for (let attempt = 0; ; attempt += 1) {
      const res = await safeAction(() => draftCardLine(id));
      if (res.ok) { setDrafts((d) => ({ ...d, [id]: { text: res.data, use: true } })); setNote(null); return true; }
      if (res.error !== AI_BUSY || attempt === 3) { setNote({ ok: false, text: res.error === AI_BUSY ? "Sparkle AI is still resting. Try again in a few minutes; what is drafted so far is kept." : res.error }); return false; }
      setNote({ ok: true, text: AI_BUSY });
      await pause(20);
    }
  }
  async function draftOne(id: string) {
    setBusy(id); setNote(null);
    await draft(id);
    setBusy(null);
  }
  // One at a time, a few seconds apart so the AI is not rushed, and it stops at the first refusal
  // (the day's limit, the shop's own hourly or monthly limit, or no connection).
  async function draftPage() {
    const todo = rows.filter((r) => !drafts[r.id]);
    setBusy("page"); setNote(null);
    for (const [i, r] of todo.entries()) {
      setProgress(`Drafting ${i + 1} of ${todo.length}…`);
      if (!(await draft(r.id))) break;
      if (i < todo.length - 1) await pause(4);
    }
    setProgress(""); setBusy(null);
  }
  async function publish() {
    setBusy("publish"); setNote(null);
    const res = await safeAction(() => publishCardLines(ticked.map((r) => ({ id: r.id, text: drafts[r.id].text }))));
    setBusy(null);
    if (!res.ok) return setNote({ ok: false, text: res.error });
    setNote({ ok: true, text: `${res.data} published. They show in the shop now.` });
    router.refresh();
  }
  async function keep(ids: string[]) {
    setBusy("keep"); setNote(null);
    const res = await safeAction(() => keepCardLines(ids));
    setBusy(null);
    if (!res.ok) return setNote({ ok: false, text: res.error });
    notify("Kept as it is.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5 shadow-sm">
        <Button variant="secondary" onClick={draftPage} disabled={!!busy}><Sparkles className="size-4" /> {busy === "page" ? progress || "Drafting…" : "Draft this page with AI"}</Button>
        <Button onClick={publish} disabled={!!busy || !ticked.length}><Check className="size-4" /> {busy === "publish" ? "Publishing…" : `Publish ticked (${ticked.length})`}</Button>
        {note && <p role="status" className={note.ok ? "text-sm font-semibold text-mint-fg" : note.text === AI_DONE_FOR_TODAY ? "text-sm font-semibold text-amber-fg" : "text-sm font-semibold text-rose-fg"}>{note.text}</p>}
      </div>

      {rows.map((r) => {
        const d = drafts[r.id];
        return (
          <Card key={r.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
            <div className="flex min-w-0 flex-1 gap-3">
              <div className="w-16 shrink-0"><ProductImage category="" name={r.name} image={r.image} size="sm" /></div>
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{r.name}</p>
                <p className="text-sm text-ink-muted">{[r.brand, r.category].filter(Boolean).join(" · ")}</p>
                <p className="mt-1 text-sm"><span className="text-ink-muted">In the shop now:</span> {r.current || "nothing"}</p>
              </div>
            </div>
            <div className="min-w-0 sm:w-[46%]">
              {d ? (
                <>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <Badge tone="info"><Sparkles className="size-3.5" /> AI draft</Badge>
                    <span className="text-xs text-ink-muted">{d.text.length} of {MAX}</span>
                  </div>
                  <textarea value={d.text} maxLength={MAX} rows={2} aria-label={`Card description for ${r.name}`}
                    onChange={(e) => setDrafts((all) => ({ ...all, [r.id]: { ...d, text: e.target.value } }))}
                    className="w-full rounded-xl border border-line bg-white px-3 py-2 text-[15px] leading-snug outline-none focus:border-brand-500" />
                  <label className="mt-1 flex min-h-11 items-center gap-2.5 text-[15px] font-semibold">
                    <input type="checkbox" checked={d.use} onChange={(e) => setDrafts((all) => ({ ...all, [r.id]: { ...d, use: e.target.checked } }))} className="size-5 accent-brand-600" />
                    Use this line
                  </label>
                </>
              ) : (
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  <Button variant="secondary" size="sm" onClick={() => draftOne(r.id)} disabled={!!busy}><Sparkles className="size-4" /> {busy === r.id ? "Drafting…" : "Draft with AI"}</Button>
                  {!checked && <Button variant="ghost" size="sm" onClick={() => keep([r.id])} disabled={!!busy}>Keep as it is</Button>}
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
