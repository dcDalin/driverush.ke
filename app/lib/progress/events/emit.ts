/**
 * Records a moment of practice as an event (owner, 2026-11-30): an attempt at
 * a driving task, a level finished, a sign graded, time spent. This is the
 * only part the stores import, so it stays tiny: it stamps the event (its own
 * id, the time, who and which track) and hands it to the outbox
 * (`outbox.ts`, IndexedDB, loaded only once there is something to keep),
 * which sends it when it can. Nothing here waits on the network.
 *
 * Everyone practising is signed in (owner, 2026-12-04), but an event can
 * come before the browser has read the session: it waits as this visit's
 * and is claimed for the account once it is known (`claimGuestEvents`).
 */

import { ACTIVE_TRACK_KEY, SYNCED_USER_KEY } from "../keys";

export type EventKind =
  | "level_started"
  | "level_completed"
  | "task_attempt"
  | "mock_finished"
  | "sign_graded"
  | "practice_time"
  | "paywall_seen"
  | "progress_reset"
  | "block_answered"
  /** A pass offer shown (`lib/pass/offer-shown.ts`): its surface. */
  | "offer_shown"
  /** A theory drill question graded (`theory-drill-store.ts`). */
  | "drill_graded";

export type EventFields = {
  level?: string;
  challenge?: string;
  sign?: string;
  payload?: Record<string, unknown>;
};

/** An event as kept on the phone and sent (`record_learner_events`). */
export type QueuedEvent = EventFields & {
  id: string;
  kind: EventKind;
  /** When it happened, on this phone's clock (ms). */
  at: number;
  /** The account it belongs to; null for a guest. */
  user: string | null;
  /** The board's track (board events only); null: the own track. */
  track: string | null;
  guest: boolean;
  /** This visit (a tab's session), to keep a guest's events to it. */
  visit: string;
};

/**
 * Board events go on the board's track; everything else on the own track
 * (signs, theory: a lesson's level events say `payload.kind: "lesson"`).
 */
const BOARD_KINDS = new Set<EventKind>([
  "level_started",
  "level_completed",
  "task_attempt",
  "mock_finished",
  "progress_reset",
]);

/** Events written straight to localStorage when the page goes away. */
export const SPILL_KEY = "driverush:outbox-spill";
/** This visit's id (per tab), shared with the flush triggers. */
export const VISIT_ID_KEY = "driverush:visit-id";
/** Fired after events are handed to the outbox, for the flush timer. */
export const EVENTS_QUEUED = "driverush:events-queued";

let buffer: QueuedEvent[] = [];
let draining = false;
let listening = false;

function visitId(): string {
  try {
    let id = window.sessionStorage.getItem(VISIT_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.sessionStorage.setItem(VISIT_ID_KEY, id);
    }
    return id;
  } catch {
    return "none";
  }
}

/** Writes what is still in memory to localStorage (the page is going away). */
function spill() {
  if (buffer.length === 0) return;
  try {
    const before = JSON.parse(
      window.localStorage.getItem(SPILL_KEY) ?? "[]",
    ) as QueuedEvent[];
    window.localStorage.setItem(
      SPILL_KEY,
      JSON.stringify([...before, ...buffer].slice(-300)),
    );
    buffer = [];
  } catch {
    // Storage full or blocked: these few are lost, the stores still have them.
  }
}

function drain() {
  if (draining || buffer.length === 0) return;
  draining = true;
  const batch = buffer;
  buffer = [];
  void import("./outbox")
    .then(({ addEvents }) => addEvents(batch))
    .then(() => window.dispatchEvent(new Event(EVENTS_QUEUED)))
    .catch(() => {
      // No outbox (offline before its code loaded, or storage blocked): keep
      // them in localStorage now; the outbox takes them in on its next send
      // (a failed module load is not retried within a page: the next load).
      buffer = [...batch, ...buffer];
      spill();
    })
    .finally(() => {
      draining = false;
    });
}

function schedule() {
  const idle = (window as { requestIdleCallback?: (cb: () => void) => number })
    .requestIdleCallback;
  if (idle) idle(drain);
  else window.setTimeout(drain, 50);
}

/** Records one event. Never throws, never waits. */
export function emitEvent(kind: EventKind, fields: EventFields = {}) {
  if (typeof window === "undefined") return;
  try {
    if (!listening) {
      listening = true;
      window.addEventListener("pagehide", spill);
    }
    const user = window.localStorage.getItem(SYNCED_USER_KEY);
    buffer.push({
      ...fields,
      id: crypto.randomUUID(),
      kind,
      at: Date.now(),
      user,
      // Board practice (time on the board included) is the board's track's;
      // a theory lesson's opening and finishing are the own track's, a board
      // lesson's (`course: "board"`) the board's.
      track:
        (BOARD_KINDS.has(kind) &&
          (fields.payload?.kind !== "lesson" ||
            fields.payload.course === "board") &&
          fields.payload?.kind !== "road_test") ||
        (kind === "practice_time" && fields.payload?.surface === "board")
          ? window.localStorage.getItem(ACTIVE_TRACK_KEY)
          : null,
      guest: user === null,
      visit: visitId(),
    });
    schedule();
  } catch {
    // Recording practice must never break practice.
  }
}

/** For tests: what is waiting in memory. */
export function pendingInMemory(): readonly QueuedEvent[] {
  return buffer;
}
