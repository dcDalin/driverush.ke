/**
 * How practice figures read on the dashboards: time as hours and minutes,
 * and "when" as a day ("today", "3 days ago") in Nairobi time.
 */
import { kenyaDay } from "~/lib/daily-drive";

/** "2 h 10 m", "45 m", "under a minute", "none". */
export function formatDuration(seconds: number): string {
  if (seconds <= 0) return "none";
  if (seconds < 60) return "under a minute";
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} m`;
  return m === 0 ? `${h} h` : `${h} h ${m} m`;
}

/** "today", "yesterday", "3 days ago", "never". */
export function sinceDay(iso: string | null, now = Date.now()): string {
  if (!iso) return "never";
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "never";
  const days = Math.round(
    (Date.parse(kenyaDay(now)) - Date.parse(kenyaDay(at))) / 86_400_000,
  );
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/** "1 level" / "3 levels". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
