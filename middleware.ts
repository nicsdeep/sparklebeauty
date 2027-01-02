import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { allowedPath, homeFor, type Perms } from "@/lib/permissions";
import { SESSION_ONLY, sessionCookie } from "@/lib/supabase/session";

// Refreshes the Supabase session cookie on every request so server code sees the current user.
export async function middleware(request: NextRequest) {
  // The health page's address has capitals (/devCH); any other spelling of it lands there too.
  const path = request.nextUrl.pathname;
  if (path !== "/devCH" && path.toLowerCase() === "/devch") return NextResponse.redirect(new URL("/devCH", request.url));
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        const sessionOnly = request.cookies.get(SESSION_ONLY)?.value === "1";
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, sessionCookie(options, sessionOnly)));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  // Admin pages, signed out: straight to sign-in, before the page starts. (The admin layout does
  // the same, but the page beside it had already begun and its refused request was recorded as an
  // error on every such visit, the keep-awake's included.)
  if (!user && request.method === "GET" && (path === "/admin" || path.startsWith("/admin/"))) {
    const signIn = NextResponse.redirect(new URL("/login?next=%2Fadmin", request.url));
    response.cookies.getAll().forEach((c) => signIn.cookies.set(c));
    return signIn;
  }
  // Admin pages: a signed-in person opens only what their role allows; anything else sends them
  // to their own start page. The database refuses the data as well; this keeps a typed address
  // from showing an empty or broken page.
  if (user && (path === "/admin" || path.startsWith("/admin/") || path === "/devCH")) {
    const { data } = await supabase.rpc("my_permissions");
    const perms = (data ?? {}) as Perms;
    if (!allowedPath(path, perms)) {
      const redirect = NextResponse.redirect(new URL(homeFor(perms) ?? "/account", request.url));
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
  }
  return response;
}

// /api/health and /api/pay (Safaricom's M-Pesa callbacks) are left out: they need no session
// (docs/supabase-keep-alive.md, docs/mpesa.md).
// It runs on the Node.js server in Dublin (vercel.json), beside the database in Ireland, not at the
// edge location nearest the visitor: its session and permission checks are database round trips,
// and from a distant edge each one crossed half the world on every page (measured 2026-12-29).
export const config = {
  runtime: "nodejs",
  matcher: ["/((?!api/health|api/pay/|api/search-index|pos-sw\\.js|pos\\.webmanifest|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
