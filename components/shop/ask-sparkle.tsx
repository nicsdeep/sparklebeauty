"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, SendHorizontal, Sparkles, X } from "lucide-react";
import { QuickAdd } from "@/components/shop/card-actions";
import { ProductImage } from "@/components/shop/product-image";
import { WhatsAppLogo } from "@/components/shop/social-icons";
import { useSparkleAi } from "@/components/shop/sparkle-ai";
import { useStore } from "@/components/store-provider";
import { cx } from "@/components/ui";
import { kes } from "@/lib/format";
import { keepValues, safeAction } from "@/lib/safe-action";
import { askAnswer, whatsappHref, type AskTopic } from "@/lib/store-types";
import { askSparkle, type AskReply } from "@/app/(shop)/actions";

type Message = { from: "customer" | "sparkle"; text: string; products?: AskReply["products"]; stock?: AskReply["stock"]; search?: string };

const HELLO = "Hello. What can I help you find today?";
// Answered from Settings on the spot: no AI, no waiting, no cost.
const READY: [AskTopic, string][] = [["delivery", "Delivery"], ["pay", "How to pay"], ["hours", "Opening hours"]];

/**
 * "Sparkle AI", the shop's chat assistant (on screen "Ask Sparkle" until 2026-12-31). It is opened
 * by the Sparkle AI button beside every search box (components/shop/sparkle-ai.tsx). A typed
 * question goes to the server (askSparkle), which shows real products in stock and the shop's own
 * facts; the three ready questions are answered here from Settings. The chat lives only while the
 * shop is open in this tab: nothing is stored. A person on WhatsApp is always one tap away.
 */
export function AskSparkle() {
  const store = useStore();
  const { open, setOpen } = useSparkleAi()!;
  const [messages, setMessages] = useState<Message[]>([{ from: "sparkle", text: HELLO }]);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // Whatever opened the chat (a Sparkle AI button beside a search box) gets the focus back.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => { if (open) end.current?.scrollIntoView({ block: "end" }); }, [open, messages, busy]);
  const close = useCallback(() => { setOpen(false); opener.current?.focus(); }, [setOpen]);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    input.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  const say = (m: Message) => setMessages((all) => [...all, m]);
  const ready = (topic: AskTopic, label: string) => { say({ from: "customer", text: label }); say({ from: "sparkle", text: askAnswer(topic, store) }); };

  async function ask() {
    const question = text.trim();
    if (!question || busy) return;
    // The last few messages give "a cheaper one" its meaning; the server cuts them short again.
    const earlier = messages.slice(1).slice(-6).map((m) => ({ role: m.from === "customer" ? "user" as const : "assistant" as const, content: m.text }));
    setText(""); say({ from: "customer", text: question }); setBusy(true);
    // The products on screen are the latest ones a search found: "which is best?" is about them,
    // and "show me others" leaves out every product already shown in this chat.
    const last = [...messages].reverse().find((m) => m.search && m.products?.length);
    const seen = [...new Set(messages.flatMap((m) => m.products?.map((p) => p.id) ?? []))];
    const res = await safeAction(() => askSparkle(question, earlier, last?.products?.map((p) => p.id) ?? [], last?.search ?? "", seen));
    setBusy(false);
    say(res.ok ? { from: "sparkle", ...res.data } : { from: "sparkle", text: res.error });
    input.current?.focus({ preventScroll: true });
  }

  const whatsapp = store.whatsapp_number && (
    <a href={whatsappHref(store.whatsapp_number, `Hi ${store.name}, I'd like help with…`)} target="_blank" rel="noopener"
      className="inline-flex items-center gap-2 self-start rounded-full bg-mint-solid px-3.5 py-2 text-sm font-bold text-white">
      <WhatsAppLogo className="size-4" /> Talk to a person on WhatsApp
    </a>
  );

  return (
    <>
      {open && (
        // The size of a phone chat, at the right (Nicholas, 2026-12-31): a sheet over the lower part
        // of a phone's screen, a small window above the WhatsApp button on anything wider.
        <div role="dialog" aria-label="Sparkle AI, the shop's assistant"
          className="fixed inset-x-0 bottom-0 z-[55] flex h-[82dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-white shadow-2xl md:inset-x-auto md:bottom-24 md:right-4 md:h-[min(34rem,calc(100dvh-8rem))] md:w-[22.5rem] md:rounded-2xl">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full border border-brand-200 bg-brand-50 text-brand-600"><Sparkles className="size-5" aria-hidden /></span>
            <div className="min-w-0">
              <p className="font-bold leading-tight">Sparkle AI</p>
              <p className="text-xs font-bold text-mint-fg">AI assistant, here to help</p>
            </div>
            <button type="button" onClick={close} aria-label="Close Sparkle AI" className="ml-auto grid size-11 place-items-center rounded-full text-ink-muted hover:bg-surface"><X className="size-5" /></button>
          </div>

          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-3" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className="contents">
                <p className={cx("max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[15px]",
                  m.from === "customer" ? "self-end rounded-br-md bg-brand-600 text-white" : "self-start rounded-bl-md bg-surface")}>{m.text}</p>
                {m.products?.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-2">
                    <Link href={`/product/${p.slug}`} onClick={close} className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="w-14 shrink-0 overflow-hidden rounded-xl"><ProductImage category={p.category.slug} name={p.name} image={p.image} size="sm" /></span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm font-bold leading-snug">{p.name}</span>
                        <span className="font-bold text-brand-600">{new Set(p.variants.map((v) => v.price)).size > 1 ? "From " : ""}{kes(p.variants[0]?.price)}</span>
                      </span>
                    </Link>
                    <QuickAdd product={p} stock={m.stock ?? {}} />
                  </div>
                ))}
                {m.products && m.search && (
                  <Link href={`/shop?q=${encodeURIComponent(m.search)}`} onClick={close} className="self-start text-sm font-bold text-brand-700 underline underline-offset-2">See all for “{m.search}”</Link>
                )}
              </div>
            ))}
            {busy && <p className="inline-flex items-center gap-2 self-start rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 text-[15px] text-ink-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Looking…</p>}
            {messages.length > 1 && !busy && whatsapp}
            <div ref={end} />
          </div>

          <div className="border-t border-line bg-white px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
            <div className="flex gap-2 overflow-x-auto pb-2">
              {READY.map(([topic, label]) => (
                <button key={topic} type="button" onClick={() => ready(topic, label)}
                  className="h-11 shrink-0 rounded-full border border-brand-600 bg-white px-3.5 text-sm font-bold text-brand-700 hover:bg-brand-50">{label}</button>
              ))}
            </div>
            <form onSubmit={keepValues(ask)} className="flex gap-2">
              <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Type your question…" aria-label="Your question" enterKeyHint="send"
                className="h-11 min-w-0 flex-1 rounded-full border border-line px-4 text-base outline-none focus:border-brand-600" />
              <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-600 text-white disabled:bg-brand-200"><SendHorizontal className="size-5" /></button>
            </form>
            <p className="pt-1.5 text-center text-xs text-ink-muted">AI finds the products; prices and stock come from our shop.</p>
          </div>
        </div>
      )}
    </>
  );
}
