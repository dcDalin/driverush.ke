/**
 * `/` is the public landing page, one prerendered file for everyone (owner,
 * 2026-12-04). Someone signed in should never see it: this script, first in
 * `<head>`, sends them to their own home (`/home`) before anything paints,
 * when the session cookie is there. Only a hint: `/home` asks the server,
 * whose wall decides (an expired session goes to sign in from there).
 */

/** The name Supabase gives the session cookie for this project URL. */
export function authCookieName(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
}

/** The head script, or "" when the build has no Supabase settings. */
export function signedInHomeScript(supabaseUrl: string | undefined): string {
  if (!supabaseUrl) return "";
  const cookie = authCookieName(supabaseUrl).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  const test = JSON.stringify(`(^|; )${cookie}(\\.\\d+)?=`);
  return `try{if(location.pathname==="/"&&new RegExp(${test}).test(document.cookie))location.replace("/home"+location.search)}catch(e){}`;
}
