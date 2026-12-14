/**
 * The school on the board right now, picked in the browser and shared by
 * everything that shows it (car, roof board, plates, board, room, loader,
 * cards).
 *
 * Whose cars a learner sees is the learner's entitlement's to say, never the
 * address's (owner, 2026-12-05; `liveryRule` in `~/lib/auth/entitlement`):
 * on a running school pass, that school's livery and no other; everyone
 * else, paid or free, sees the exclusive liveries take turns
 * (`promoSponsors`), never a driving school's (owner, 2026-12-10: never
 * plain cars). Nothing a learner can
 * type picks one: there is no `?school=` any more, and what this module
 * keeps on the device only ever chooses among the turns they may see.
 *
 * The turns move on with every new task or level (`startRound`); a retry of
 * the same task keeps its school. The school shown is kept for the tab, so a
 * reload shows the same one, and the last one seen for the device, so the
 * next visit carries on from there.
 *
 * Staff only (the wall's `me.staff`, from the session's role):
 *   `?sponsor=<id>`  holds that school, live or not, with no turns: for
 *                    showing a school its own car, checking one before it
 *                    goes live, and recording promo videos
 *                    (`holdForStaff`, from `board-play.tsx`).
 *   `?livery=<id>`   holds a draft livery for a preview (`holdPreview`;
 *                    the database refuses anyone else).
 *
 * The schools themselves come from `~/lib/board/school-catalog` (Supabase).
 */
import * as React from "react";

import { analytics, withPostHog } from "~/lib/analytics";
import {
  catalog,
  pickSponsor,
  previewSchool,
  type Sponsor,
  sponsorById,
  type SponsorPlace,
} from "~/lib/board/school-catalog";
import { promoSponsors } from "~/lib/promos/sponsors";
import { promos } from "~/lib/promos/store";

/**
 * Who takes turns on the board for a learner with no running school pass:
 * the exclusive liveries live now (owner, 2026-12-03), at most five.
 */
function rotation(): Sponsor[] {
  return promoSponsors(promos(), catalog());
}

/** The school on the board in this tab, so a reload keeps it. */
const NOW_KEY = "driverush:sponsor-now";
/** The school this learner saw last, kept on the device. */
const LAST_KEY = "driverush:sponsor-last";

function read(store: "sessionStorage" | "localStorage", key: string) {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}
function write(
  store: "sessionStorage" | "localStorage",
  key: string,
  value: string,
) {
  try {
    window[store].setItem(key, value);
  } catch {
    // Private windows: the school is still picked, only not remembered.
  }
}
/** The school on the board. `undefined` until one has been picked. */
let current: Sponsor | null | undefined;
/** Held by the entitlement or by staff: no turns. */
let held = false;
/** Held by staff (`?sponsor=`, `?livery=`): the entitlement leaves it be. */
let staffHeld = false;
/**
 * The school on the board has not had its task yet: it was just picked, or
 * just asked for in the address. The next task to start keeps it.
 */
let waiting = false;
/** How many tasks have started: schools are counted as seen once in each. */
let round = 0;
/** The task that started last. */
let task: { queue: readonly unknown[] | null; pos: number } = {
  queue: null,
  pos: -1,
};

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function show(next: Sponsor | null, { remember }: { remember: boolean }) {
  const changed = current === undefined || current?.id !== next?.id;
  // The same school can come back as another object (a staff preview of a
  // new livery, a refreshed list): the board still has to redraw.
  const redraw = changed || current !== next;
  current = next;
  if (next && remember) {
    write("localStorage", LAST_KEY, next.id);
    write("sessionStorage", NOW_KEY, next.id);
  }
  if (!redraw) return;
  if (!changed) {
    for (const listener of listeners) listener();
    return;
  }
  // Every event after this carries the school, so drives can be counted per
  // school. PostHog keeps registered properties across visits, so no school
  // clears the last one.
  withPostHog((ph) => {
    if (next) ph.register({ sponsor: next.id });
    else ph.unregister("sponsor");
  });
  for (const listener of listeners) listener();
}

/** The school on the board. Browser only; on the server it is always none. */
export function visitSponsor(): Sponsor | null {
  if (typeof window === "undefined") return null;
  if (current === undefined) {
    const list = rotation();
    waiting = true;
    // The one this tab showed last, if it is still one of the turns (only
    // ever one of them, whatever the device says), else the next turn.
    show(
      sponsorById(read("sessionStorage", NOW_KEY), list) ??
        pickSponsor({
          roll: Math.random(),
          last: read("localStorage", LAST_KEY),
          list,
        }),
      { remember: true },
    );
  }
  return current ?? null;
}

/**
 * Staff asked for this school with `?sponsor=<id>`: it holds the board for
 * this page, live or not (a live exclusive livery too, `promo-faras`), and
 * the learner's entitlement leaves it be. A school that does not exist (an
 * old link) holds nothing.
 */
export function holdForStaff(id: string | null): void {
  if (typeof window === "undefined" || !id) return;
  const school = sponsorById(id) ?? sponsorById(id, rotation());
  if (!school) return;
  visitSponsor();
  held = true;
  staffHeld = true;
  waiting = true;
  show(school, { remember: false });
}

/**
 * The site's own pictures of the board (`/tools/og?card=board-3d`): plain
 * cars, no school, whatever the turns or the entitlement say. The pictures
 * are the same for every school (owner, 2026-12-05), so none wears one's
 * paint.
 */
export function holdPlain(): void {
  if (typeof window === "undefined") return;
  held = true;
  staffHeld = true;
  waiting = true;
  show(null, { remember: false });
}

/**
 * A new task or level is starting: the next live school takes the board. The
 * first task after a school was picked or asked for keeps it.
 *
 * `queue` and `pos` say which task it is (the game's list of tasks, and the
 * place in it): told twice about the same task, it does nothing the second
 * time.
 */
export function startRound(queue: readonly unknown[], pos: number): void {
  if (typeof window === "undefined") return;
  if (task.queue === queue && task.pos === pos) return;
  task = { queue, pos };
  const had = visitSponsor();
  round += 1;
  if (waiting) {
    waiting = false;
    return;
  }
  if (held) return;
  show(pickSponsor({ roll: Math.random(), last: had?.id, list: rotation() }), {
    remember: true,
  });
}

/** The school the next task will show, when it is another one. */
export function nextSchool(): Sponsor | null {
  if (typeof window === "undefined" || held || !current) return null;
  const next = pickSponsor({ roll: 0, last: current.id, list: rotation() });
  return next && next.id !== current.id ? next : null;
}

/**
 * What the signed-in learner's entitlement asks of the board
 * (`~/lib/auth/entitlement.ts`): their school's livery, or the usual turns
 * (a school with no live livery too). Only a staff hold wins (promo videos, checking a school's
 * car).
 */
let ruled = false;
export function applyLiveryRule(
  rule: { kind: "rotate" } | { kind: "school"; sponsorId: string },
): void {
  if (typeof window === "undefined") return;
  visitSponsor();
  if (staffHeld) return;
  // A school's own learners see its livery whether or not it sponsors; one
  // with no live livery leaves them the turns, never plain cars.
  const own = rule.kind === "school" ? sponsorById(rule.sponsorId) : null;
  if (!own?.livery) {
    if (!ruled) return;
    ruled = false;
    held = false;
    show(
      pickSponsor({
        roll: Math.random(),
        last: read("localStorage", LAST_KEY),
        list: rotation(),
      }),
      { remember: true },
    );
    return;
  }
  ruled = true;
  held = true;
  show(own, { remember: false });
}

/**
 * Staff preview a livery (a draft too) on the board: it joins the list for
 * this tab and is held like `?sponsor=`.
 */
export function holdPreview(sponsor: Sponsor): void {
  if (typeof window === "undefined") return;
  // What the board held before the first preview, for `releasePreview`.
  if (!before) {
    visitSponsor();
    before = { current: current ?? null, held, staffHeld };
  }
  previewSchool(sponsor);
  visitSponsor();
  held = true;
  staffHeld = true;
  show(sponsor, { remember: false });
}

let before: {
  current: Sponsor | null;
  held: boolean;
  staffHeld: boolean;
} | null = null;

/**
 * The preview is over (`/schools` closing its look at a car on the board):
 * the board goes back to the school it held before, held as it was, so a
 * learner's own school or turns are untouched.
 */
export function releasePreview(): void {
  if (typeof window === "undefined" || !before) return;
  previewSchool(null);
  held = before.held;
  staffHeld = before.staffHeld;
  show(before.current, { remember: false });
  before = null;
}

const none = () => null;
const snapshot = () => current ?? null;

/** The school on the board, after hydration (none on the first paint). */
export function useVisitSponsor(): Sponsor | null {
  const sponsor = React.useSyncExternalStore(subscribe, snapshot, none);
  // Picked after the first paint, never during a render.
  React.useEffect(() => {
    visitSponsor();
  }, []);
  return sponsor;
}

const shown = new Set<string>();

/** Counts a school as seen in a place, once per place per task. */
export function sponsorShown(sponsor: Sponsor | null, place: SponsorPlace) {
  if (!sponsor) return;
  const key = `${round}:${sponsor.id}:${place}`;
  if (shown.has(key)) return;
  shown.add(key);
  analytics.sponsorShown({ school: sponsor.id, place });
}

export function sponsorLinkClicked(sponsor: Sponsor, place: SponsorPlace) {
  analytics.sponsorLinkClicked({ school: sponsor.id, place });
}
