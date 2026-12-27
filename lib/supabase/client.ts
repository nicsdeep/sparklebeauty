import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { SESSION_ONLY, sessionCookie } from "./session";

/**
 * Browser Supabase client (signed-in user's session, anon key), for what must run in the browser:
 * photo uploads straight to Storage (skipping the server-action size limit), live updates
 * (lib/live.ts) and search suggestions as you type (components/search-suggest.tsx). RLS still
 * decides what each user may read or change.
 *
 * It writes the session cookie itself when it renews the session, so it follows "Remember me"
 * too (lib/supabase/session.ts): no lifetime on the cookie when the person chose not to be remembered.
 */
export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? "" })),
      setAll: (toSet) => {
        const sessionOnly = parseCookieHeader(document.cookie).some((c) => c.name === SESSION_ONLY && c.value === "1");
        toSet.forEach(({ name, value, options }) => { document.cookie = serializeCookieHeader(name, value, sessionCookie(options, sessionOnly)); });
      },
    },
  });
}
