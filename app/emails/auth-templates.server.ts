/**
 * Supabase Auth's three code emails as HTML, from `CodeEmail`: what
 * `npm run emails:build` writes to `supabase/templates/` (and the test
 * compares, so the files never drift from the component).
 */
import { createElement } from "react";

import { AUTH_EMAILS, CodeEmail } from "~emails/code.tsx";
import { renderEmail } from "~emails/render.ts";

export type AuthTemplate = keyof typeof AUTH_EMAILS;

export function authTemplateHtml(name: AuthTemplate): string {
  return `${renderEmail(createElement(CodeEmail, AUTH_EMAILS[name]))}\n`;
}

export const AUTH_TEMPLATES = Object.keys(AUTH_EMAILS) as AuthTemplate[];
