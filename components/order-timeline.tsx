import { Check } from "lucide-react";
import { cx } from "@/components/ui";
import { formatDateTime, ORDER_FLOW, STATUS_META, type OrderStatus } from "@/lib/format";

export type OrderEvent = { status: OrderStatus; note: string | null; created_at: string };

/**
 * The four stages the team follows on the order page (`across`). The order still moves through
 * every status; a stage only groups them, and the statuses inside it show as small lines under it.
 */
const stagesFor = (pickup: boolean): { label: string; statuses: OrderStatus[] }[] => [
  { label: "Order received", statuses: ["pending", "confirmed", "paid"] },
  { label: STATUS_META.processing.label, statuses: pickup ? ["processing"] : ["processing", "packed", "ready_for_delivery"] },
  pickup ? { label: "Ready for pickup", statuses: ["packed", "ready_for_delivery", "dispatched", "out_for_delivery"] } : { label: STATUS_META.dispatched.label, statuses: ["dispatched", "out_for_delivery"] },
  { label: pickup ? "Collected" : STATUS_META.delivered.label, statuses: ["delivered", "completed"] },
];

/**
 * Lifecycle tracker shared by the customer tracking page and the admin order page. Till sales
 * start out completed, so they (and cancelled or fully refunded orders) show a plain list of what happened.
 * `across` (the admin order page): four stages side by side on every screen,
 * with the whole record under "Full history".
 */
export function OrderTimeline({ status, events, across = false, pickup = false }: { status: OrderStatus; events: OrderEvent[]; across?: boolean; pickup?: boolean }) {  if (status === "cancelled" || status === "refunded" || events[0]?.status === "completed") {
    return (
      <ol className="space-y-3">
        {events.map((e, i) => (
          <li key={i} className="flex gap-3">
            <span className={cx("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full", e.status === "cancelled" || e.status === "refunded" ? "bg-rose-bg text-rose-fg" : "bg-teal-bg text-teal-fg")}><Check className="size-3.5" /></span>
            <div><p className="font-semibold">{STATUS_META[e.status]?.label ?? e.status}</p>
              <p className="text-sm text-ink-muted">{formatDateTime(e.created_at)}{e.note ? ` · ${e.note}` : ""}</p></div>
          </li>
        ))}
      </ol>
    );
  }
  if (across) return <Across status={status} events={events} pickup={pickup} />;
  const reached = ORDER_FLOW.indexOf(status);
  return (
    <ol className="relative space-y-0">
      {ORDER_FLOW.map((s, i) => {
        const stepEvents = events.filter((e) => e.status === s);
        const first = stepEvents[0];
        const done = i <= reached;
        const current = i === reached;
        return (
          <li key={s} className="relative flex gap-4 pb-5 last:pb-0">
            {i < ORDER_FLOW.length - 1 && <span className={cx("absolute left-[13px] top-7 h-[calc(100%-20px)] w-0.5", i < reached ? "bg-brand-600" : "bg-line")} aria-hidden />}
            <span className={cx("relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
              done ? "bg-brand-600 text-white" : "border-2 border-line bg-white text-ink-muted", current && "ring-4 ring-brand-100")}>
              {done ? <Check className="size-4" /> : i + 1}
            </span>
            <div className="pt-0.5">
              <p className={cx("font-semibold", !done && "text-ink-muted")}>{STATUS_META[s].label}{current && <span className="ml-2 text-sm font-medium text-brand-700">Current</span>}</p>
              {first && <p className="text-sm text-ink-muted">{formatDateTime(first.created_at)}</p>}
              {events.filter((e) => e.status === s && e.note).map((e, j) => <p key={j} className="text-sm text-ink-muted">{e.note}</p>)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Across({ status, events, pickup }: { status: OrderStatus; events: OrderEvent[]; pickup: boolean }) {
  const stages = stagesFor(pickup);
  const reached = stages.findIndex((s) => s.statuses.includes(status));
  return (
    <>
      {/* Side by side on every screen; on a phone the labels are small and the times are in Full history. */}
      <ol className="flex">
        {stages.map((s, i) => {
          const mine = events.filter((e) => s.statuses.includes(e.status));
          const done = i <= reached;
          const current = i === reached;
          // Under the stage: when it began, then each later status inside it ("Packed 28 Dec, 19:20").
          const later = mine.filter((e, j) => j > 0 && e.status !== mine[0].status && mine.findIndex((x) => x.status === e.status) === j);
          return (
            <li key={s.label} className="relative flex min-w-0 flex-1 flex-col items-center gap-2 px-1 text-center sm:px-1.5" aria-current={current ? "step" : undefined}>
              {i < stages.length - 1 && <span className={cx("absolute left-[calc(50%+20px)] right-[calc(-50%+20px)] top-[14px] h-0.5", i < reached ? "bg-brand-600" : "bg-line")} aria-hidden />}
              <span className={cx("relative z-10 flex size-[30px] shrink-0 items-center justify-center rounded-full text-xs font-bold",
                done ? "bg-brand-600 text-white" : "border-2 border-line bg-white text-ink-muted", current && "ring-4 ring-brand-100")}>
                {done ? <Check className="size-4" /> : i + 1}
              </span>
              <div className="min-w-0">
                <p className={cx("text-xs font-semibold leading-snug sm:text-[15px]", !done && "text-ink-muted")}>{s.label}</p>
                {current && <p className="text-xs font-bold text-brand-700">Now</p>}
                <div className="hidden text-sm text-ink-muted sm:block">
                  {mine[0] && <p>{formatDateTime(mine[0].created_at)}</p>}
                  {later.map((e, j) => <p key={j}>{STATUS_META[e.status]?.label ?? e.status} {formatDateTime(e.created_at)}</p>)}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <details className="mt-5 border-t border-line pt-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand-700">Full history</summary>
        <ol className="mt-3 space-y-2.5">
          {events.map((e, i) => (
            <li key={i} className="text-sm [overflow-wrap:anywhere]">
              <span className="font-semibold">{STATUS_META[e.status]?.label ?? e.status}</span> <span className="text-ink-muted">· {formatDateTime(e.created_at)}</span>
              {e.note && <p className="text-ink-muted">{e.note}</p>}
            </li>
          ))}
        </ol>
      </details>
    </>
  );
}
