/**
 * Supabase Auth's emails as HTML: the three code emails (`CodeEmail`) and
 * the security notices (`NoticeEmail`, owner 2026-12-04), what
 * `npm run emails:build` writes to `supabase/templates/` (and the test
 * compares, so the files never drift from the components).
 */
import { createElement } from "react";

import { AUTH_EMAILS, AUTH_NOTICES, CodeEmail } from "~emails/code.tsx";
import { NoticeEmail } from "~emails/notice.tsx";
import { renderEmail } from "~emails/render.ts";

export type AuthCodeTemplate = keyof typeof AUTH_EMAILS;
export type AuthNoticeTemplate = keyof typeof AUTH_NOTICES;
export type AuthTemplate = AuthCodeTemplate | AuthNoticeTemplate;

const ORIGIN = "{{ .SiteURL }}";

function isNotice(name: AuthTemplate): name is AuthNoticeTemplate {
  return name in AUTH_NOTICES;
}

export function authTemplateHtml(name: AuthTemplate): string {
  if (isNotice(name)) {
    const notice = AUTH_NOTICES[name];
    return `${renderEmail(
      createElement(NoticeEmail, {
        heading: notice.heading,
        lines: [...notice.lines],
        button: {
          label: notice.button.label,
          href: `${ORIGIN}${notice.button.path}`,
        },
        origin: ORIGIN,
        footer:
          "DriveRush sends this when your account's password changes, so you always know.",
      }),
    )}\n`;
  }
  return `${renderEmail(createElement(CodeEmail, AUTH_EMAILS[name]))}\n`;
}

/** The code emails (each carries `{{ .Token }}`). */
export const AUTH_CODE_TEMPLATES = Object.keys(
  AUTH_EMAILS,
) as AuthCodeTemplate[];

/** The security notices (no code). */
export const AUTH_NOTICE_TEMPLATES = Object.keys(
  AUTH_NOTICES,
) as AuthNoticeTemplate[];

export const AUTH_TEMPLATES: AuthTemplate[] = [
  ...AUTH_CODE_TEMPLATES,
  ...AUTH_NOTICE_TEMPLATES,
];
