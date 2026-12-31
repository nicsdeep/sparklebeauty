"use client";

import { useState } from "react";
import { Check, SendHorizontal } from "lucide-react";
import { Button, cx, inputClass } from "@/components/ui";
import { keepValues, safeAction } from "@/lib/safe-action";
import { SUPPORT_TOPICS, pageName, type SupportTopic } from "@/lib/support";
import { replySupport, sendSupport, solveSupport } from "./actions";

/** "Report a problem": what it is about, what happened, and (filled in for them) who, where and when. */
export function AskForm({ who, page }: { who: string; page: string }) {
  const [topic, setTopic] = useState<SupportTopic | "">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send() {
    if (!topic) { setNote({ ok: false, text: "Choose what the problem is about." }); return; }
    setBusy(true); setNote(null);
    const res = await safeAction(() => sendSupport(topic, message, page));
    setBusy(false);
    if (res.ok) { setMessage(""); setTopic(""); setNote({ ok: true, text: "Sent. The Admin has been told and will answer here." }); }
    else setNote({ ok: false, text: res.error });
  }

  return (
    <form onSubmit={keepValues(send)} className="space-y-4">
      <div role="radiogroup" aria-label="What is the problem about?">
        <p className="mb-1.5 text-sm font-semibold">What is the problem about?</p>
        <div className="flex flex-wrap gap-2">
          {SUPPORT_TOPICS.map(([key, label]) => (
            <button key={key} type="button" role="radio" aria-checked={topic === key} onClick={() => setTopic(key)}
              className={cx("min-h-11 rounded-full border px-4 text-sm font-bold", topic === key ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white text-ink hover:border-brand-200")}>{label}</button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">Tell us what happened</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} rows={4} required
          className={cx(inputClass, "h-auto py-2.5")} placeholder="e.g. The customer paid by M-Pesa but the POS still says waiting for payment." />
      </label>
      <p className="rounded-xl bg-surface px-3.5 py-2.5 text-sm text-ink-muted">
        Sent with your message: <strong className="text-ink">{who}</strong> · <strong className="text-ink">{pageName(page || null)}</strong> · <strong className="text-ink">the time now</strong>
      </p>
      {note && <p role={note.ok ? "status" : "alert"} className={cx("text-sm font-semibold", note.ok ? "text-mint-fg" : "text-rose-fg")}>{note.text}</p>}
      <Button type="submit" size="lg" disabled={busy || message.trim().length < 2}><SendHorizontal className="size-5" /> {busy ? "Sending…" : "Send to Admin"}</Button>
    </form>
  );
}

/** Under a thread: write another message; whoever may answer can also mark it solved. */
export function ReplyForm({ requestId, canSolve, solved, label }: { requestId: string; canSolve: boolean; solved: boolean; label: string }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<"" | "reply" | "solve">("");
  const [error, setError] = useState("");

  async function run(kind: "reply" | "solve") {
    setBusy(kind); setError("");
    const res = await safeAction(() => (kind === "reply" ? replySupport(requestId, body) : solveSupport(requestId)));
    setBusy("");
    if (!res.ok) setError(res.error); else if (kind === "reply") setBody("");
  }

  return (
    <form onSubmit={keepValues(() => run("reply"))} className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} aria-label={label} placeholder={label} className={cx(inputClass, "h-11 min-w-0 flex-1 basis-56")} />
        <Button type="submit" disabled={!!busy || body.trim().length < 2}>{busy === "reply" ? "Sending…" : "Send"}</Button>
        {canSolve && !solved && (
          <Button type="button" variant="secondary" onClick={() => run("solve")} disabled={!!busy}><Check className="size-4" /> {busy === "solve" ? "Saving…" : "Mark as solved"}</Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-rose-fg">{error}</p>}
    </form>
  );
}
