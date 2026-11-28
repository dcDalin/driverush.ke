/**
 * Where a sign-in may send someone next: a path on this site, never another
 * site. `/\evil.test`, `/%5Cevil.test` and a tab inside `//` all read as
 * another host to a browser, so anything with a backslash or a control
 * character, raw or %-encoded, goes home instead (the pen test, 2026-11-28).
 */
const BASE = "https://driverush.invalid";

export function safeNext(raw: string | null | undefined): string {
  if (!raw || raw.length > 2048) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return "/";
  }
  for (const text of [raw, decoded]) {
    // eslint-disable-next-line no-control-regex
    if (/[\\\u0000-\u001f\u007f]/.test(text) || text.startsWith("//")) {
      return "/";
    }
  }
  const url = new URL(raw, BASE);
  if (url.origin !== BASE) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
