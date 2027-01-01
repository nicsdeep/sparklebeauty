"use client";

import { useRef, useState } from "react";
import { Camera, Check, ImagePlus, SendHorizontal, X } from "lucide-react";
import { shrink } from "@/components/admin/photo-manager";
import { Button, cx, inputClass } from "@/components/ui";
import { keepValues, safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";
import { SUPPORT_TOPICS, pageName, type SupportTopic } from "@/lib/support";
import { createClient } from "@/lib/supabase/client";
import { developerHelpLink, replySupport, sendSupport, solveSupport } from "./actions";

const MAX_PICTURES = 4;
type Picture = { id: string; blob: Blob; preview: string };

/**
 * The help form (Nicholas, 2026-12-31): what the problem is about, what happened, and pictures
 * of it: pasted screenshots, files from the device, or a photo taken now. The name, role, page
 * and time are filled in. `to="admin"` sends it to the Admin inside the system; `to="developer"`
 * (the Admin's own form) opens WhatsApp to the developer with the words and a link to each picture.
 */
export function AskForm({ who, page, userId, to }: { who: string; page: string; userId: string; to: "admin" | "developer" }) {
  const [topic, setTopic] = useState<SupportTopic | "">("");
  const [message, setMessage] = useState("");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // If the browser stops WhatsApp from opening by itself, the link is offered to press.
  const [link, setLink] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  async function addPictures(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    const room = MAX_PICTURES - pictures.length;
    if (room <= 0) { setNote({ ok: false, text: `You can add up to ${MAX_PICTURES} pictures.` }); return; }
    try {
      const made = await Promise.all(images.slice(0, room).map(async (f) => {
        const blob = await shrink(f);
        return { id: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) };
      }));
      setPictures((p) => [...p, ...made]);
      setNote(images.length > room ? { ok: false, text: `Only ${MAX_PICTURES} pictures can be added; the rest were left out.` } : null);
    } catch { setNote({ ok: false, text: "That picture could not be read. Try another one." }); }
  }
  const remove = (id: string) => setPictures((p) => p.filter((x) => { if (x.id === id) URL.revokeObjectURL(x.preview); return x.id !== id; }));

  async function send() {
    if (!topic) { setNote({ ok: false, text: "Choose what the problem is about." }); return; }
    setBusy(true); setNote(null); setLink("");
    try {
      // Pictures go to the person's own private folder first; the message then carries their paths.
      const supabase = createClient();
      const paths: string[] = [];
      for (const p of pictures) {
        const path = `${userId}/${p.id}.jpg`;
        const { error } = await supabase.storage.from("support").upload(path, p.blob, { contentType: "image/jpeg", upsert: true });
        if (error) throw new Error("A picture could not be sent. Check the connection and try again.");
        paths.push(path);
      }
      if (to === "developer") {
        const res = await safeAction(() => developerHelpLink(topic, message, page, paths));
        if (!res.ok) { setNote({ ok: false, text: res.error }); return; }
        const opened = window.open(res.data, "_blank", "noopener");
        setLink(opened ? "" : res.data);
        setNote({ ok: true, text: opened ? "WhatsApp is open with your message. Press send there." : "Your message is ready. Press the green button to open WhatsApp." });
      } else {
        const res = await safeAction(() => sendSupport(topic, message, page, paths));
        if (!res.ok) { setNote({ ok: false, text: res.error }); return; }
        setNote({ ok: true, text: "Sent. The Admin has been told and will answer here." });
      }
      pictures.forEach((p) => URL.revokeObjectURL(p.preview));
      setMessage(""); setTopic(""); setPictures([]);
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message || "Something went wrong. Please try again." });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={keepValues(send)} className="space-y-4"
      onPaste={(e) => { const files = [...e.clipboardData.files]; if (files.some((f) => f.type.startsWith("image/"))) { e.preventDefault(); addPictures(files); } }}>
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
      <div>
        <p className="mb-1.5 text-sm font-semibold">Pictures <span className="font-normal text-ink-muted">(optional, up to {MAX_PICTURES})</span></p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}><ImagePlus className="size-4" /> Add a picture</Button>
          <Button type="button" variant="secondary" onClick={() => cameraRef.current?.click()}><Camera className="size-4" /> Take a photo</Button>
        </div>
        <p className="mt-1.5 text-sm text-ink-muted">You can also paste a screenshot here (Ctrl + V).</p>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden aria-label="Add a picture" onChange={(e) => { addPictures([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo" onChange={(e) => { addPictures([...(e.target.files ?? [])]); e.target.value = ""; }} />
        {pictures.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Pictures to send">
            {pictures.map((p, n) => (
              <li key={p.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt={`Picture ${n + 1}`} className="size-24 rounded-xl border border-line object-cover" />
                <button type="button" onClick={() => remove(p.id)} aria-label={`Remove picture ${n + 1}`}
                  className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full border border-line bg-white text-ink shadow"><X className="size-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="rounded-xl bg-surface px-3.5 py-2.5 text-sm text-ink-muted">
        Sent with your message: <strong className="text-ink">{who}</strong> · <strong className="text-ink">{pageName(page || null)}</strong> · <strong className="text-ink">the time now</strong>
      </p>
      {note && <p role={note.ok ? "status" : "alert"} className={cx("text-sm font-semibold", note.ok ? "text-mint-fg" : "text-rose-fg")}>{note.text}</p>}
      {link && <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-mint-fg px-5 font-bold text-white"><SendHorizontal className="size-5" /> Open WhatsApp</a>}
      <Button type="submit" size="lg" disabled={busy || message.trim().length < 2}><SendHorizontal className="size-5" /> {busy ? "Sending…" : to === "developer" ? "Send on WhatsApp" : "Send to Admin"}</Button>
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
    if (!res.ok) return setError(res.error);
    notify(kind === "reply" ? "Message sent." : "Marked solved.");
    if (kind === "reply") setBody("");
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
