"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile, getRoleName } from "@/lib/auth";
import { whatsappHref } from "@/lib/store-types";
import { DEVELOPER_WHATSAPP, SUPPORT_TOPICS, pageName, topicLabel } from "@/lib/support";
import { roleLabel } from "@/lib/team";

type Result = { ok: true; data: undefined } | { ok: false; error: string };
const done = (error: { message: string } | null): Result => {
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true, data: undefined };
};

// Each action calls a database function that checks who is asking (support_send, support_reply,
// support_solve): nothing is written to the support tables any other way.

/** A new problem from a team member, with the page they were on. */
export async function sendSupport(topic: string, message: string, page: string, pictures: string[] = []): Promise<Result> {
  if (!SUPPORT_TOPICS.some(([k]) => k === topic)) return { ok: false, error: "Choose what the problem is about." };
  if (message.trim().length < 2) return { ok: false, error: "Write what happened." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("support_send", { p_topic: topic, p_message: message.trim().slice(0, 1000), p_page: page.startsWith("/admin") ? page : "", p_pictures: pictures.slice(0, 4) });
  return done(error);
}

/**
 * The Admin's own help goes to the developer on WhatsApp: the words, who and where, and a link
 * to each picture (private; each link works for seven days). Nothing is stored but the pictures.
 */
export async function developerHelpLink(topic: string, message: string, page: string, pictures: string[]): Promise<{ ok: true; data: string } | { ok: false; error: string }> {
  if ((await getProfile())?.role !== "admin") return { ok: false, error: "Only the Admin can write to the developer." };
  if (message.trim().length < 2) return { ok: false, error: "Write what happened." };
  const [supabase, profile] = await Promise.all([createClient(), getProfile()]);
  const own = pictures.filter((p) => p.startsWith(`${profile!.id}/`)).slice(0, 4);
  let links: string[] = [];
  if (own.length) {
    const { data, error } = await supabase.storage.from("support").createSignedUrls(own, 7 * 24 * 3600);
    if (error) return { ok: false, error: "The pictures could not be attached. Please try again." };
    links = (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
  }
  const text = [`Hello Nicholas, I need help with the Sparkle system.`, `From: ${profile!.full_name || "Sparkle team"} (${roleLabel(await getRoleName())})`, `About: ${topicLabel(topic)}`,
    `Page: ${pageName(page.startsWith("/admin") ? page : null)}`, "", message.trim().slice(0, 1000),
    ...(links.length ? ["", links.length === 1 ? "Picture:" : "Pictures:", ...links] : [])].join("\n");
  return { ok: true, data: whatsappHref(DEVELOPER_WHATSAPP, text) };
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
