"use client";

import { ErrorScreen } from "@/components/error-screen";

/** An admin page crashed: the message shows inside the admin frame, so the menu still works. */
export default function AdminError({ error }: { error: Error & { digest?: string } }) {
  return <ErrorScreen error={error} home={{ href: "/admin", label: "Go to the dashboard" }} />;
}
