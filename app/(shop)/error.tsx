"use client";

import { ErrorScreen } from "@/components/error-screen";

/** A shop page crashed: the message shows with the shop's header and footer. */
export default function ShopError({ error }: { error: Error & { digest?: string } }) {
  return <ErrorScreen error={error} home={{ href: "/", label: "Back to the shop" }} />;
}
