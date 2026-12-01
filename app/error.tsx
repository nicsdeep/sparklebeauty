"use client";

import { ErrorScreen } from "@/components/error-screen";

/** Any other page crashed, or the shop or admin frame itself: a full page with the logo. */
export default function RootError({ error }: { error: Error & { digest?: string } }) {
  return <ErrorScreen error={error} home={{ href: "/", label: "Go to the shop" }} fullPage />;
}
