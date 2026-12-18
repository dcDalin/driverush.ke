/**
 * `/` is the public landing page, one prerendered file for everyone (owner,
 * 2026-12-04). Someone signed in should never see it: this script, first in
 * `<head>`, sends them to their own home (`/home`) before anything paints,
 * when the session cookie is there. Only a hint: `/home` asks the server,
 * whose wall decides (an expired session goes to sign in from there).
 *
 * On every other page it marks `<html data-session>`, so the top bar draws
 * the account's skeleton (not "Sign in") until the browser has read the
 * session (the `session-hint` variant, `app.css`; `account-button.tsx`).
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
  return `try{if(new RegExp(${test}).test(document.cookie)){if(location.pathname==="/")location.replace("/home"+location.search);document.documentElement.setAttribute("data-session","")}}catch(e){}`;
}
