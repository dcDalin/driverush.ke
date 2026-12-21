/**
 * Who is who in the room together (docs/live/live-together.md): one colour
 * per person, the same on their cursor, their frame when followed, what they
 * picked, their pings and their face; and who a learner follows.
 */
import type { ClassState, Person } from "@workspace/live-protocol/room";

/** The host is route cyan; co-hosts and pointing learners the next ones. */
export const HOST_COLOUR = "#1fb6c1";
const STAFF_COLOURS = ["#f2a33a", "#b48cf2", "#7bd88f"] as const;
const LEARNER_COLOURS = ["#ff6f91", "#ffd166", "#7bd88f", "#9ad0ff"] as const;

function hash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** This person's colour in the class. */
export function colourOf(room: ClassState, id: string): string {
  const p = room.people[id];
  if (!p || p.role === "host") return HOST_COLOUR;
  if (p.role === "cohost") {
    const cohosts = Object.values(room.people)
      .filter((q) => q.role === "cohost")
      .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    const at = Math.max(
      0,
      cohosts.findIndex((q) => q.id === id),
    );
    return STAFF_COLOURS[at % STAFF_COLOURS.length]!;
  }
  return LEARNER_COLOURS[hash(id) % LEARNER_COLOURS.length]!;
}

/** Who a learner follows: the presenter, else the host, else any staffer. */
export function leadOf(room: ClassState): Person | null {
  if (room.presenter) {
    const p = room.people[room.presenter];
    if (p?.connected) return p;
  }
  const people = Object.values(room.people).filter((p) => p.connected);
  return (
    people.find((p) => p.role === "host") ??
    people.find((p) => p.role === "cohost") ??
    null
  );
}

/** "Mr Otieno" stays whole; "Amina Wanjiru" is "Amina". */
export function shortName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? name;
  return /^(mr|mrs|ms|miss|dr)\.?$/i.test(first) ? name.trim() : first;
}

/** Two letters for a face: "Mr Otieno" is "MO", "Amina" is "AM". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0]![0]! + words[1]![0]!).toUpperCase();
  return (words[0] ?? "?").slice(0, 2).toUpperCase();
}

/** Learners here now, and how many of them have the class out of sight. */
export function watching(room: ClassState): {
  here: number;
  away: Person[];
} {
  const learners = Object.values(room.people).filter(
    (p) => p.role === "learner" && p.connected,
  );
  return {
    here: learners.length,
    away: learners
      .filter((p) => p.away)
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}
