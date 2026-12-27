"use server";

import { homeFor, type Perms } from "@/lib/permissions";
import { createServiceClient } from "@/lib/supabase/service";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { SESSION_ONLY } from "@/lib/supabase/session";

const safeNext = (next: FormDataEntryValue | null, fallback: string) => {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : fallback;
};

export async function signIn(formData: FormData) {
  // "Remember me" unticked: the session ends when the browser closes (lib/supabase/session.ts).
  // Set before signing in, so the very first session cookie already follows it.
  const jar = await cookies();
  if (formData.get("remember")) jar.delete(SESSION_ONLY);
  else jar.set(SESSION_ONLY, "1", { path: "/", sameSite: "lax" });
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
  // No page asked for (e.g. the shop menu's Sign In): a team member lands on their own start page
  // (Admin on the dashboard, a cashier straight in POS), a customer on their account.
  const { data: perms } = await supabase.rpc("my_permissions");
  redirect(homeFor((perms ?? {}) as Perms) ?? "/account");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(SESSION_ONLY);
  redirect("/");
}
