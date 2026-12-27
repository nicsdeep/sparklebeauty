import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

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
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

// /api/health and /api/pay (Safaricom's M-Pesa callbacks) are left out: they need no session
// (docs/supabase-keep-alive.md, docs/mpesa.md).
export const config = {
  matcher: ["/((?!api/health|api/pay/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
