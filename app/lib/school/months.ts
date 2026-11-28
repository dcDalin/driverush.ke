/** A school month can be renewed in its last 7 days (the database checks it too). */
export const RENEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function renewable(
  student: { endsAt: string | null },
  now = Date.now(),
) {
  return Boolean(
    student.endsAt && Date.parse(student.endsAt) - now <= RENEW_WINDOW_MS,
  );
}
