import { notFound } from "next/navigation";
import { CheckCircle2, CreditCard, FlaskConical, KeyRound, Link2, Power, XCircle } from "lucide-react";
import { BackLink } from "@/components/admin/back-link";
import { Badge, Card, CardBody, CardHeader, CardRow, CollapsibleCard, PageHeader } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { callbackUrls, mpesaSetup } from "@/lib/mpesa";
import { getStoreSettings } from "@/lib/store";
import { createClient } from "@/lib/supabase/server";
import { LiveSwitch, PaymentTest, RegisterC2b } from "../../payments/payment-tools";
import { CodeCheck, ConnectionCheck, IntegrationDetails } from "./integration-form";

type Status = {
  consumer_key_hint?: string | null; consumer_secret_hint?: string | null; passkey_hint?: string | null;
  updated_at?: string | null; updated_by?: string | null;
};

const DARAJA = "https://developer.safaricom.co.ke";

/** Settings → Payment integration: the shop's M-Pesa details, set and tested by the Admin without an engineer. */
export default async function PaymentIntegrationPage() {
  const profile = await requireStaff();
  if (!(await can("settings.mpesa"))) notFound();
  const supabase = await createClient();
  const [setup, store, { data: saved }] = await Promise.all([mpesaSetup(), getStoreSettings(), supabase.rpc("payment_integration_status")]);
  const status = (saved ?? {}) as Status;
  const urls = callbackUrls(false);
  const till = setup.transactionType === "CustomerBuyGoodsOnline";
  const keyState = (name: string, hint?: string | null) => {
    const check = setup.checks.find((c) => c.name === name);
    return hint ? `Saved here, ends in ${hint}` : check?.ok ? "Set by the engineer" : "Not set";
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader icon={CreditCard} title="Payment integration"
        subtitle="M-Pesa: the number customers pay, Safaricom's keys, and a test."
        back={<BackLink fallback="/admin/settings" label="Settings" />}
        action={<Badge tone={setup.ready ? "mint" : "rose"}>{setup.ready ? "M-Pesa is set up" : "Not finished"}</Badge>} />

      <CardRow cols="wide">
        <Card>
          <CardHeader icon={KeyRound} title="M-Pesa details" subtitle={status.updated_at ? `Last changed ${formatDateTime(status.updated_at)}${status.updated_by ? ` by ${status.updated_by}` : ""}.` : "As set up by the engineer. Change any of it here."} />
          <CardBody>
            <IntegrationDetails
              current={{ environment: setup.environment, kind: till ? "till" : "paybill", shortcode: setup.shortcode ?? "", payTo: till ? setup.partyB ?? "" : "" }}
              keys={{
                key: keyState("MPESA_CONSUMER_KEY", status.consumer_key_hint),
                secret: keyState("MPESA_CONSUMER_SECRET", status.consumer_secret_hint),
                passkey: keyState("MPESA_PASSKEY", status.passkey_hint),
              }} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={CheckCircle2} title="In use now" />
          <CardBody className="space-y-4 text-[15px]">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-ink-muted">
              <dt>Safaricom</dt><dd className="text-ink">{setup.environment === "sandbox" ? "Sandbox (practice, no real money)" : "Live"}</dd>
              <dt>Paid by</dt><dd className="text-ink">{till ? "Buy Goods (till)" : "Pay Bill"}</dd>
              <dt>{till ? "Store number" : "Paybill number"}</dt><dd className="font-mono text-ink">{setup.shortcode ?? "-"}</dd>
              {till && <><dt>Till number</dt><dd className="font-mono text-ink">{setup.partyB ?? "-"}</dd></>}
              <dt>Checkout and POS</dt><dd className="text-ink">{store.mpesa_live ? "Take real M-Pesa" : "Practice payments"}</dd>
            </dl>
            <ul className="space-y-1.5 border-t border-line pt-3">
              {setup.checks.map((c) => (
                <li key={c.name} className="flex items-center gap-2">
                  {c.ok ? <CheckCircle2 className="size-4 shrink-0 text-mint-fg" aria-hidden /> : <XCircle className="size-4 shrink-0 text-rose-fg" aria-hidden />}
                  <span>{c.label}</span><span className="sr-only">{c.ok ? "set" : "missing"}</span>
                </li>
              ))}
            </ul>
            <ConnectionCheck />
          </CardBody>
        </Card>
      </CardRow>

      <CollapsibleCard icon={FlaskConical} title="Test" subtitle="Try a real payment of KES 1 or KES 10, or check a code a customer paid with.">
        <div className="grid gap-6 p-4 text-[15px] sm:p-5 lg:grid-cols-2">
          <section className="space-y-3">
            <h3 className="font-semibold">1. Send a request to a phone</h3>
            <p className="text-ink-muted">The phone gets the M-Pesa prompt. Enter the PIN and the payment shows here as paid. The test stays out of orders and reports.</p>
            <PaymentTest ready={setup.ready} merchant={store.name} defaultPhone={profile.phone ?? ""} />
          </section>
          <section className="space-y-3">
            <h3 className="font-semibold">2. Pay the {till ? "till" : "paybill"} from a phone, then check the code</h3>
            {setup.partyB && (
              <div className="rounded-2xl bg-mint-bg px-4 py-3 text-center text-mint-fg">
                <p className="text-sm font-bold uppercase tracking-wide">Lipa na M-Pesa · {till ? "Buy Goods" : "Pay Bill"}</p>
                <p className="text-sm">{till ? "Till Number" : "Business Number"}</p>
                <p className="font-mono text-4xl font-bold tracking-[0.12em] text-ink">{setup.partyB}</p>
              </div>
            )}
            <p className="text-ink-muted">Pay a small amount, then type the code from the M-Pesa message. This shows whether Safaricom has told the system about the payment.</p>
            <CodeCheck />
          </section>
        </div>
      </CollapsibleCard>

      <CollapsibleCard icon={Link2} title="Register with Safaricom" subtitle="Tells Safaricom where to report payments made straight to the shop's number. Do this once, and again after changing the number.">
        <div className="space-y-3 p-4 text-[15px] sm:p-5">
          <RegisterC2b ready={setup.ready} />
          <dl className="space-y-2">
            {[["Request result", urls.stk], ["Payment confirmation", urls.confirmation], ["Payment validation", urls.validation]].map(([label, url]) => (
              <div key={label}><dt className="text-sm font-semibold">{label}</dt><dd className="break-all font-mono text-[13px] text-ink-muted">{url}</dd></div>
            ))}
          </dl>
          <p className="text-sm text-ink-muted">The secret part of each address is hidden. It is set by the engineer and does not change with the till.</p>
        </div>
      </CollapsibleCard>

      <CollapsibleCard icon={Power} title="Real payments" subtitle={store.mpesa_live ? "On: checkout and the POS take real M-Pesa." : "Off: checkout and the POS use practice payments."}>
        <div className="p-4 text-[15px] sm:p-5"><LiveSwitch live={store.mpesa_live} ready={setup.ready} /></div>
      </CollapsibleCard>

      <CollapsibleCard icon={KeyRound} title="Where to find these details" subtitle="Safaricom gives them to the owner of the till or paybill.">
        <ol className="list-decimal space-y-2 p-4 pl-9 text-[15px] sm:p-5 sm:pl-10">
          <li>Sign in at <a href={DARAJA} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">developer.safaricom.co.ke</a> (Safaricom&apos;s Daraja site) with the shop&apos;s account.</li>
          <li><strong>Consumer Key</strong> and <strong>Consumer Secret</strong>: open My Apps and choose the shop&apos;s app. Use the Live app for Live, a Sandbox app for Sandbox.</li>
          <li><strong>Passkey</strong>: Safaricom emails it when the till or paybill goes live (Go Live). For Sandbox it is on the M-Pesa Express test page.</li>
          <li><strong>Store number and till number</strong>: the store number is the one Safaricom approved for the app; the till number is the one customers pay.</li>
          <li>Save, then open Test and send KES 1 to your own phone.</li>
        </ol>
      </CollapsibleCard>
    </div>
  );
}
