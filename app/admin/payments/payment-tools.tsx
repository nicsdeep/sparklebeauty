"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useCan } from "@/components/admin/perms";
import { Button, Field, cx, inputClass } from "@/components/ui";
import { MpesaModal } from "@/components/shop/mpesa-modal";
import { kes } from "@/lib/format";
import { keepValues, safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";
import { linkPayment, registerC2b, resolvePayment, setMpesaLive, startPaymentTest } from "../actions";

const ErrorNote = ({ text }: { text: string | null }) => (text ? <p className="rounded-xl bg-rose-bg px-4 py-3 text-[15px] text-rose-fg" role="alert">{text}</p> : null);

/** KES 1 or KES 10 from a real phone: test order → STK prompt → PIN → Safaricom callback → paid. */
export function PaymentTest({ ready, merchant, defaultPhone }: { ready: boolean; merchant: string; defaultPhone: string }) {
  const [phone, setPhone] = useState(defaultPhone);
  const [amount, setAmount] = useState<1 | 10>(1);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<{ orderId: string; orderNumber: string } | null>(null);
  const [result, setResult] = useState<{ orderId: string; orderNumber: string; reference?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function send() {
    setError(null); setResult(null);
    start(async () => {
      const res = await safeAction(() => startPaymentTest(amount, phone));
      if (!res.ok) { setError(res.error); router.refresh(); return; }
      setOrder(res.data);
    });
  }

  const canSend = ready && !pending && phone.replace(/\D/g, "").length >= 9;

  return (
    <div className="space-y-4 text-[15px]">
      {/* A form, so Enter in the phone box sends the test just as the button does. */}
      <form onSubmit={keepValues(() => { if (canSend) send(); })} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field label="Phone to pay from" hint="A Safaricom number. You'll get the M-Pesa prompt on it.">
          <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0712 345 678" />
        </Field>
        <fieldset>
          <legend className="mb-1.5 block text-sm font-semibold">Amount</legend>
          <div className="flex gap-2">
            {([1, 10] as const).map((a) => (
              <button key={a} type="button" onClick={() => setAmount(a)} aria-pressed={amount === a}
                className={cx("h-11 rounded-full border-2 px-4 font-semibold", amount === a ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line bg-white")}>{kes(a)}</button>
            ))}
          </div>
        </fieldset>
      </div>
      <Button type="submit" disabled={!canSend}>{pending ? "Sending…" : `Send ${kes(amount)} test payment`}</Button>
      </form>
      {!ready && <p className="text-sm text-ink-muted">Add the missing environment variables in Vercel and redeploy to run a test.</p>}
      <ErrorNote text={error} />
      {result && (
        <p className="rounded-xl bg-mint-bg px-4 py-3 text-mint-fg" role="status">
          Test {result.orderNumber} paid{result.reference ? ` (M-Pesa ${result.reference})` : ""}.{" "}
          <Link href={`/admin/orders/${result.orderId}`} className="font-semibold underline">View the order</Link>
        </p>
      )}
      {order && (
        <MpesaModal orderId={order.orderId} phone={phone} amount={amount} merchant={merchant} live
          onPaid={(reference) => { setResult({ ...order, reference }); setOrder(null); router.refresh(); }}
          onClose={() => { setOrder(null); router.refresh(); }} />
      )}
    </div>
  );
}

/** Real M-Pesa at checkout on or off (store_settings.mpesa_live). */
export function LiveSwitch({ live, ready }: { live: boolean; ready: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  function apply() {
    setError(null);
    start(async () => {
      const res = await safeAction(() => setMpesaLive(!live));
      if (!res.ok) { setError(res.error); return; }
      notify(live ? "Payments are now in test mode." : "Payments are now live."); setConfirming(false); router.refresh();
    });
  }
  return (
    <div className="space-y-3 border-t border-line pt-4">
      {confirming ? (
        <div className="space-y-3 rounded-xl bg-amber-bg px-4 py-3 text-amber-fg">
          <p>{live ? "Checkout goes back to simulated payments. Customers won't be charged." : "Customers will pay real money at checkout. Card stays unavailable until a card provider is set up."}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={apply} disabled={pending}>{pending ? "Saving…" : live ? "Yes, back to demo" : "Yes, go live"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>Keep as is</Button>
          </div>
        </div>
      ) : (
        <Button variant={live ? "danger" : "primary"} size="sm" onClick={() => setConfirming(true)} disabled={!live && !ready}>
          {live ? "Switch checkout back to demo" : "Go live at checkout"}
        </Button>
      )}
      <ErrorNote text={error} />
    </div>
  );
}

/** Registers the C2B URLs for the shortcode with Safaricom (once, before customers pay it directly). */
export function RegisterC2b({ ready }: { ready: boolean }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <Button variant="secondary" size="sm" disabled={!ready || pending}
        onClick={() => start(async () => {
          const res = await safeAction(() => registerC2b());
          setMessage(res.ok ? { ok: true, text: `Registered: ${res.data.message}` } : { ok: false, text: res.error });
        })}>
        {pending ? "Registering…" : "Register C2B URLs with Safaricom"}
      </Button>
      {message && <p className={cx("rounded-xl px-4 py-3", message.ok ? "bg-mint-bg text-mint-fg" : "bg-rose-bg text-rose-fg")} role="status">{message.text}</p>}
    </div>
  );
}

/** An unmatched payment: link it to its order, or record how it was settled. */
export function Reconcile({ id, canLink }: { id: string; canLink: boolean }) {
  const can = useCan();
  const [mode, setMode] = useState<"link" | "resolve" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const submit = keepValues((form) => {
    setError(null);
    start(async () => {
      const value = String(form.get("value") ?? "");
      const res = await safeAction(() => (mode === "link" ? linkPayment(id, value) : resolvePayment(id, value)));
      if (!res.ok) { setError(res.error); return; }
      notify(mode === "link" ? "Payment linked to the order." : "Payment marked resolved."); setMode(null); router.refresh();
    });
  });
  if (!mode) {
    if (!can("payments.match")) return null;
  return (
      <div className="mt-2 flex flex-wrap gap-2">
        {canLink && <Button size="sm" variant="secondary" onClick={() => setMode("link")}>Link to order</Button>}
        <Button size="sm" variant="ghost" onClick={() => setMode("resolve")}>Mark settled</Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="mt-2 space-y-2">
      <input name="value" required autoFocus className={cx(inputClass, "h-9 text-sm")}
        placeholder={mode === "link" ? "Order number, e.g. SPK-1160" : "What was done, e.g. refunded to the customer"} />
      <div className="flex gap-2">
        <Button size="sm" disabled={pending}>{pending ? "Saving…" : mode === "link" ? "Link" : "Save"}</Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setMode(null)} disabled={pending}>Cancel</Button>
      </div>
      <ErrorNote text={error} />
    </form>
  );
}
