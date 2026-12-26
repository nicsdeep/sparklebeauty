"use server";

import { revalidatePath } from "next/cache";
import { alertEmailReady, reportError } from "@/lib/alerts";
import { getProfile } from "@/lib/auth";

/** Staff: record a test failure and email it, to prove the alert reaches the inbox. */
export async function sendTestAlert(): Promise<{ ok: true; data: { emailed: boolean } } | { ok: false; error: string }> {
  const profile = await getProfile();
  if (!profile || profile.role === "customer") return { ok: false, error: "Only staff can send a test alert." };
  await reportError({ source: "test", path: "/devCH", message: `Test alert sent from /devCH at ${new Date().toISOString().slice(0, 16)}` });
  revalidatePath("/devCH");
  return { ok: true, data: { emailed: alertEmailReady() } };
}
