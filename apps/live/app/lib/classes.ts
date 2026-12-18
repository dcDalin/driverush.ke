/**
 * Live classes as the screens see them, and the rules for when each can be
 * joined (docs/live/classroom.md, Starting and ending).
 *
 * Until the database has live classes (docs/live/data-model.md, phase 2 in
 * docs/live/roadmap.md) the list is SAMPLE_CLASSES: made up, placed around
 * the moment the page opens so every state shows (live now, soon, later,
 * ended with a recording, a pass that ended). The screens say so. When the
 * real ones arrive, `app/database/` answers the same `LiveClass` shape and
 * this file keeps only the rules.
 */

export type ClassRole = "host" | "cohost" | "learner";

/** Why someone may not join (from `live_join_check`, later). */
export type JoinRefusal = "pass_ended" | "not_invited";

export type Chapter = { atMinute: number; title: string };

export type LiveClass = {
  id: string;
  title: string;
  /** One line on what the class covers. */
  about: string;
  school: string;
  branch: string | null;
  instructor: string;
  startsAt: Date;
  minutes: number;
  role: ClassRole;
  invited: number;
  /** Set when the person may not join, and why. */
  refusal: JoinRefusal | null;
  /** A past class that was recorded. */
  recording: { minutes: number; chapters: Chapter[] } | null;
};

export type ClassState = "upcoming" | "opening" | "live" | "ended";

const MINUTE = 60_000;

/** Staff open the room this early; learners wait in it from `LEARNERS_EARLY`. */
export const HOSTS_EARLY = 30;
export const LEARNERS_EARLY = 15;

export function endsAt(liveClass: LiveClass) {
  return new Date(liveClass.startsAt.getTime() + liveClass.minutes * MINUTE);
}

/**
 * Where a class stands: `opening` is the time before the start when the
 * room is open (the green room, then the waiting room).
 */
export function classState(liveClass: LiveClass, now: Date): ClassState {
  const start = liveClass.startsAt.getTime();
  const early = liveClass.role === "learner" ? LEARNERS_EARLY : HOSTS_EARLY;
  if (now.getTime() >= endsAt(liveClass).getTime()) return "ended";
  if (now.getTime() >= start) return "live";
  if (now.getTime() >= start - early * MINUTE) return "opening";
  return "upcoming";
}

/** Whether the person can go in now. */
export function canEnter(liveClass: LiveClass, now: Date) {
  if (liveClass.refusal) return false;
  const state = classState(liveClass, now);
  return state === "opening" || state === "live";
}

export function isStaff(role: ClassRole) {
  return role !== "learner";
}

const TIME_ZONE = "Africa/Nairobi";

const clock = new Intl.DateTimeFormat("en-KE", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: TIME_ZONE,
});
const day = new Intl.DateTimeFormat("en-KE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: TIME_ZONE,
});
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });

function daysApart(a: Date, b: Date) {
  const key = (d: Date) => Date.parse(`${dayKey.format(d)}T00:00:00Z`);
  return Math.round((key(b) - key(a)) / (24 * 60 * MINUTE));
}

/** "Live now", "Starts in 12 min", "Today, 18:00", "Tomorrow, 18:00", "Tue 23 Dec, 18:00". */
export function whenLabel(liveClass: LiveClass, now: Date): string {
  const state = classState(liveClass, now);
  if (state === "live") return "Live now";
  const start = liveClass.startsAt;
  const minutes = Math.ceil((start.getTime() - now.getTime()) / MINUTE);
  if (state === "opening" || (minutes > 0 && minutes <= 60)) {
    return `Starts in ${minutes} min`;
  }
  const time = clock.format(start);
  const apart = daysApart(now, start);
  if (apart === 0) return `Today, ${time}`;
  if (apart === 1) return `Tomorrow, ${time}`;
  if (apart === -1) return `Yesterday, ${time}`;
  return `${day.format(start)}, ${time}`;
}

/** "45 min", "1 h 30 min". */
export function lengthLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "23:41" from seconds, for the class clock and the replay. */
export function clockLabel(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

export const ROLE_LABEL: Record<ClassRole, string> = {
  host: "You teach",
  cohost: "Co-host",
  learner: "Learner",
};

/** The made-up classes the screens show until scheduling is built. */
export function sampleClasses(now: Date): LiveClass[] {
  const at = (minutesFromNow: number) =>
    new Date(
      Math.round((now.getTime() + minutesFromNow * MINUTE) / (5 * MINUTE)) *
        (5 * MINUTE),
    );
  // Later and past classes at a school's usual hours, in Nairobi (UTC+3).
  const onDay = (days: number, hour: number) => {
    const date = new Date(now.getTime() + days * 24 * 60 * MINUTE);
    date.setUTCHours(hour - 3, 0, 0, 0);
    return date;
  };
  return [
    {
      id: "sample-roundabouts",
      title: "Roundabouts and lane choice",
      about: "Which lane, when to give way, and signalling off.",
      school: "Heltz Driving Academy",
      branch: "Westlands",
      instructor: "Mr Kamau",
      startsAt: at(-10),
      minutes: 60,
      role: "learner",
      invited: 148,
      refusal: null,
      recording: null,
    },
    {
      id: "sample-junctions",
      title: "T-junctions and yellow boxes",
      about: "Reading the junction before you reach it.",
      school: "Heltz Driving Academy",
      branch: "Westlands",
      instructor: "You",
      startsAt: at(20),
      minutes: 45,
      role: "host",
      invited: 62,
      refusal: null,
      recording: null,
    },
    {
      id: "sample-overtaking",
      title: "Overtaking on a single carriageway",
      about: "Mirrors, space, and when not to.",
      school: "Heltz Driving Academy",
      branch: null,
      instructor: "Ms Achieng",
      startsAt: onDay(1, 18),
      minutes: 45,
      role: "learner",
      invited: 180,
      refusal: null,
      recording: null,
    },
    {
      id: "sample-hill-starts",
      title: "Hill starts and parking",
      about: "The handbrake, the bite, and parking on a slope.",
      school: "Top Gear Driving School",
      branch: "Thika Road",
      instructor: "Mr Otieno",
      startsAt: onDay(3, 10),
      minutes: 60,
      role: "learner",
      invited: 95,
      refusal: "pass_ended",
      recording: null,
    },
    {
      id: "sample-model-town-basics",
      title: "The Model Town Board, from the start",
      about: "Every road, sign and rule on the board, in one go.",
      school: "Heltz Driving Academy",
      branch: "Westlands",
      instructor: "Mr Kamau",
      startsAt: onDay(-2, 18),
      minutes: 50,
      role: "learner",
      invited: 160,
      refusal: null,
      recording: {
        minutes: 48,
        chapters: [
          { atMinute: 0, title: "Welcome" },
          { atMinute: 4, title: "The roads and the signs" },
          { atMinute: 17, title: "First drives" },
          { atMinute: 31, title: "Who goes first? (poll)" },
          { atMinute: 40, title: "Your questions" },
        ],
      },
    },
    {
      id: "sample-pedestrians",
      title: "Zebra crossings and pedestrians",
      about: "Giving way, waiting, and the school zone.",
      school: "Heltz Driving Academy",
      branch: "Westlands",
      instructor: "You",
      startsAt: onDay(-5, 17),
      minutes: 45,
      role: "host",
      invited: 58,
      refusal: null,
      recording: {
        minutes: 44,
        chapters: [
          { atMinute: 0, title: "Welcome" },
          { atMinute: 6, title: "The zebra crossing" },
          { atMinute: 22, title: "Drives at the school" },
          { atMinute: 36, title: "Questions" },
        ],
      },
    },
  ];
}

/** One class by id, or null. */
export function findClass(id: string, now: Date): LiveClass | null {
  return sampleClasses(now).find((c) => c.id === id) ?? null;
}

/** My classes: now and next first, then the ended ones newest first. */
export function splitClasses(classes: LiveClass[], now: Date) {
  const ended = classes
    .filter((c) => classState(c, now) === "ended")
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
  const coming = classes
    .filter((c) => classState(c, now) !== "ended")
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return { coming, ended };
}
