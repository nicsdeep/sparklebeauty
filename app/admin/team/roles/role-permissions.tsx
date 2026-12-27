"use client";

import { useState, useTransition } from "react";
import { ChevronDown, Lock } from "lucide-react";
import { Card, inputClass } from "@/components/ui";
import { safeAction } from "@/lib/safe-action";
import type { Permission, RolePermission, TeamRole } from "@/lib/team";
import { setRolePermission } from "../../actions";

type Grant = { allowed: boolean; limit: number | null };

/** The ticks for one role, grouped by area. Each tick saves on its own; the database decides what is allowed. */
export function RolePermissions({ role, label, permissions, grants }: { role: TeamRole; label: string; permissions: Permission[]; grants: RolePermission[] }) {
  const isAdmin = role === "admin";
  const [state, setState] = useState<Record<string, Grant>>(() => Object.fromEntries(grants.map((g) => [g.permission, { allowed: g.allowed, limit: g.limit_percent }])));
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(grants.filter((g) => g.limit_percent != null).map((g) => [g.permission, String(g.limit_percent)])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const areas = [...new Set(permissions.map((p) => p.area))];
  const on = (p: Permission) => isAdmin || (state[p.key]?.allowed ?? false);
  // Why a box cannot be changed for this role, if it cannot.
  const locked = (p: Permission) => (isAdmin ? "The Admin can always do everything." : p.admin_only ? "Admin only" : role === "cashier" && !p.cashier_allowed ? "Not available to a cashier" : null);

  function save(p: Permission, allowed: boolean) {
    const limit = p.has_limit && allowed ? Number(limits[p.key]) : null;
    if (p.has_limit && allowed && !(limit! > 0 && limit! <= 100)) return setMsg({ ok: false, text: "Type the highest discount allowed, as a percentage from 1 to 100, then tick the box." });
    const before = state[p.key];
    setState((s) => ({ ...s, [p.key]: { allowed, limit } }));
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => setRolePermission(role, p.key, allowed, limit));
      if (res.ok) setMsg({ ok: true, text: `Saved: ${label} ${allowed ? "can" : "cannot"} ${p.label.charAt(0).toLowerCase()}${p.label.slice(1)}.` });
      else {
        setState((s) => ({ ...s, [p.key]: before ?? { allowed: false, limit: null } }));
        setMsg({ ok: false, text: res.error });
      }
    });
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line px-4 py-3.5 sm:px-5">
        <h2 className="text-lg font-bold">{label}</h2>
        <p className="text-sm text-ink-muted" role="status">{msg ? <span className={msg.ok ? "text-mint-fg" : "text-rose-fg"}>{msg.text}</span>
          : isAdmin ? "The Admin can always do everything. This role cannot be changed." : "Open an area and tick what this role may do."}</p>
      </div>
      {areas.map((area) => {
        const list = permissions.filter((p) => p.area === area);
        return (
          <details key={area} className="group border-b border-line last:border-0">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
              <span className="flex-1 font-semibold">{area}</span>
              <span className="text-sm text-ink-muted">{list.filter(on).length} of {list.length}</span>
              <ChevronDown className="size-4 text-ink-muted transition group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="space-y-1 px-4 pb-3 sm:px-5">
              {list.map((p) => {
                const why = locked(p);
                return (
                  <li key={p.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-1">
                    <label className={`flex min-w-0 flex-1 basis-56 items-center gap-3 ${why ? "text-ink-muted" : "cursor-pointer"}`}>
                      <input type="checkbox" className="size-5 shrink-0 accent-brand-600" checked={on(p)} disabled={!!why || pending} onChange={(e) => save(p, e.target.checked)} />
                      <span>{p.label}</span>
                    </label>
                    {p.has_limit && !why && (
                      <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink-muted">Up to
                        <input type="number" min={1} max={100} step="0.5" inputMode="decimal" aria-label="Highest discount, percent" value={limits[p.key] ?? ""} disabled={pending}
                          onChange={(e) => setLimits((l) => ({ ...l, [p.key]: e.target.value }))}
                          onBlur={() => { if (on(p) && Number(limits[p.key]) !== state[p.key]?.limit) save(p, true); }}
                          className={`${inputClass} w-20 py-1.5`} /> %
                      </label>
                    )}
                    {why && !isAdmin && <span className="inline-flex items-center gap-1 text-sm text-ink-muted"><Lock className="size-3.5" aria-hidden /> {why}</span>}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </Card>
  );
}
