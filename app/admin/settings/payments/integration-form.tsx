"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Field, cx, inputClass } from "@/components/ui";
import { formatDateTime, kes } from "@/lib/format";
import { notify } from "@/lib/notify";
import { keepValues, safeAction } from "@/lib/safe-action";
import { checkMpesaCode, checkMpesaConnection, savePaymentIntegration, type IntegrationForm } from "../../actions";

type Plain = Pick<IntegrationForm, "environment" | "kind" | "shortcode" | "payTo">;

const Choice = <T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: [T, string][]; onChange: (v: T) => void }) => (
  <fieldset>
    <legend className="mb-1.5 block text-sm font-semibold">{legend}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
          className={cx("h-11 rounded-full border-2 px-4 font-semibold", value === v ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white")}>{label}</button>
      ))}
    </div>
  </fieldset>
);

/** The M-Pesa details. A key box left empty keeps the key in use; a key is never shown again once saved. */
export function IntegrationDetails({ current, keys }: { current: Plain; keys: { key: string; secret: string; passkey: string } }) {
  const [form, setForm] = useState<IntegrationForm>({ ...current, key: "", secret: "", passkey: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof IntegrationForm>(k: K, v: IntegrationForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const secretBox = (k: "key" | "secret" | "passkey", label: string, state: string) => (
    <Field label={label} hint={`${state}. Leave empty to keep it.`}>
      <input className={cx(inputClass, "font-mono")} type="password" autoComplete="off" spellCheck={false} value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder="Type a new one to replace it" />
    </Field>
  );
  const toSandbox = form.environment === "sandbox" && current.environment !== "sandbox";

  const submit = keepValues(() => {
    setError(null);
    start(async () => {
      const res = await safeAction(() => savePaymentIntegration(form));
      if (!res.ok) { setError(res.error); return; }
      setForm((f) => ({ ...f, key: "", secret: "", passkey: "" }));
      notify("M-Pesa details saved."); router.refresh();
    });
  });

  return (
    <form method="post" onSubmit={submit} className="space-y-5 text-[15px]">
      <div className="grid gap-5 sm:grid-cols-2">
        <Choice legend="Safaricom" value={form.environment} onChange={(v) => set("environment", v)} options={[["production", "Live"], ["sandbox", "Sandbox (practice)"]]} />
        <Choice legend="Customers pay by" value={form.kind} onChange={(v) => set("kind", v)} options={[["till", "Buy Goods (till)"], ["paybill", "Pay Bill"]]} />
      </div>
      {toSandbox && <p className="rounded-xl bg-amber-bg px-4 py-3 text-amber-fg" role="status">In Sandbox no real money moves. Customers cannot pay by M-Pesa until this is back on Live.</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={form.kind === "till" ? "Store number" : "Paybill number"} hint={form.kind === "till" ? "The number Safaricom approved for the app. Not always the till number." : "The business number customers enter."}>
          <input className={cx(inputClass, "font-mono")} inputMode="numeric" required value={form.shortcode} onChange={(e) => set("shortcode", e.target.value)} />
        </Field>
        {form.kind === "till" && (
          <Field label="Till number" hint="The number customers pay. It shows at the POS.">
            <input className={cx(inputClass, "font-mono")} inputMode="numeric" required value={form.payTo} onChange={(e) => set("payTo", e.target.value)} />
          </Field>
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {secretBox("key", "Consumer Key", keys.key)}
        {secretBox("secret", "Consumer Secret", keys.secret)}
        {secretBox("passkey", "Passkey", keys.passkey)}
      </div>
      {error && <p className="rounded-xl bg-rose-bg px-4 py-3 text-rose-fg" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Checking with Safaricom…" : "Save M-Pesa details"}</Button>
        <p className="text-sm text-ink-muted">The keys are checked with Safaricom before anything is saved.</p>
      </div>
    </form>
  );
}

/** Asks Safaricom whether the keys in use are accepted. Sends no payment. */
export function ConnectionCheck() {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <Button variant="secondary" size="sm" disabled={pending}
        onClick={() => start(async () => {
          const res = await safeAction(() => checkMpesaConnection());
          setMessage(res.ok ? { ok: true, text: "Safaricom accepted the keys." } : { ok: false, text: res.error });
        })}>{pending ? "Checking…" : "Check connection"}</Button>
      {message && <p className={cx("rounded-xl px-4 py-3", message.ok ? "bg-mint-bg text-mint-fg" : "bg-rose-bg text-rose-fg")} role="status">{message.text}</p>}
    </div>
  );
}

/** Has Safaricom reported a payment with this code to the system? Only reads. */
export function CodeCheck() {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const submit = keepValues(() => {
    setMessage(null);
    start(async () => {
      const res = await safeAction(() => checkMpesaCode(code));
      if (!res.ok) { setMessage({ ok: false, text: res.error }); return; }
      setMessage(res.data.found
        ? { ok: true, text: `Safaricom reported ${code.trim().toUpperCase()}: ${kes(res.data.amount ?? 0)}${res.data.at ? `, ${formatDateTime(res.data.at)}` : ""}.` }
        : { ok: false, text: `Safaricom has not reported a payment with code ${code.trim().toUpperCase()} to the system.` });
    });
  });
  return (
    <form method="post" onSubmit={submit} className="space-y-3">
      <Field label="M-Pesa code">
        <input className={cx(inputClass, "font-mono uppercase")} value={code} onChange={(e) => setCode(e.target.value)} maxLength={10} autoCapitalize="characters" spellCheck={false} placeholder="e.g. VA1BX8X1S6" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending || code.trim().length !== 10}>{pending ? "Checking…" : "Check this code"}</Button>
      {message && <p className={cx("rounded-xl px-4 py-3", message.ok ? "bg-mint-bg text-mint-fg" : "bg-rose-bg text-rose-fg")} role="status">{message.text}</p>}
    </form>
  );
}
