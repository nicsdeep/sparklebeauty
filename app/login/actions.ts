"use server";

import { createServiceClient } from "@/lib/supabase/service";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const safeNext = (next: FormDataEntryValue | null, fallback: string) => {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : fallback;
};

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  // A team member may type a username (no "@"): the server finds the email behind it.
  const login = String(formData.get("email") ?? "").trim();
  let email = login;
  if (login && !login.includes("@")) {
    // An unknown username, or a lookup that fails, is answered like a wrong password.
    const found = await Promise.resolve().then(() => createServiceClient().rpc("login_email", { p_username: login })).catch(() => null);
    email = typeof found?.data === "string" ? found.data : "";
  }
  const { error } = email
    ? await supabase.auth.signInWithPassword({ email, password: String(formData.get("password") ?? "") })
    : { error: new Error("unknown username") };
  const asked = safeNext(formData.get("next"), "");
  if (error) redirect(`/login?error=credentials&next=${encodeURIComponent(asked || "/account")}`);
  if (asked) redirect(asked);
  // No page asked for (e.g. the shop menu's Sign In): staff and admins land on the dashboard, customers on their account.
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle() : { data: null };
  redirect(profile && profile.role !== "customer" ? "/admin" : "/account");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
