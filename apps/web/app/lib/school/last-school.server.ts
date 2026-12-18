/**
 * The school someone opened last (owner, 2026-11-30), so `/school` takes a
 * person who runs several straight back to it. The address stays the source
 * of truth (`/school/:schoolId`); this only remembers, it never grants: the
 * dashboard's loader checks membership on every request, and a school they
 * left is simply not found among theirs. HttpOnly, `/school` only, a year.
 */
const NAME = "dr_school";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The id in the request's cookie, if it is one. */
export function lastSchoolFrom(request: Request): string | null {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === NAME) {
      const value = decodeURIComponent(rest.join("="));
      return UUID.test(value) ? value : null;
    }
  }
  return null;
}

/** A `Set-Cookie` value remembering this school. */
export function rememberSchool(schoolId: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${NAME}=${encodeURIComponent(schoolId)}; Path=/school; Max-Age=31536000; SameSite=Lax; HttpOnly${secure}`;
}
