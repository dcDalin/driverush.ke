/**
 * Usernames and names (owner, 2026-12-04), as the database rules them
 * (`supabase/schemas/_private/usernames.sql`: `username_problem`,
 * `reserved_usernames`, `valid_full_name`, `mask_username`): change one,
 * change both. `username.test.ts` reads the SQL to keep them in step, and
 * checks every first part of an address in `app/routes.ts` is reserved (a
 * profile lives at `/<username>`).
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const NAME_MAX = 80;

/** 3 to 20 of a-z, 0-9 and _ (written in lower case). */
export const USERNAME_RULE = /^[a-z0-9_]{3,20}$/;

export const RESERVED_USERNAMES: readonly string[] = [
  // addresses (app/routes.ts)
  "about",
  "account",
  "api",
  "auth",
  "blogs",
  "console",
  "courses",
  "credits",
  "design",
  "guides",
  "home",
  "learn",
  "leaderboard",
  "ntsa",
  "pass",
  "practice",
  "privacy",
  "school",
  "start",
  "theory",
  "tools",
  "welcome",
  "signin",
  "signup",
  "signout",
  "tiktok",
  // kept for later pages and for names that pretend to be us
  "admin",
  "administrator",
  "app",
  "assets",
  "billing",
  "blog",
  "board",
  "contact",
  "dashboard",
  "driverush",
  "driverushke",
  "driving",
  "email",
  "explore",
  "faq",
  "help",
  "invite",
  "invites",
  "join",
  "legal",
  "login",
  "logout",
  "mail",
  "moderator",
  "news",
  "notifications",
  "null",
  "offline",
  "official",
  "owner",
  "payments",
  "pricing",
  "profile",
  "register",
  "root",
  "schools",
  "search",
  "security",
  "settings",
  "share",
  "signs",
  "staff",
  "static",
  "support",
  "system",
  "team",
  "terms",
  "test",
  "undefined",
  "user",
  "users",
  "www",
];

const RESERVED = new Set(RESERVED_USERNAMES);

/** A username as it is saved: trimmed, lower case. */
export function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

/** What is wrong with a username, as a sentence; null when it may be taken. */
export function usernameProblem(value: string): string | null {
  const name = normalizeUsername(value);
  if (name.length < USERNAME_MIN) return "Use at least 3 characters.";
  if (name.length > USERNAME_MAX) return "Use at most 20 characters.";
  if (!USERNAME_RULE.test(name))
    return "Use only letters, numbers and _ (no spaces).";
  if (!/[a-z]/.test(name)) return "Use at least one letter.";
  if (RESERVED.has(name)) return "That username is kept for DriveRush.";
  return null;
}

/** A name with its spaces made single and trimmed, as it is saved. */
export function tidyName(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

const LINK = /(:\/\/|https?:|www\.)/i;
const DOMAIN =
  /[a-z0-9-]\.(com|net|org|ke|co|io|app|me|info|biz|xyz|link|site|online|tv|ly|gg|africa|dev|shop|store)\b/i;

/** What is wrong with a person's name, as a sentence; null when it is fine. */
export function fullNameProblem(value: string): string | null {
  const name = tidyName(value);
  if (name.length < 2) return "Write your name.";
  if (name.length > NAME_MAX) return "Use at most 80 characters.";
  if (!/\p{L}/u.test(name)) return "Use letters in your name.";
  if (name.includes("@")) return "Your name, not an email.";
  if (LINK.test(name) || DOMAIN.test(name)) return "Your name, not a link.";
  if (name.replace(/\D/g, "").length >= 7)
    return "Your name, not a phone number.";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return "Use letters in your name.";
  return null;
}

/** A private learner's username as other learners see it ("m****"). */
export function maskUsername(username: string) {
  return username ? `${username[0]}****` : "";
}

/** A username to suggest from a name or an email ("Mark Kamau" -> "mark_kamau"). */
export function suggestUsername(nameOrEmail: string) {
  const base = nameOrEmail
    .split("@")[0]!
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, USERNAME_MAX);
  if (!base) return "";
  const named = /[a-z]/.test(base) ? base : `driver_${base}`.slice(0, 20);
  return usernameProblem(named) ? "" : named;
}
