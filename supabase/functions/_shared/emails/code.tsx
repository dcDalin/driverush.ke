/**
 * Supabase Auth's code emails (confirm an email, set a new password, sign in
 * with a code), drawn with the same frame as every other email. Built once
 * into `supabase/templates/*.html` (`npm run emails:build`): Supabase fills
 * in `{{ .Token }}` and `{{ .SiteURL }}` when it sends them.
 */
import { Heading, Section, Text } from "react-email";

import { EmailLayout } from "./layout.tsx";
import { EMAIL } from "./theme.ts";

export function CodeEmail({
  heading,
  intro,
  token = "{{ .Token }}",
  origin = "{{ .SiteURL }}",
}: {
  heading: string;
  intro: string;
  token?: string;
  origin?: string;
}) {
  return (
    <EmailLayout
      preview={`${intro} ${token}`}
      origin={origin}
      footer="If you did not ask for this code, you can ignore this email: nothing changes without it."
    >
      <Heading
        as="h1"
        style={{
          fontSize: 22,
          lineHeight: "28px",
          fontWeight: 800,
          margin: "0 0 14px",
        }}
      >
        {heading}
      </Heading>
      <Text
        style={{
          fontSize: 15,
          lineHeight: "24px",
          margin: "0 0 16px",
          color: EMAIL.ink2,
        }}
      >
        {intro}
      </Text>
      <Section
        style={{
          backgroundColor: EMAIL.codeBg,
          borderRadius: 12,
          padding: "16px 12px",
          textAlign: "center",
        }}
      >
        <Text
          style={{
            fontSize: 32,
            lineHeight: "40px",
            fontWeight: 800,
            letterSpacing: "0.28em",
            margin: 0,
            color: EMAIL.ink,
            fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
          }}
        >
          {token}
        </Text>
      </Section>
      <Text
        style={{
          fontSize: 14,
          lineHeight: "22px",
          margin: "16px 0 0",
          color: EMAIL.ink3,
        }}
      >
        It works for one hour.
      </Text>
    </EmailLayout>
  );
}

/** The three Auth emails, as `supabase/config.toml` names them. */
export const AUTH_EMAILS = {
  confirmation: {
    heading: "Confirm your email",
    intro: "Type this code in DriveRush to finish making your account:",
  },
  recovery: {
    heading: "Set a new password",
    intro: "Type this code in DriveRush to set a new password:",
  },
  magic_link: {
    heading: "Your sign-in code",
    intro: "Type this code in DriveRush to save your progress:",
  },
} as const;

/**
 * Supabase Auth's security notices (owner, 2026-12-04): sent after the
 * change, with no code; the button is the way back if it was not them.
 * Built into `supabase/templates/<name>.html` with the code emails.
 */
export const AUTH_NOTICES = {
  password_changed: {
    heading: "Your password was changed",
    lines: [
      "The password on your DriveRush account ({{ .Email }}) was just changed.",
      "If that was you, there is nothing to do. If it was not, set a new password now: it signs out whoever changed it.",
    ],
    button: { label: "Set a new password", path: "/forgot-password" },
  },
} as const;
