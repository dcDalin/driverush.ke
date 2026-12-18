/**
 * `/pass`'s loader streams the learner's schools (owner, 2026-12-05: the
 * page paints its frame first) unless the address names one. Tests read
 * the page as one object: the frame, with the schools' read merged in.
 */
import type { Settled } from "~/lib/stream";

type Page = Record<string, unknown> & {
  state: string;
  schools?:
    | Settled<Record<string, unknown>>
    | Promise<Settled<Record<string, unknown>>>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function withSchools<T extends Page>(page: T): Promise<any> {
  if (page.state !== "ok" || !page.schools) return page;
  const read = await page.schools;
  if (!read.ok) throw read.error;
  return { ...page, ...read.value };
}
