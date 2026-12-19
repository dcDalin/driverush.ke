/**
 * The driving schools on the board, as data from Supabase instead of code.
 *
 * One school at a time owns every place a school shows: the learner's car
 * wears its paint and roof board, the table's brass plates and one green
 * corner of the board carry its marks, the classroom's walls its pictures,
 * and the loader and the "ready for the real test" card name it. A school
 * learner always sees their own school; everyone else sees the exclusive
 * liveries in turn (`~/lib/board/sponsor-visit`), never a driving school's.
 * A sponsoring school (`live`) is named in the site's row of the board's
 * schools (`BoardSchools`).
 *
 * Where it comes from: `board_schools()` returns each active school's
 * profile and live livery as school-media paths. The server reads it once
 * every few minutes (`school-catalog.server.ts`) and hands it to the page in
 * the root loader, already turned into URLs (`toSponsor`); the root primes
 * this store before anything renders, so pages drawn on the server and woken
 * in the browser see the same schools. Without Supabase the list is empty:
 * plain cars, no credits.
 *
 * Adding or changing a school's look: `scripts/sponsor-art` (the art), then
 * `npm run livery:publish <slug>` and Publish in the console
 * (docs/schools/media.md). No commit, no deploy.
 */
import type { CarPaint, Sponsor, TopBoard } from "@workspace/board-3d/school";
import * as React from "react";

import { useFreshList } from "~/lib/fresh-list";

export type { CarPaint, Sponsor, TopBoard };
export { mediaUrl, toSponsor } from "@workspace/board-3d/school";

/** Where a school shows, for counting. */
export type SponsorPlace =
  | "car"
  | "room"
  | "plate"
  | "board"
  | "loader"
  | "ready_card"
  | "credit"
  /** Named on screen during the opening turn round the car. */
  | "showcase"
  /** A roadside billboard in a lesson scene (`world3d/brand-billboard.tsx`). */
  | "billboard"
  /** The site footer's row of schools on the board. */
  | "footer"
  /** The About page's section on the schools. */
  | "about"
  /** The driving schools guide's section on the schools. */
  | "guide"
  /** The board page's section on the schools (`/model-town-board`). */
  | "board_page"
  /** The home page's row of schools. */
  | "home"
  /** The board course's start card: the car in its picture, named under it. */
  | "course";

// ── The store ─────────────────────────────────────────────────────────────

let schools: readonly Sponsor[] = [];
/** Shown on top of the list for this tab only (a staff preview). */
let preview: Sponsor | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/**
 * Sets the schools. The root calls it with its loader data during render,
 * before any child reads the list, so it tells no one (a store must not
 * update other components mid-render); the background refresh calls it with
 * `{ announce: true }`. Calling it again with the same list is free.
 */
export function primeCatalog(
  list: readonly Sponsor[],
  { announce = false }: { announce?: boolean } = {},
) {
  if (list === schools) return;
  schools = list;
  if (announce) notify();
}

/** A staff preview of a draft livery, in this tab only. */
export function previewSchool(sponsor: Sponsor | null) {
  preview = sponsor;
  notify();
}

/** Every school (with the staff preview first, if one is set). */
export function catalog(): readonly Sponsor[] {
  if (!preview) return schools;
  return [preview, ...schools.filter((s) => s.id !== preview!.id)];
}

let snapshot = catalog();
function readSnapshot() {
  const next = catalog();
  if (
    next.length !== snapshot.length ||
    next.some((s, i) => s !== snapshot[i])
  ) {
    snapshot = next;
  }
  return snapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The schools, re-rendering when the list changes. */
export function useCatalog(): readonly Sponsor[] {
  return React.useSyncExternalStore(subscribe, readSnapshot, readSnapshot);
}

/** The schools sponsoring now, in the list's order. */
export function liveSchools(list: readonly Sponsor[] = catalog()) {
  return list.filter((s) => s.live);
}

// ── Picking a school ──────────────────────────────────────────────────────

export function sponsorById(
  id: string | null | undefined,
  list: readonly Sponsor[] = catalog(),
): Sponsor | null {
  if (!id) return null;
  return list.find((s) => s.id === id) ?? null;
}

/**
 * The school for this visit, or none.
 *
 * 1. `override` (from `?sponsor=`), sponsoring or not, so a school can be
 *    shown its own car and promo videos can be recorded;
 * 2. the sponsoring schools take turns (owner, 2026-11-21; every task since
 *    2026-11-22): after the school a learner saw last (`last`) comes the next
 *    in the list, so everyone sees every school; with none seen yet, one is
 *    drawn by `roll` (0 up to, not including, 1).
 */
export function pickSponsor({
  roll,
  override,
  last,
  list = catalog(),
}: {
  roll: number;
  override?: string | null;
  /** The school this learner saw last, if any. */
  last?: string | null;
  list?: readonly Sponsor[];
}): Sponsor | null {
  if (override) {
    const asked = list.find((s) => s.id === override);
    if (asked) return asked;
  }
  const active = liveSchools(list);
  if (!active.length) return null;
  const before = last ? active.findIndex((s) => s.id === last) : -1;
  if (before >= 0) return active[(before + 1) % active.length]!;
  const at = Math.min(
    active.length - 1,
    Math.max(0, Math.floor(roll * active.length)),
  );
  return active[at]!;
}

// ── Keeping it fresh ──────────────────────────────────────────────────────

/**
 * Refreshes the list in the background when the page's copy is old (a
 * prerendered page carries the build's; the installed app keeps pages for
 * days): at most one GET per phone every ten minutes (`useFreshList`),
 * cached by the CDN.
 */
export function useCatalogRefresh(loadedAt: number | null) {
  useFreshList("/api/board-schools", loadedAt, takeSchools);
}

function takeSchools(body: { schools?: Sponsor[] }) {
  if (body.schools) primeCatalog(body.schools, { announce: true });
}
