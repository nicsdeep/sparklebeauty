"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { safeAction } from "@/lib/safe-action";
import { notify } from "@/lib/notify";
import { deleteRole } from "../../actions";

/** Deletes a role the Admin added, after a second press. The database refuses while anyone is on it. */
export function DeleteRole({ id, name, after }: { id: string; name: string; after?: string }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function remove() {
    setError(null);
    start(async () => {
      const res = await safeAction(() => deleteRole(id));
      if (!res.ok) { setSure(false); return setError(res.error); }
      notify(`Role deleted: ${name}.`);
      if (after) router.replace(after); else router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2">
      {error && <span role="alert" className="text-sm text-rose-fg">{error}</span>}
      {sure
        ? <><Button type="button" variant="danger" size="sm" disabled={pending} onClick={remove}>{pending ? "Deleting…" : "Yes, delete"}<span className="sr-only"> {name}</span></Button>
            <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setSure(false)}>Keep</Button></>
        : <Button type="button" variant="danger" size="sm" onClick={() => { setError(null); setSure(true); }}>Delete<span className="sr-only"> {name}</span></Button>}
    </span>
  );
}
