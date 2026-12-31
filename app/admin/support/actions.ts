"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_TOPICS } from "@/lib/support";

type Result = { ok: true; data: undefined } | { ok: false; error: string };
const done = (error: { message: string } | null): Result => {
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, data: undefined };
};

// Each action calls a database function that checks who is asking (support_send, support_reply,
// support_solve): nothing is written to the support tables any other way.

/** A new problem from a team member, with the page they were on. */
export async function sendSupport(topic: string, message: string, page: string): Promise<Result> {
  if (!SUPPORT_TOPICS.some(([k]) => k === topic)) return { ok: false, error: "Choose what the problem is about." };
  if (message.trim().length < 2) return { ok: false, error: "Write what happened." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("support_send", { p_topic: topic, p_message: message.trim().slice(0, 1000), p_page: page.startsWith("/admin") ? page : "" });
  return done(error);
}

/** Another message in a thread: from the person who reported it, or from whoever may answer. */
export async function replySupport(requestId: string, body: string): Promise<Result> {
  if (body.trim().length < 2) return { ok: false, error: "Write your message." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("support_reply", { p_request: requestId, p_body: body.trim().slice(0, 1000) });
  return done(error);
}

export async function solveSupport(requestId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("support_solve", { p_request: requestId });
  return done(error);
}
