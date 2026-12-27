"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Field, inputClass } from "@/components/ui";
import { keepValues, safeAction } from "@/lib/safe-action";
import { roleLabel, type TeamUser } from "@/lib/team";
import { saveStaffUser, setUserActive } from "../actions";

/** One team member: details, role, sign-in and status. Every action is checked again in the database. */
export function UserForm({ user, isSelf, lastSignIn }: { user: TeamUser | null; isSelf: boolean; lastSignIn: string | null }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function save(form: FormData) {
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => saveStaffUser(form));
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      if (user) setMsg({ ok: true, text: "Saved." });
      else router.replace(`/admin/team?user=${res.data}`, { scroll: false });
    });
  }

  function toggle() {
    if (!user) return;
    setMsg(null);
    start(async () => {
      const res = await safeAction(() => setUserActive(user.id, !user.active));
      setMsg(res.ok ? { ok: true, text: user.active ? "Deactivated. They are signed out and cannot sign in." : "Reactivated. They can sign in again." } : { ok: false, text: res.error });
    });
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold">{user ? user.full_name : "New user"}</h2>
        {user && <Badge tone={user.role === "admin" ? "brand" : "info"}>{roleLabel(user.role)}</Badge>}
        {user && (user.active ? <Badge tone="mint">Active</Badge> : <Badge tone="rose">Deactivated</Badge>)}
      </div>
      {user && <p className="mb-4 text-sm text-ink-muted">Last sign-in: {lastSignIn}</p>}
      <form onSubmit={keepValues(save)} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <Field label="Full name"><input name="full_name" defaultValue={user?.full_name ?? ""} className={inputClass} required /></Field>
        <Field label="Username" hint="What they type to sign in. Small letters and numbers.">
          <input name="username" defaultValue={user?.username ?? ""} className={inputClass} autoCapitalize="none" spellCheck={false} pattern="[a-z][a-z0-9._\-]{1,29}" required />
        </Field>
        <Field label="Email"><input name="email" type="email" defaultValue={user?.email ?? ""} readOnly={!!user} className={inputClass} required /></Field>
        <Field label="Mobile number"><input name="phone" defaultValue={user?.phone ?? ""} className={inputClass} inputMode="tel" placeholder="07xx xxx xxx" /></Field>
        <Field label="Role" hint="One role per person. Manager, Associate Manager and Cashier can be given once the four roles are switched on.">
          <select name="role" defaultValue={user?.role === "admin" ? "admin" : "staff"} className={inputClass} disabled={isSelf}>
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
          {isSelf && <input type="hidden" name="role" value="admin" />}
        </Field>
        <Field label={user ? "New password (optional)" : "Temporary password"} hint="At least 8 characters. Give it to the person privately.">
          <input name="password" type="password" autoComplete="new-password" minLength={8} required={!user} className={inputClass} />
        </Field>
        {msg && <p className={`sm:col-span-2 xl:col-span-1 ${msg.ok ? "text-mint-fg" : "text-rose-fg"}`} role="status">{msg.text}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1">
          <Button disabled={pending}>{pending ? "Saving…" : user ? "Save Changes" : "Create User"}</Button>
          {user && !isSelf && <Button type="button" variant={user.active ? "danger" : "secondary"} disabled={pending} onClick={toggle}>{user.active ? "Deactivate" : "Reactivate"}</Button>}
        </div>
      </form>
    </Card>
  );
}
