/** Set while the visitor chose not to stay signed in: their session then ends with the browser. */
export const SESSION_ONLY_COOKIE = "session-only";

/** Without a lifetime, a cookie goes when the browser closes. Deletions (maxAge 0) stay as they are. */
export function sessionCookieOptions<T extends { maxAge?: number; expires?: unknown }>(options: T, sessionOnly: boolean): T {
  if (!sessionOnly || options.maxAge === 0) return options;
  return { ...options, maxAge: undefined, expires: undefined };
}
