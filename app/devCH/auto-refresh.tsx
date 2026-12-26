"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the page in place every few seconds while its tab is showing, so a closed gap or a new deploy appears without a reload. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = setInterval(refresh, seconds * 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [router, seconds]);
  return null;
}
