/**
 * The name a learner shows on the leaderboards (owner, 2026-12-03): a first
 * name and the surname's initial ("Mark K."), or a name they write, within
 * a rule that keeps anything that reaches a person off the boards (no
 * email, link or phone number). The database has the same rule
 * (`private.short_name`, `private.valid_display_name` in
 * supabase/schemas/_private/display_names.sql): change one, change both.
 * Both are tested on the same examples.
 */

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;
/** Shown when a learner has no name at all. */
export const NO_NAME = "Learner";

const WEB_TAIL =
  /[\p{L}\p{N}-]\.(com|net|org|ke|co|io|app|me|info|biz|xyz|link|site|online|tv|ly|gg|africa|dev|shop|store)(?![\p{L}\p{N}_])/iu;

/** Trimmed, with single spaces: what the database keeps. */
export function normaliseDisplayName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

/** Why a name is refused, or null when it is allowed. */
export function displayNameProblem(name: string): string | null {
  if (name.length < DISPLAY_NAME_MIN) return "At least 2 characters.";
  if (name.length > DISPLAY_NAME_MAX) return "At most 40 characters.";
  if (name !== name.trim() || /\s\s/.test(name) || /\p{Cc}/u.test(name))
    return "Use single spaces between words.";
  if (!/\p{L}/u.test(name)) return "Use at least one letter.";
  if (name.includes("@")) return "No email addresses.";
  if (/(:\/\/|https?:|www\.)/i.test(name) || WEB_TAIL.test(name))
    return "No links or web addresses.";
  if (name.replace(/[^0-9]/g, "").length >= 7) return "No phone numbers.";
  return null;
}

export function validDisplayName(name: string): boolean {
  return displayNameProblem(name) === null;
}

/**
 * A full name as the boards show it: the first word and the last word's
 * initial ("Mark Kamau" is "Mark K."), the first word alone when there is
 * one, null when there is none or it would break the rule.
 */
export function shortName(fullName: string | null | undefined): string | null {
  const words = normaliseDisplayName(fullName ?? "").split(" ");
  const first = words[0];
  if (!first) return null;
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const name = last
    ? `${first.slice(0, 30)} ${last.slice(0, 1).toUpperCase()}.`
    : first.slice(0, 30);
  return validDisplayName(name) ? name : null;
}

/** The name shown: the one written, else the short name, else "Learner". */
export function shownName(
  displayName: string | null | undefined,
  fullName: string | null | undefined,
): string {
  return displayName || shortName(fullName) || NO_NAME;
}
