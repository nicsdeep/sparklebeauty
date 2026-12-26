"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { safeAction } from "@/lib/safe-action";
import { sendTestAlert } from "./actions";

export function TestAlert() {
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () => start(async () => {
    const res = await safeAction(() => sendTestAlert());
    setNote(!res.ok ? res.error ?? "Failed" : res.data.emailed ? "Sent. Check the inbox." : "Recorded. Email is not set up yet, so nothing was sent.");
  });
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 sm:px-5">
      <Button variant="secondary" size="sm" disabled={pending} onClick={send}>{pending ? "Sending…" : "Send a test alert"}</Button>
      {note && <p className="text-sm text-ink-muted" role="status">{note}</p>}
    </div>
  );
}
