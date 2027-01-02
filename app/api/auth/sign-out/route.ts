import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SESSION_ONLY } from "@/lib/supabase/session";

/**
 * Signs the person out and sends the browser to the shop's first page with a full page load.
 * A plain form post rather than a server action (Nicholas, 2027-01-02: signing out must never
 * show an error): it does not depend on the page's own program, so it works from a page that was
 * opened before the site was updated, and the page it lands on is always the newest one.
 */
export async function POST(request: Request) {
  const home = new URL("/", request.url);
  // Only our own pages may sign someone out.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== home.host) return new NextResponse(null, { status: 403 });
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // The sign-in service could not be reached: the cookies are still removed below, so this browser is signed out.
  }
  const jar = await cookies();
  for (const c of jar.getAll()) if (c.name === SESSION_ONLY || /^sb-.*-auth-token/.test(c.name)) jar.delete(c.name);
  return NextResponse.redirect(home, 303);
}
