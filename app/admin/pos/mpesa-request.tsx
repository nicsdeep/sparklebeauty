"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Smartphone } from "lucide-react";
import { Button } from "@/components/ui";
import { kes, maskPhone } from "@/lib/format";
import { useLiveTopic } from "@/lib/live";
import { safeAction } from "@/lib/safe-action";
import { checkPosMpesa, type PosMpesaState } from "../actions";

/** How long Safaricom keeps the request on the customer's phone. */
const ON_PHONE_SECONDS = 60;

/**
 * The cashier waits here while the customer enters their M-Pesa PIN. The answer comes from the
 * database as soon as Safaricom confirms (the live `admin` topic); if nothing has come after 20
 * seconds the server asks Safaricom itself, at most every 15 seconds. Nothing here marks the sale
 * paid: `onAnswer` only hands the confirmed request back to the POS, and the database checks it
 * again when the sale is recorded.
 */
export function MpesaRequest({ id, phone, amount, onAnswer, onStop }: {
  id: string; phone: string; amount: number;
  onAnswer: (state: PosMpesaState) => void;
  /** The cashier stops waiting (the request may still be on the phone). */
  onStop: () => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const answered = useRef(false);
  const asking = useRef(false);
  const lastAsked = useRef(0);
  const answer = useRef(onAnswer);
  answer.current = onAnswer;

  const ask = useCallback(async () => {
    if (answered.current || asking.current) return;
    asking.current = true;
    lastAsked.current = Date.now();
    const res = await safeAction(() => checkPosMpesa(id));
    asking.current = false;
    if (answered.current || !res.ok || res.data.status === "waiting") return;
    answered.current = true;
    answer.current(res.data);
  }, [id]);

  // Safaricom's answer changes the request's row; every such change reaches staff screens.
  useLiveTopic("admin", ask);

  // The countdown the cashier sees, and the fallback question to Safaricom when no answer has come.
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => {
      const waited = Math.round((Date.now() - started) / 1000);
      setSeconds(waited);
      if (waited >= 20 && Date.now() - lastAsked.current >= 15_000) ask();
    }, 1000);
    return () => clearInterval(t);
  }, [ask]);

  const left = Math.max(0, ON_PHONE_SECONDS - seconds);
  return (
    <div className="space-y-2 rounded-xl bg-info-bg p-3 text-sm text-info-fg" role="status" aria-live="polite">
      <p className="flex items-start gap-2">
        <Smartphone className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        <span>M-Pesa request for <strong>{kes(amount)}</strong> sent to <strong>{maskPhone(phone)}</strong>. Ask the customer to enter their M-Pesa PIN.</span>
      </p>
      <p>{left > 0 ? `Waiting for the customer: ${left} seconds left on their phone.` : "Checking with Safaricom…"}</p>
      <Button size="sm" variant="secondary" onClick={onStop}>Stop Waiting</Button>
    </div>
  );
}
