"use client";

import { useState, useTransition } from "react";
import { Button, Field, inputClass, cx } from "@/components/ui";
import { closeTill } from "../../actions";
import { kes } from "@/lib/format";
import { keepValues, safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";

/** The cashier enters the cash they started with and the cash they counted; the database works out the difference. */
export function CloseForm({ cashSales, cashRefunds }: { cashSales: number; cashRefunds: number }) {
  const [float, setFloat] = useState("");
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Shown as the cashier types; the stored figures are the database's.
  const expected = (Number(float) || 0) + cashSales - cashRefunds;
  const difference = counted === "" ? null : Math.round(((Number(counted) || 0) - expected) * 100) / 100;

  const submit = () => start(async () => {
    setError(null);
    const res = await safeAction(() => closeTill(Number(counted), Number(float) || 0, note));
    if (!res.ok) setError(res.error ?? "Failed");
    else { notify("Shift closed."); setFloat(""); setCounted(""); setNote(""); }
  });

  return (
    <form className="space-y-3 p-4 sm:p-5" onSubmit={keepValues(submit)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cash you started with (KES)" hint="The float in the drawer before your first sale.">
          <input className={inputClass} type="number" inputMode="decimal" min={0} step="0.01" value={float} onChange={(e) => setFloat(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Cash counted now (KES)" hint="Count the notes and coins in the drawer.">
          <input className={inputClass} type="number" inputMode="decimal" min={0} step="0.01" required value={counted} onChange={(e) => setCounted(e.target.value)} />
        </Field>
      </div>
      <dl className="space-y-1 rounded-xl bg-surface px-3 py-2.5 text-[15px]">
        <div className="flex justify-between"><dt>Should be in the drawer</dt><dd className="font-semibold tabular-nums">{kes(expected)}</dd></div>
        {difference !== null && (
          <div className={cx("flex justify-between font-semibold", difference === 0 ? "text-mint-fg" : "text-rose-fg")}>
            <dt>{difference === 0 ? "Matches" : difference < 0 ? "Short by" : "Over by"}</dt><dd className="tabular-nums">{difference === 0 ? "" : kes(Math.abs(difference))}</dd>
          </div>
        )}
      </dl>
      {difference !== null && difference !== 0 && (
        <Field label="Why is it different?">
          <input className={inputClass} required value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Gave wrong change on one sale" />
        </Field>
      )}
      {error && <p className="rounded-xl bg-rose-bg px-3 py-2 text-sm text-rose-fg" role="alert">{error}</p>}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending || counted === ""}>{pending ? "Saving…" : "Save Cash Count"}</Button>
    </form>
  );
}
