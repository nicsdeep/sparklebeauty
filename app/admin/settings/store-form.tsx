"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Check, Clock, FileText, type LucideIcon, Mail, MapPin, MessageCircle, Pencil, Phone, Plus, Share2, Store, Trash2, Truck } from "lucide-react";
import { Badge, Button, Card, CollapsibleCard, Field, cx, inputClass } from "@/components/ui";
import type { StorePhone, StoreSettings } from "@/lib/store-types";
import { saveStoreSettings } from "../actions";
import { keepValues, safeAction } from "@/lib/safe-action";

const LINKS = [
  { name: "map_embed_url", label: "Google Maps embed", hint: "Paste the link or the whole <iframe> from Google Maps → Share → Embed a map.", placeholder: "" },
  { name: "directions_url", label: "Directions link", hint: "", placeholder: "https://…" },
  { name: "facebook_url", label: "Facebook page", hint: "", placeholder: "https://www.facebook.com/…" },
  { name: "instagram_url", label: "Instagram", hint: "", placeholder: "https://www.instagram.com/…" },
  { name: "tiktok_url", label: "TikTok", hint: "", placeholder: "https://www.tiktok.com/@…" },
  { name: "youtube_url", label: "YouTube", hint: "", placeholder: "https://www.youtube.com/@…" },
] as const;

/**
 * The shop's own settings, saved together to public.store_settings by one Save. Shop details show
 * as a summary until Edit; delivery, tax and links are closed sections. Every field stays in the
 * form while its section is closed, so nothing typed is lost by moving between sections.
 */
export function StoreSettingsForm({ settings, canEdit }: { settings: StoreSettings; canEdit: boolean }) {
  const [phones, setPhones] = useState<StorePhone[]>(settings.phones.length ? settings.phones : [{ label: "Shop", number: "" }]);
  const [shop, setShop] = useState({ name: settings.name, hours: settings.hours, address: settings.address, landmark: settings.landmark ?? "", whatsapp_number: settings.whatsapp_number ?? "", email: settings.email ?? "" });
  const [linksSet, setLinksSet] = useState(LINKS.filter((l) => settings[l.name]).length);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = (name: keyof typeof shop) => ({ name, value: shop[name], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setShop((v) => ({ ...v, [name]: e.target.value })), className: inputClass });

  function submit(form: FormData) {
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => saveStoreSettings(form));
      setMsg(res.ok ? { ok: true, text: "Saved. The shop website now shows these details." } : { ok: false, text: res.error });
      if (res.ok) { setDirty(false); setEditing(false); }
    });
  }

  return (
    <>
    <form id="store-settings" onSubmit={keepValues(submit)} className="min-w-0 space-y-3 max-xl:order-1"
      onChange={(e) => { setDirty(true); setMsg(null); setLinksSet(LINKS.filter((l) => (e.currentTarget.elements.namedItem(l.name) as HTMLInputElement).value.trim()).length); }}
      // A field that fails the browser's own check may be in a closed section: open it so the message can be seen.
      onInvalidCapture={(e) => { const el = e.target as HTMLElement; el.closest("details")?.setAttribute("open", ""); if (el.closest("[data-shop-fields]")) setEditing(true); }}>
      <fieldset disabled={!canEdit || pending} className="min-w-0 space-y-3 disabled:opacity-80">
        <Card>
          <section id="shop" className="scroll-mt-24">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Store className="size-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold">Shop Details</h2>
                <p className="text-sm text-ink-muted">Shown on your website, contact page, receipts and order tracking.</p>
              </div>
              {canEdit && <Button type="button" size="sm" variant="secondary" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>{editing ? <><Check className="size-4" aria-hidden /> Done</> : <><Pencil className="size-4" aria-hidden /> Edit</>}</Button>}
            </div>
            <dl className={cx("grid gap-x-6 px-4 sm:grid-cols-2 sm:px-5", editing && "hidden")}>
              <Fact icon={Store} label="Shop name">{shop.name}</Fact>
              <Fact icon={Clock} label="Opening hours">{shop.hours}</Fact>
              <Fact icon={MapPin} label="Address">{shop.address}{shop.landmark && <span className="block text-sm font-normal text-ink-muted">{shop.landmark}</span>}</Fact>
              <Fact icon={MessageCircle} label="WhatsApp">{shop.whatsapp_number || <Unset />}</Fact>
              <Fact icon={Mail} label="Email">{shop.email || <Unset />}</Fact>
              <Fact icon={Phone} label="Phone lines">{phones.filter((p) => p.number.trim()).length ? phones.filter((p) => p.number.trim()).map((p, i) => <span key={i} className="block">{p.number} <span className="text-sm font-normal text-ink-muted">{p.label}</span></span>) : <Unset />}</Fact>
            </dl>
            <div data-shop-fields className={cx("space-y-5 p-4 sm:p-5", !editing && "hidden")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Shop name"><input {...field("name")} required /></Field>
                <Field label="Opening hours"><input {...field("hours")} required /></Field>
                <Field label="Address"><input {...field("address")} required /></Field>
                <Field label="Landmark"><input {...field("landmark")} /></Field>
                <Field label="WhatsApp number" hint="The shop's one WhatsApp number, used for every WhatsApp link."><input {...field("whatsapp_number")} inputMode="tel" placeholder="0702 388 724" /></Field>
                <Field label="Email (optional)"><input {...field("email")} type="email" /></Field>
              </div>
              <div>
                <p className="font-semibold">Phone numbers</p>
                <p className="mb-3 text-sm text-ink-muted">For staff reference. Customers are shown the WhatsApp number only.</p>
                <ContactList name="phone" items={phones} onChange={(p) => { setPhones(p); setDirty(true); }} canEdit={canEdit} placeholder="Shop 1" addLabel="Add Phone Number" />
              </div>
            </div>
          </section>
        </Card>

        <CollapsibleCard id="delivery" icon={Truck} title="Delivery Pricing" subtitle="Nairobi bike fee, free delivery threshold and free areas.">
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <Field label="Nairobi bike delivery fee (KES)"><input name="delivery_fee_nairobi" defaultValue={settings.delivery_fee_nairobi} className={inputClass} inputMode="numeric" /></Field>
            <Field label="Free Nairobi delivery over (KES)" hint="Nairobi only."><input name="free_delivery_threshold" defaultValue={settings.free_delivery_threshold} className={inputClass} inputMode="numeric" /></Field>
            <div className="sm:col-span-2">
              <Field label="Free delivery areas (Nairobi)" hint="Comma-separated. A Nairobi delivery is free when the address contains one of these.">
                <input name="free_delivery_areas" defaultValue={settings.free_delivery_areas.join(", ")} className={inputClass} placeholder="CBD, Pipeline" />
              </Field>
            </div>
            <ul className="space-y-1 text-sm text-ink-muted sm:col-span-2">
              <li><strong className="font-semibold text-ink">Pickup:</strong> always free.</li>
              <li><strong className="font-semibold text-ink">Rest of Kenya:</strong> by the customer&apos;s preferred courier, at the courier&apos;s charges.</li>
            </ul>
          </div>
        </CollapsibleCard>

        <CollapsibleCard id="tax" icon={FileText} title="Tax and KRA" subtitle="KRA PIN and VAT, printed on every tax invoice."
          badge={<Badge tone={settings.vat_registered ? "mint" : "neutral"} className="max-sm:hidden">{settings.vat_registered ? "VAT registered" : "Not VAT registered"}</Badge>}>
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            <Field label="Shop KRA PIN" hint="11 characters, e.g. P051234567X."><input name="kra_pin" defaultValue={settings.kra_pin ?? ""} className={cx(inputClass, "uppercase")} maxLength={11} placeholder="P051234567X" /></Field>
            <label className="flex items-start gap-3 self-end rounded-xl border border-line p-3">
              <input type="checkbox" name="vat_registered" defaultChecked={settings.vat_registered} className="mt-1 size-4 accent-brand-600" />
              <span><span className="block font-semibold">VAT registered</span><span className="text-sm text-ink-muted">Prices include VAT. Untick if the shop is not registered for VAT.</span></span>
            </label>
            <p className="text-sm text-ink-muted sm:col-span-2">The VAT inside each price is worked out by the product&apos;s tax type (16% standard) and shown on receipts and invoices.</p>
          </div>
        </CollapsibleCard>

        <CollapsibleCard id="channels" icon={Share2} title="Channels and Links" subtitle="Google Maps, directions, Facebook, Instagram, TikTok and YouTube."
          badge={<Badge tone="neutral" className="max-sm:hidden">{linksSet} of {LINKS.length} set</Badge>}>
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
            {LINKS.map((l) => <Field key={l.name} label={l.label} hint={l.hint || undefined}><input name={l.name} defaultValue={settings[l.name] ?? ""} className={inputClass} placeholder={l.placeholder || undefined} /></Field>)}
          </div>
        </CollapsibleCard>
      </fieldset>
    </form>
    {/* Outside the form's block so that, on phones, the page can place other cards between the sections and Save. */}
    <div className="max-xl:order-3">
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button form="store-settings" size="lg" disabled={pending}><Check className="size-5" aria-hidden /> {pending ? "Saving…" : "Save Settings"}</Button>
          {msg ? <p className={msg.ok ? "text-mint-fg" : "text-rose-fg"} role="status">{msg.text}</p>
            : dirty ? <p className="text-sm text-ink-muted" role="status">You have unsaved changes.</p>
            : <p className="text-sm text-ink-muted">Saves shop details, delivery, tax and links together.</p>}
        </div>
      ) : (
        <p className="text-ink-muted">Only an admin can change these settings.</p>
      )}
    </div>
    </>
  );
}

const Unset = () => <span className="font-normal text-ink-muted">Not set</span>;

function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-line py-3 last:border-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-0">
      <Icon className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="break-words font-semibold">{children}</dd>
      </div>
    </div>
  );
}

/** Editable list of labelled phone numbers (up to 10). Posts `<name>_label` and `<name>_number`. */
function ContactList({ name, items, onChange, canEdit, placeholder, addLabel }: {
  name: string; items: StorePhone[]; onChange: (items: StorePhone[]) => void; canEdit: boolean; placeholder: string; addLabel: string;
}) {
  const set = (i: number, patch: Partial<StorePhone>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="space-y-3">
      {items.map((p, i) => (
        <div key={i} className="flex flex-wrap items-end gap-3">
          <div className="w-44"><Field label={i === 0 ? "Label" : ""}><input name={`${name}_label`} value={p.label} onChange={(e) => set(i, { label: e.target.value })} className={inputClass} placeholder={placeholder} aria-label={`Label ${i + 1}`} /></Field></div>
          <div className="min-w-48 flex-1"><Field label={i === 0 ? "Number" : ""}><input name={`${name}_number`} value={p.number} onChange={(e) => set(i, { number: e.target.value })} className={inputClass} inputMode="tel" placeholder="07xx xxx xxx" aria-label={`Number ${i + 1}`} /></Field></div>
          {canEdit && items.length > 1 && (
            <Button type="button" variant="ghost" className="border border-line" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove ${i + 1}`}><Trash2 className="size-4" /></Button>
          )}
        </div>
      ))}
      {canEdit && items.length < 10 && <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...items, { label: "", number: "" }])}><Plus className="size-4" /> {addLabel}</Button>}
    </div>
  );
}
