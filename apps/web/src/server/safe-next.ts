/**
 * Where to go after sign-in. Resolves the value first and checks the result, so
 * tricks like "/\evil.com", tabs or encoded slashes can't leave this site.
 */
export function safeNext(value: string | null, origin: string): string {
  if (!value) return "/home";
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin) return "/home";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/home";
  }
}
