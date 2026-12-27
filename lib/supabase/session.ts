/**
 * "Remember me" on the sign-in page. Ticked (the default): the session cookie lasts, so the person
 * stays signed in on that device. Unticked: this marker cookie is set, and every place that
 * writes the session cookie (server, middleware, browser) leaves out its lifetime, so the browser
 * forgets it when it closes. The marker holds no secret, and the browser must be able to read it.
 */
export const SESSION_ONLY = "sparkle-session-only";

type CookieOptions = { maxAge?: number; expires?: Date } & Record<string, unknown>;

/** The cookie's options, without a lifetime when the person chose not to be remembered. Removing a cookie (maxAge 0) is left alone. */
export function sessionCookie<T extends CookieOptions | undefined>(options: T, sessionOnly: boolean): T {
  if (!sessionOnly || !options || options.maxAge === 0) return options;
  const { maxAge: _maxAge, expires: _expires, ...rest } = options;
  return rest as T;
}
