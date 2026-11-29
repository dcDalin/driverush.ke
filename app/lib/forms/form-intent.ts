/**
 * The `intent` an action dispatches on. remix-hook-form posts every value
 * JSON-quoted (`"add-student"`); a fetcher or a plain form posts it raw.
 * This reads both.
 *
 * A form that names more than one intent is not one the app sent: the
 * answer is "", which every action refuses. (Otherwise one check could read
 * the first and the change the last: the pen test, 2026-11-28.)
 */
export function readFormIntent(formData: FormData): string {
  const all = formData.getAll("intent");
  if (all.length !== 1) return "";
  const raw = all[0];
  if (typeof raw !== "string") return "";
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : raw;
  } catch {
    return raw;
  }
}

/**
 * A fetcher's or plain form's fields as an object for a zod schema. A field
 * sent twice is refused (null), so a schema never sees a value chosen by
 * the order of the fields.
 */
export function formFields(formData: FormData): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const [key, value] of formData) {
    if (typeof value !== "string") continue;
    if (key in out) return null;
    out[key] = value;
  }
  return out;
}
