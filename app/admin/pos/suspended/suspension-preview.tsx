"use client";

import { Clock3, Phone, User } from "lucide-react";
import { Badge } from "@/components/ui";
import { PreviewDrawer, PreviewFacts, usePreviewData } from "@/components/admin/preview";
import { createClient } from "@/lib/supabase/client";
import { formatDateTimeFull, kes } from "@/lib/format";
import { Countdown, SuspensionActions } from "../suspension-actions";
import { SuspensionSlipButton } from "../suspension-slip";
import { SUSPENSION_STATUS, type SuspensionRow } from "../suspension-data";

type Preview = Omit<SuspensionRow, "pos_suspension_items"> & {
  notes: string | null; pos_suspension_items: { variant_id: string; name: string; quantity: number; unit_price: number }[];
};

/**
 * The suspended-sale preview drawer beside the list (desktop, `?suspension=<reference>`): who it is
 * for, its hold, its items and total, with Resume, Extend and Release while it is active.
 */
export function SuspensionPreview({ version }: { version: number }) {
  const { current, close, data: s, failed } = usePreviewData<Preview>("suspension", (reference) =>
    createClient().from("pos_suspensions")
      .select("id, reference, customer_name, customer_phone, discount_pct, notes, status, expires_at, created_at, closed_at, pos_suspension_items(variant_id, name, quantity, unit_price)")
      .eq("reference", reference).maybeSingle().then(({ data }) => data as unknown as Preview | null), version);
  if (!current) return null;
  // Prices already include VAT, so the total is the items less the discount (as suspensionTotal() gives).
  const sub = s?.pos_suspension_items.reduce((n, i) => n + Number(i.unit_price) * i.quantity, 0) ?? 0;
  const discount = Math.round((sub * Number(s?.discount_pct ?? 0)) / 100);
  const meta = s ? SUSPENSION_STATUS[s.status] : null;

  return (
    <PreviewDrawer label={`Suspended sale ${current}`} title={current} close={close} loading={!s} failed={failed}
      fullHref={`/admin/pos/suspended/${encodeURIComponent(current)}`} fullLabel="View full suspended sale"
      badges={s && meta && <><Badge tone={meta.tone}>{meta.label}</Badge>{s.status === "active" && <Countdown expiresAt={s.expires_at} />}</>}
      footer={s && (
        <div className="space-y-3">
          {discount > 0 && <p className="flex items-center justify-between text-sm text-ink-muted">Discount ({Number(s.discount_pct)}%) <span className="tabular-nums">-{kes(discount)}</span></p>}
          <p className="flex items-center justify-between text-lg font-bold">Total <span className="text-brand-700">{kes(sub - discount)}</span></p>
          <SuspensionSlipButton reference={s.reference} className="font-semibold text-brand-700" />
          {s.status === "active" && <SuspensionActions id={s.id} reference={s.reference} expiresAt={s.expires_at} compact />}
        </div>
      )}>
      {s && (
        <>
          <PreviewFacts>
            <dt><User className="size-4" aria-hidden /> Customer</dt><dd>{s.customer_name ?? "Walk-in customer"}</dd>
            {s.customer_phone && <><dt><Phone className="size-4" aria-hidden /> Phone</dt><dd>{s.customer_phone}</dd></>}
            <dt><Clock3 className="size-4" aria-hidden /> Suspended</dt><dd>{formatDateTimeFull(s.created_at)}</dd>
            <dt><Clock3 className="size-4" aria-hidden /> {s.status === "active" ? "Expires" : "Ended"}</dt>
            <dd>{s.status === "active" ? formatDateTimeFull(s.expires_at) : s.closed_at ? formatDateTimeFull(s.closed_at) : "-"}</dd>
          </PreviewFacts>
          {s.notes && <p className="rounded-2xl bg-surface p-3 text-sm">{s.notes}</p>}
          <div>
            <h3 className="mb-2 font-bold">Items</h3>
            <ul className="divide-y divide-line">
              {s.pos_suspension_items.map((i) => (
                <li key={i.variant_id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0"><span className="line-clamp-2 font-medium">{i.name}</span><span className="text-xs text-ink-muted">Qty: {i.quantity} × {kes(i.unit_price)}</span></span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">{kes(Number(i.unit_price) * i.quantity)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </PreviewDrawer>
  );
}
