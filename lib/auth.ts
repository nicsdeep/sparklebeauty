import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Perms } from "@/lib/permissions";

export type Profile = {
  id: string;
  /** 'custom' is a role the Admin made; its row is `role_id`, its name `roles.name`. */
  role: "customer" | "admin" | "manager" | "associate_manager" | "cashier" | "custom";
  role_id: string | null;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  marketing_consent: boolean;
  notify_email: boolean;
  notify_sms: boolean;
  notify_whatsapp: boolean;
  created_at: string;
};

/** The signed-in auth user, checked once per request however many layouts and pages ask. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});

/** The signed-in user's profile, or null when signed out (once per request). */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return (data as Profile) ?? null;
});

/** The name of the signed-in team member's role (its row in `roles`), once per request. Null for a customer. */
export const getRoleName = cache(async (): Promise<string | null> => {
  const profile = await getProfile();
  if (!profile?.role_id) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("roles").select("name").eq("id", profile.role_id).maybeSingle();
  return (data as { name: string } | null)?.name ?? null;
});

export async function requireUser(next: string) {
  const profile = await getProfile();
  if (!profile) redirect(`/login?next=${encodeURIComponent(next)}`);
  return profile;
}

/** Team members only (any internal role; what they may open is decided by their permissions). `next` is where sign-in returns to (the page that asked). */
export async function requireStaff(next = "/admin") {
  const profile = await getProfile();
  if (!profile) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (profile.role === "customer") redirect("/account");
  return profile;
}

/** What the signed-in person may do (`my_permissions()`), once per request. Empty for customers and visitors. */
export const getPermissions = cache(async (): Promise<Perms> => {
  if (!(await getUser())) return {};
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_permissions");
  return (data ?? {}) as Perms;
});

/** Whether the signed-in person has this permission. */
export async function can(key: string) {
  return !!(await getPermissions())[key];
}
