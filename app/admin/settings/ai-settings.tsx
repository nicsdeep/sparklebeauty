"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, inputClass } from "@/components/ui";
import { keepValues, safeAction } from "@/lib/safe-action";
import { saveAiSettings } from "../actions";

export type AiSettingsRow = {
  enabled: boolean; default_model: string; complex_model: string; image_model: string; monthly_limit_usd: number;
  describe_on: boolean; studio_on: boolean; insights_on: boolean; assistant_on: boolean;
};

const SWITCHES = [
  ["enabled", "AI is on", "Off stops every AI request at once."],
  ["assistant_on", "Ask Sparkle", "The chat assistant customers see on the shop."],
  ["describe_on", "Product descriptions", "The Write with AI button on a product."],
  ["insights_on", "Report summaries", "In plain words, on the Reports page."],
  ["studio_on", "Studio pictures", "The sparkle button on a product photo."],
] as const;

/** The AI's switches, models and monthly spending limit (ai_settings). Saved by the Admin; no redeploy needed. */
export function AiSettingsForm({ settings }: { settings: AiSettingsRow }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = (form: FormData) => start(async () => {
    setNote(null);
    const res = await safeAction(() => saveAiSettings(form));
    setNote(res.ok ? { ok: true, text: "Saved. It applies from the next request." } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
  });
  return (
    <form onSubmit={keepValues(save)} className="space-y-4 border-t border-line px-4 py-4 text-[15px] sm:px-5">
      <div className="space-y-2">
        {SWITCHES.map(([name, label, hint]) => (
          <label key={name} className="flex items-start gap-3">
            <input type="checkbox" name={name} defaultChecked={settings[name]} className="mt-1 size-4 accent-brand-600" />
            <span><span className="font-semibold">{label}</span> <span className="text-ink-muted">{hint}</span></span>
          </label>
        ))}
      </div>
      <Field label="Stop when this month's spending reaches (US dollars)" hint="An estimate from OpenAI's price list. The amount charged is on the OpenAI billing page.">
        <input name="monthly_limit_usd" type="number" min={0} max={10000} step="0.01" required defaultValue={settings.monthly_limit_usd} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Everyday model" hint="Used for everything unless stated.">
          <input name="default_model" required defaultValue={settings.default_model} className={inputClass} autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label="Detailed model" hint="Costs more. Only when the Admin asks.">
          <input name="complex_model" required defaultValue={settings.complex_model} className={inputClass} autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label="Picture model" hint="Draws studio pictures.">
          <input name="image_model" required defaultValue={settings.image_model} className={inputClass} autoCapitalize="none" spellCheck={false} />
        </Field>
      </div>
      <Button size="sm" disabled={pending}>{pending ? "Saving…" : "Save AI Settings"}</Button>
      {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "text-sm text-mint-fg" : "rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg"}>{note.text}</p>}
    </form>
  );
}
