"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { Button, Card, inputClass } from "@/components/ui";
import { keepValues, safeAction } from "@/lib/safe-action";
import type { Permission, Role, RolePermission } from "@/lib/team";
import { saveRole, setRolePermission } from "../../../actions";
import { DeleteRole } from "../delete-role";

type Grant = { allowed: boolean; limit: number | null };

/**
 * One role: its name, then its ticks grouped by area with "Select all". Each tick saves on its
 * own; the database decides what is allowed. A new role is named and saved first.
 */
export function RoleEditor({ role, people, permissions, grants }: { role: Role | null; people: number; permissions: Permission[]; grants: RolePermission[] }) {
  const router = useRouter();
  const isAdmin = role?.builtin === "admin";
  const [state, setState] = useState<Record<string, Grant>>(() => Object.fromEntries(grants.map((g) => [g.permission, { allowed: g.allowed, limit: g.limit_percent }])));
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(grants.filter((g) => g.limit_percent != null).map((g) => [g.permission, String(g.limit_percent)])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const areas = [...new Set(permissions.map((p) => p.area))];
  const on = (p: Permission) => isAdmin || (state[p.key]?.allowed ?? false);
  // Why a box cannot be changed for this role, if it cannot.
  const locked = (p: Permission) => (!role ? "Save the name first" : isAdmin ? "The Admin can always do everything." : p.admin_only ? "Admin only"
    : role.builtin === "cashier" && !p.cashier_allowed ? "Not available to a cashier" : null);
  const limitOf = (p: Permission) => (p.has_limit ? Number(limits[p.key]) : null);
  const limitOk = (p: Permission) => !p.has_limit || (limitOf(p)! > 0 && limitOf(p)! <= 100);

  function saveName(form: FormData) {
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => saveRole(String(form.get("name") ?? ""), role?.id ?? null));
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      if (role) { setMsg({ ok: true, text: "Name saved." }); router.refresh(); }
      else router.replace(`/admin/team/roles/${res.data}`);
    });
  }

  /** Saves these ticks one after another, and puts back any the database refuses. */
  function save(list: Permission[], allowed: boolean) {
    if (!role || !list.length) return;
    const bad = allowed ? list.find((p) => !limitOk(p)) : null;
    if (bad) return setMsg({ ok: false, text: "Type the highest discount allowed, as a percentage from 1 to 100, then tick the box." });
    const before = state;
    setState((s) => ({ ...s, ...Object.fromEntries(list.map((p) => [p.key, { allowed, limit: allowed ? limitOf(p) : null }])) }));
    setMsg(null);
    start(async () => {
      for (const p of list) {
        const res = await safeAction(() => setRolePermission(role.id, p.key, allowed, allowed ? limitOf(p) : null));
        if (!res.ok) {
          setState((s) => ({ ...s, ...Object.fromEntries(list.slice(list.indexOf(p)).map((q) => [q.key, before[q.key] ?? { allowed: false, limit: null }])) }));
          return setMsg({ ok: false, text: res.error });
        }
      }
      setMsg({ ok: true, text: list.length === 1 ? `Saved: ${role.name} ${allowed ? "can" : "cannot"} ${list[0].label.charAt(0).toLowerCase()}${list[0].label.slice(1)}.`
        : `Saved: ${list[0].area} ${allowed ? "allowed" : "not allowed"} for ${role.name}.` });
    });
  }

  return (
    <Card className="overflow-hidden">
      <form method="post" onSubmit={keepValues(saveName)} className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-4 sm:px-5">
        <label className="min-w-0 flex-1 basis-64 sm:max-w-sm">
          <span className="mb-1.5 block text-sm font-semibold">Role Name *</span>
          <input name="name" defaultValue={role?.name ?? ""} className={inputClass} required minLength={2} maxLength={40} readOnly={!!role?.builtin} autoFocus={!role} placeholder="For example: Supplies Manager" />
        </label>
        {!role?.builtin && <Button disabled={pending}>{pending ? "Saving…" : role ? "Save Name" : "Save"}</Button>}
        {role && !role.builtin && <span className="ml-auto"><DeleteRole id={role.id} name={role.name} after="/admin/team/roles" /></span>}
        <p className="basis-full text-sm text-ink-muted" role="status">{msg ? <span className={msg.ok ? "text-mint-fg" : "text-rose-fg"}>{msg.text}</span>
          : !role ? "Save the name, then tick what this role may do."
          : isAdmin ? "The Admin can always do everything. This role cannot be changed."
          : role.builtin ? `A built-in role keeps its name. ${people} ${people === 1 ? "person is" : "people are"} on it.`
          : `${people} ${people === 1 ? "person is" : "people are"} on this role.`}</p>
      </form>
      <h2 className="border-b border-line px-4 py-2.5 font-bold sm:px-5">Permissions</h2>
      {areas.map((area) => {
        const list = permissions.filter((p) => p.area === area);
        const free = list.filter((p) => !locked(p));
        const all = free.length > 0 && free.every(on);
        return (
          <section key={area} aria-label={area} className="grid gap-x-6 gap-y-2 border-b border-line px-4 py-3.5 last:border-0 sm:px-5 lg:grid-cols-[11rem_7.5rem_minmax(0,1fr)]">
            <h3 className="font-bold">{area}</h3>
            <label className={`flex h-fit items-center gap-2.5 text-sm ${free.length ? "cursor-pointer" : "text-ink-muted"}`}>
              <input type="checkbox" className="size-5 shrink-0 accent-brand-600" checked={all} disabled={!free.length || pending}
                onChange={(e) => save(free.filter((p) => on(p) !== e.target.checked && (!e.target.checked || limitOk(p))), e.target.checked)} />
              Select all<span className="sr-only"> in {area}</span>
            </label>
            <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {list.map((p) => {
                const why = locked(p);
                return (
                  <li key={p.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <label className={`flex min-w-0 items-center gap-2.5 ${why ? "text-ink-muted" : "cursor-pointer"}`}>
                      <input type="checkbox" className="size-5 shrink-0 accent-brand-600" checked={on(p)} disabled={!!why || pending} onChange={(e) => save([p], e.target.checked)} />
                      <span>{p.label}</span>
                    </label>
                    {p.has_limit && !why && (
                      <label className="flex items-center gap-2 whitespace-nowrap text-sm text-ink-muted">Up to
                        <input type="number" min={1} max={100} step="0.5" inputMode="decimal" aria-label="Highest discount, percent" value={limits[p.key] ?? ""} disabled={pending}
                          onChange={(e) => setLimits((l) => ({ ...l, [p.key]: e.target.value }))}
                          onBlur={() => { if (on(p) && Number(limits[p.key]) !== state[p.key]?.limit) save([p], true); }}
                          className={`${inputClass} w-20 py-1.5`} /> %
                      </label>
                    )}
                    {why && role && !isAdmin && <span className="inline-flex items-center gap-1 text-sm text-ink-muted"><Lock className="size-3.5" aria-hidden /> {why}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Card>
  );
}
