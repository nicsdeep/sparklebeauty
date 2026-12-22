"use client";

import { useState, useTransition } from "react";
import { UserPlus, Users } from "lucide-react";
import { Badge, Button, Card, Field, inputClass } from "@/components/ui";
import { Sheet } from "@/components/sheet";
import { formatDateTime } from "@/lib/format";
import { saveStaffUser, setUserActive } from "../actions";
import { keepValues, safeAction } from "@/lib/safe-action";

export type StaffUser = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: "staff" | "admin" | "customer";
  active: boolean;
  last_sign_in_at: string | null;
};

/** Work users: add, edit role/phone/password, deactivate. Every action is checked in the database. */
export function StaffUsers({ users, currentUserId }: { users: StaffUser[]; currentUserId: string }) {
  const [editing, setEditing] = useState<StaffUser | "new" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function save(form: FormData) {
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => saveStaffUser(form));
      if (res.ok) {
        setMsg({ ok: true, text: "Saved. They can sign in with their email and password." });
        setEditing(null);
      } else setMsg({ ok: false, text: res.error });
    });
  }

  function toggle(u: StaffUser) {
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => setUserActive(u.id, !u.active));
      setMsg(res.ok ? { ok: true, text: `${u.full_name} ${u.active ? "deactivated" : "reactivated"}.` } : { ok: false, text: res.error });
    });
  }

  const current = editing && editing !== "new" ? editing : null;

  const initials = (u: StaffUser) => (u.full_name ?? u.email ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

  return (
    <Card>
      <section id="users" className="scroll-mt-24">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Users className="size-5" aria-hidden /></span>
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="text-base font-semibold">Work Users <span className="font-normal text-ink-muted">({users.length})</span></h2>
            <p className="text-sm text-ink-muted">Staff use the admin and POS; admins can also change settings and users.</p>
          </div>
          <Button size="sm" onClick={() => { setEditing("new"); setMsg(null); }}><UserPlus className="size-4" aria-hidden /> Add Work User</Button>
        </div>
        {msg && !editing && <p className={`px-4 pt-3 text-sm sm:px-5 ${msg.ok ? "text-mint-fg" : "text-rose-fg"}`} role="status">{msg.text}</p>}
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700" aria-hidden>{initials(u)}</span>
              <div className="min-w-0 flex-1 basis-44">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold leading-snug">
                  {u.full_name}{u.id === currentUserId && <span className="text-xs font-normal text-ink-muted">(you)</span>}
                  <Badge tone={u.role === "admin" ? "brand" : "info"}>{u.role === "admin" ? "Admin" : "Staff"}</Badge>
                  {u.active ? <Badge tone="mint">Active</Badge> : <Badge tone="rose">Deactivated</Badge>}
                </p>
                <p className="text-xs text-ink-muted [overflow-wrap:anywhere]">{u.email}{u.phone ? ` · ${u.phone}` : ""} · Last sign-in: {u.last_sign_in_at ? formatDateTime(u.last_sign_in_at) : "never"}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="ghost" className="border border-line" disabled={pending} onClick={() => { setEditing(u); setMsg(null); }}>Edit</Button>
                {u.id !== currentUserId && (
                  <Button size="sm" variant={u.active ? "danger" : "secondary"} disabled={pending} onClick={() => toggle(u)}>{u.active ? "Deactivate" : "Reactivate"}</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Adding or editing happens beside the page: a bottom sheet on phones, a drawer on desktops. */}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={current ? `Edit ${current.full_name}` : "New work user"}>
        <form onSubmit={keepValues(save)} key={current?.id ?? "new"} className="grid gap-4">
          <Field label="Full name"><input name="full_name" defaultValue={current?.full_name ?? ""} className={inputClass} required /></Field>
          <Field label="Email (used to sign in)"><input name="email" type="email" defaultValue={current?.email ?? ""} readOnly={!!current} className={inputClass} required /></Field>
          <Field label="Mobile number"><input name="phone" defaultValue={current?.phone ?? ""} className={inputClass} inputMode="tel" placeholder="07xx xxx xxx" /></Field>
          <Field label="Role">
            <select name="role" defaultValue={current?.role === "admin" ? "admin" : "staff"} className={inputClass}>
              <option value="staff">Staff (admin pages and POS)</option>
              <option value="admin">Admin (also settings and users)</option>
            </select>
          </Field>
          <Field label={current ? "New password (optional)" : "Temporary password"} hint="At least 8 characters. Share it privately with the person.">
            <input name="password" type="password" autoComplete="new-password" minLength={8} required={!current} className={inputClass} />
          </Field>
          {msg && !msg.ok && <p className="text-rose-fg" role="status">{msg.text}</p>}
          <div className="flex gap-2">
            <Button disabled={pending}>{pending ? "Saving…" : current ? "Save Changes" : "Create User"}</Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </form>
      </Sheet>
    </Card>
  );
}
