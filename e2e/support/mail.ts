/**
 * The local stack's mail catcher (Mailpit, port 54724): the newest
 * 6-digit code sent to an address. Polls, since the email lands a moment later.
 */
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54724";

type Summary = { ID: string; Created: string };

export async function latestCode(
  email: string,
  sentAfter: number,
): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=5`,
    );
    const { messages = [] } = (await search.json()) as { messages?: Summary[] };
    const fresh = messages.find(
      (m) => Date.parse(m.Created) >= sentAfter - 2000,
    );
    if (fresh) {
      const message = (await (
        await fetch(`${MAILPIT}/api/v1/message/${fresh.ID}`)
      ).json()) as { Text: string };
      const code = message.Text.match(/\b\d{6}\b/)?.[0];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No code reached ${email}`);
}

type Message = { ID: string; Created: string; Subject: string };
export type Email = { subject: string; text: string; html: string };

/**
 * The newest email to an address since `sentAfter` whose subject matches:
 * DriveRush's own emails (invites, hand-overs, reminders) and the sign-in
 * codes alike. Polls, since the email lands a moment later.
 */
export async function latestEmail(
  email: string,
  subject: RegExp,
  sentAfter = 0,
): Promise<Email> {
  for (let attempt = 0; attempt < 60; attempt++) {
    const search = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=20`,
    );
    const { messages = [] } = (await search.json()) as { messages?: Message[] };
    const found = messages.find(
      (m) =>
        subject.test(m.Subject) && Date.parse(m.Created) >= sentAfter - 2000,
    );
    if (found) {
      const full = (await (
        await fetch(`${MAILPIT}/api/v1/message/${found.ID}`)
      ).json()) as { Subject: string; Text: string; HTML: string };
      return { subject: full.Subject, text: full.Text, html: full.HTML };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email matching ${subject} reached ${email}`);
}

/** How many emails reached an address since `sentAfter` (no waiting). */
export async function emailsTo(email: string, sentAfter = 0) {
  const search = await fetch(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=50`,
  );
  const { messages = [] } = (await search.json()) as { messages?: Message[] };
  return messages.filter((m) => Date.parse(m.Created) >= sentAfter - 2000);
}

/** The button's link in an email (its first link to the app), as a path. */
export function linkIn(email: Email): string {
  const href = email.html.match(/href="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
  if (!href) throw new Error(`No link in "${email.subject}"`);
  const url = new URL(href);
  return `${url.pathname}${url.search}`;
}
