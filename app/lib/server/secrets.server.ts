/**
 * The secrets a production server with accounts on must have. Without
 * SESSION_SECRET the flash toasts are signed with remix-toast's public
 * default; without HONEYPOT_SECRET each server instance seals forms with
 * its own random key (forms fail across instances). Account routes refuse
 * to run without them (`getRequestClient`), public pages are unaffected.
 */
export function serverSecretProblems(
  env: Record<string, string | undefined> = process.env,
): string[] {
  if (env.NODE_ENV !== "production" || !env.SUPABASE_URL) return [];
  return ["SESSION_SECRET", "HONEYPOT_SECRET"].filter(
    (name) => (env[name] ?? "").length < 32,
  );
}
