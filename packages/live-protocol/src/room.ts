/**
 * Everything about a live class except the board: who is in it and what
 * they may do, hands, the drive queue and who drives, chat, polls,
 * reactions, the referee's calls and the class's status
 * (docs/live/classroom.md, docs/live/realtime-protocol.md, Class talk and
 * Control). The Durable Object holds a `ClassState`; each screen holds the
 * same shape, kept up to date by `reduce` from the events it is sent.
 */
import type { RuleSet } from "@workspace/board-core/rules";
import { ALL_RULES } from "@workspace/board-core/rules";
import { z } from "zod";

import {
  type BoardState,
  emptyBoard,
  type Point,
  type Pose2,
  Pose2Schema,
} from "./board";

export type Role = "host" | "cohost" | "learner";
export const isStaffRole = (role: Role) => role !== "learner";

export type Permissions = {
  speak: boolean;
  draw: boolean;
  board: boolean;
};

export const NO_PERMS: Permissions = {
  speak: false,
  draw: false,
  board: false,
};
export const ALL_PERMS: Permissions = { speak: true, draw: true, board: true };

export type Person = {
  id: string;
  /** As this screen may see it: a learner sees others as @username. */
  name: string;
  role: Role;
  perms: Permissions;
  /** When their hand went up, or null. */
  hand: number | null;
  /** When they asked to drive, or null. */
  asked: number | null;
  /** Their mic is open (sending). */
  mic: boolean;
  /** Has a camera on (hosts and co-hosts only). */
  camera: boolean;
  connected: boolean;
  /** Their class tab is hidden (another tab, another app, the phone locked). */
  away?: boolean;
  /** Joined at, for the people list's order. */
  joinedAt: number;
};

/**
 * What a learner can say without a word: teaching signals, not party
 * emoji, so the instructor learns whether to go on, slow down or go again.
 */
export const REACTIONS = ["👍", "🤔", "🐢", "🔁", "👏"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_WORDS: Record<Reaction, string> = {
  "👍": "Got it",
  "🤔": "Not sure",
  "🐢": "Slower",
  "🔁": "Again",
  "👏": "Nice",
};

export type ChatMode = "on" | "off" | "hosts" | "slow";
export const SLOW_MODE_MS = 10_000;
export const CHAT_MAX = 300;
export const CHAT_KEEP = 200;

export type ChatMessage = {
  id: string;
  by: string;
  name: string;
  text: string;
  at: number;
  staff: boolean;
};

export type PollKind = "choice" | "yes-no" | "tap-car";
export type Poll = {
  id: string;
  kind: PollKind;
  question: string;
  /** Two to four answers ("Yes", "No" for yes-no; piece ids for tap-car). */
  options: string[];
  /** The right answer, when there is one, shown at the reveal. */
  correct: number | null;
  state: "open" | "closed" | "revealed";
  /** How many chose each option. Hosts see it live, learners at the reveal. */
  counts: number[];
  /** Answers so far, of how many learners there were when it opened. */
  answered: number;
  of: number;
};

export type Control = {
  /** Who drives; null is nobody (the host's own world). */
  holder: string | null;
  /** Bumps on every change, so an old driver's poses are dropped. */
  epoch: number;
  /** When the turn ends, or null for the host's own drive. */
  endsAt: number | null;
  /** Where the car starts this turn. */
  from: Pose2 | null;
};

export type Status = "waiting" | "live" | "ended";

export type Fault = {
  id: string;
  by: string;
  /** A fault id of `@workspace/board-core/referee` (`faultName` says it). */
  kind: string;
  /** A serious fault (a test would end on it), not a small one. */
  serious: boolean;
  x: number;
  z: number;
  at: number;
};

/**
 * What the host's screen shows, for learners following the instructor: a
 * box of board (centre and size, metres). Each screen fits the whole box to
 * its own shape, so a phone held upright sees all the host framed.
 */
/**
 * A view of the board: its middle and the spans it shows (metres), and how
 * it is seen (docs/live/live-together.md, The instructor's view): `tilt`,
 * how far it leans back from straight down (radians, 0 to `MAX_TILT`;
 * missing is the usual lean), `turn`, the board's bearing at the top of
 * the screen (radians, 0 north up), and `chase`, riding behind the driven
 * car and turning with it.
 */
export type Camera = {
  x: number;
  z: number;
  w: number;
  h: number;
  tilt?: number;
  turn?: number;
  chase?: boolean;
};
/** The lowest the camera leans: still above the cars' roofs. */
export const MAX_TILT = 1.2;

export const CameraSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
  w: z.number().min(5).max(400),
  h: z.number().min(5).max(400),
  tilt: z.number().min(0).max(MAX_TILT).optional(),
  turn: z.number().min(-Math.PI).max(Math.PI).optional(),
  chase: z.boolean().optional(),
});

/** A view the instructor named, to go back to in one tap. */
export type SavedView = { id: string; name: string; camera: Camera };
export const VIEW_NAME_MAX = 30;
export const VIEWS_KEPT = 9;

/**
 * An exercise (docs/live/exercises.md): what a drive is for, in the
 * instructor's words, from the start to the finish. Saved ones are set up
 * again in one tap; every turn on the wheel begins at the start.
 */
export type Exercise = {
  id: string;
  name: string;
  start: Pose2;
  /** Null is a free drive: no line to reach. */
  finish: Point | null;
};
/** The exercise on the board now: its words, and the saved one it is. */
export type ExerciseNow = { name: string; id: string | null };
export const EXERCISE_NAME_MAX = 60;
export const EXERCISES_KEPT = 9;

/**
 * Someone's cursor on the board, shared with the class (docs/live/
 * live-together.md): staff always, a learner while allowed to draw.
 */
export type Cursor = {
  x: number;
  z: number;
  /** The Pointer tool is held: drawn as a laser. */
  laser: boolean;
  /** A short line riding beside the cursor ("Mirror, signal, move"). */
  say: string | null;
  /** The piece they have picked, shown in their colour. */
  picked: string | null;
  at: number;
};
export const CURSOR_SAY_MAX = 60;

/** A ping: a ring that pulses where someone tapped with the pointer. */
export type Ping = {
  id: string;
  by: string;
  x: number;
  z: number;
  label: string | null;
  at: number;
};
export const PING_LABEL_MAX = 40;
export const PINGS_KEPT = 8;
/** How long a ping shows, ms. */
export const PING_MS = 3600;

/**
 * What the class is on now, set by the instructor: a title and, for a
 * lesson in steps, which step of how many. Learners see it always.
 */
export type Topic = {
  title: string;
  step: number | null;
  of: number | null;
  at: number;
};
export const TOPIC_MAX = 80;

export type ClassState = {
  status: Status;
  startedAt: number | null;
  people: Record<string, Person>;
  chat: ChatMessage[];
  chatMode: ChatMode;
  control: Control;
  /** Minutes a learner's turn lasts, 1 to 10. */
  turnMinutes: number;
  poll: Poll | null;
  faults: Fault[];
  rules: RuleSet;
  board: BoardState;
  /** The last op applied, for gaps. */
  seq: number;
  /** Who is pointing on the board now, by person. */
  cursors: Record<string, Cursor>;
  /** The last few pings, newest last. */
  pings: Ping[];
  /** The staffer presenting: every learner's view is held on theirs. */
  presenter: string | null;
  /** What the class is on now. */
  topic: Topic | null;
  /** The host's camera. */
  camera: Camera | null;
  /** Views the instructor named, in order (keys 1 to 9). */
  views: SavedView[];
  /** What the drive from the start to the finish is for, or null. */
  exercise: ExerciseNow | null;
  /** Exercises the instructor saved, in order. */
  exercises: Exercise[];
  /** The driven car, as last sent. */
  car: Pose2 | null;
  recording: boolean;
};

export function emptyClass(): ClassState {
  return {
    status: "waiting",
    startedAt: null,
    people: {},
    chat: [],
    chatMode: "on",
    control: { holder: null, epoch: 0, endsAt: null, from: null },
    turnMinutes: 3,
    poll: null,
    faults: [],
    rules: ALL_RULES,
    board: emptyBoard(),
    seq: 0,
    cursors: {},
    pings: [],
    presenter: null,
    topic: null,
    camera: null,
    views: [],
    exercise: null,
    exercises: [],
    car: null,
    recording: false,
  };
}

/** A chat line: trimmed, at most 300 letters, never empty. */
export function chatText(raw: string): string | null {
  const text = raw.replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
  return text.length > 0 ? text : null;
}

/** The raised hands, first up first. */
export function handsUp(people: Record<string, Person>): Person[] {
  return Object.values(people)
    .filter((p) => p.hand !== null && p.connected)
    .sort((a, b) => a.hand! - b.hand!);
}

/** Who asked to drive, first asked first. */
export function driveQueue(people: Record<string, Person>): Person[] {
  return Object.values(people)
    .filter((p) => p.asked !== null && p.connected)
    .sort((a, b) => a.asked! - b.asked!);
}

export function learners(people: Record<string, Person>): Person[] {
  return Object.values(people)
    .filter((p) => p.role === "learner" && p.connected)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function staff(people: Record<string, Person>): Person[] {
  return Object.values(people)
    .filter((p) => isStaffRole(p.role) && p.connected)
    .sort((a, b) => (a.role === "host" ? -1 : b.role === "host" ? 1 : 0));
}

/** A learner's place in the queue, from 1, or null. */
export function queuePlace(
  people: Record<string, Person>,
  id: string,
): number | null {
  const at = driveQueue(people).findIndex((p) => p.id === id);
  return at < 0 ? null : at + 1;
}

/** Messages a screen sends. */
/** At most this many shoved pieces ride on one pose. */
export const MAX_PUSHED = 12;
export const PushedSchema = z.object({
  id: z.string().max(16),
  pose: Pose2Schema,
});
export type Pushed = z.infer<typeof PushedSchema>;

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("op"),
    clientOpId: z.string(),
    op: z.any(),
  }),
  z.object({ type: z.literal("chat.send"), text: z.string() }),
  z.object({ type: z.literal("chat.delete"), id: z.string() }),
  z.object({
    type: z.literal("chat.mode"),
    mode: z.enum(["on", "off", "hosts", "slow"]),
  }),
  z.object({ type: z.literal("hand.raise") }),
  z.object({ type: z.literal("hand.lower"), userId: z.string().optional() }),
  z.object({ type: z.literal("hands.lower") }),
  z.object({ type: z.literal("react"), emoji: z.enum(REACTIONS) }),
  z.object({ type: z.literal("control.ask") }),
  z.object({ type: z.literal("control.cancel") }),
  z.object({
    type: z.literal("control.give"),
    userId: z.string(),
    minutes: z.number().int().min(1).max(10),
  }),
  /** More time on the wheel for whoever has it. */
  z.object({
    type: z.literal("control.extend"),
    minutes: z.number().int().min(1).max(5),
  }),
  z.object({ type: z.literal("control.take") }),
  z.object({ type: z.literal("control.release") }),
  /** What one learner may do, or every learner (`userId: "all"`). */
  z.object({
    type: z.literal("permit"),
    userId: z.string(),
    speak: z.boolean().optional(),
    draw: z.boolean().optional(),
    board: z.boolean().optional(),
  }),
  z.object({ type: z.literal("mute"), userId: z.string() }),
  z.object({ type: z.literal("mic"), on: z.boolean() }),
  z.object({
    type: z.literal("remove"),
    userId: z.string(),
    ban: z.boolean(),
  }),
  z.object({
    type: z.literal("poll.start"),
    kind: z.enum(["choice", "yes-no", "tap-car"]),
    question: z.string().min(1).max(140),
    options: z.array(z.string().min(1).max(60)).min(2).max(4),
    correct: z.number().int().min(0).max(3).nullable(),
  }),
  z.object({
    type: z.literal("poll.answer"),
    pollId: z.string(),
    answer: z.number().int().min(0).max(3),
  }),
  z.object({ type: z.literal("poll.close"), pollId: z.string() }),
  z.object({ type: z.literal("poll.reveal"), pollId: z.string() }),
  z.object({ type: z.literal("poll.clear") }),
  z.object({
    type: z.literal("fault"),
    kind: z.string().max(40),
    serious: z.boolean(),
    x: z.number(),
    z: z.number(),
  }),
  /** The driver's car came to the finish (its phone sees it). */
  z.object({ type: z.literal("finish.reached") }),
  z.object({ type: z.literal("class.start") }),
  z.object({ type: z.literal("class.end") }),
  z.object({ type: z.literal("recording"), on: z.boolean() }),
  z.object({
    type: z.literal("rules.set"),
    rules: z.record(z.string(), z.boolean()),
  }),
  z.object({
    type: z.literal("turn.minutes"),
    minutes: z.number().int().min(1).max(10),
  }),
  /** Where my cursor is on the board, or null when it left the board. */
  z.object({
    type: z.literal("cursor"),
    at: z.object({ x: z.number(), z: z.number() }).nullable(),
    laser: z.boolean().optional(),
    say: z.string().max(CURSOR_SAY_MAX).nullable().optional(),
    picked: z.string().max(16).nullable().optional(),
  }),
  z.object({
    type: z.literal("ping"),
    x: z.number(),
    z: z.number(),
    label: z.string().max(PING_LABEL_MAX).nullable().optional(),
  }),
  /** Hold every learner's view on mine, or let them go. */
  z.object({ type: z.literal("present"), on: z.boolean() }),
  /** What the class is on now (null clears it). */
  z.object({
    type: z.literal("topic"),
    title: z.string().max(TOPIC_MAX).nullable(),
    step: z.number().int().min(1).max(20).nullable().optional(),
    of: z.number().int().min(1).max(20).nullable().optional(),
  }),
  /** My class tab was hidden, or came back. */
  z.object({ type: z.literal("presence"), away: z.boolean() }),
  z.object({ type: z.literal("camera"), camera: CameraSchema }),
  /** Name this view for the class (staff). */
  z.object({
    type: z.literal("view.save"),
    name: z.string().max(VIEW_NAME_MAX),
    camera: CameraSchema,
  }),
  z.object({ type: z.literal("view.remove"), id: z.string().max(64) }),
  /** What the drive is for, in a line (staff; empty clears it). */
  z.object({
    type: z.literal("exercise.name"),
    name: z.string().max(EXERCISE_NAME_MAX),
  }),
  /** Keep the exercise on the board, its start and finish (staff). */
  z.object({ type: z.literal("exercise.save") }),
  /** Put a saved exercise on the board: its words, start and finish. */
  z.object({ type: z.literal("exercise.load"), id: z.string().max(64) }),
  z.object({ type: z.literal("exercise.remove"), id: z.string().max(64) }),
  z.object({
    type: z.literal("pose"),
    epoch: z.number().int(),
    pose: z.object({ x: z.number(), z: z.number(), heading: z.number() }),
    /**
     * Pieces the car has shoved, where they are now: the driver's screen
     * runs the physics, and a shoved car or cone stays where it ended up.
     */
    pushed: z.array(PushedSchema).max(MAX_PUSHED).optional(),
  }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
