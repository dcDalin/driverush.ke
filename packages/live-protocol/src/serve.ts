/**
 * The class's referee of messages: what the Durable Object does with each
 * message a screen sends, as one pure function (docs/live/classroom.md,
 * Roles and permissions; realtime-protocol.md). It checks who may, changes
 * the `ClassState` and says which events go to whom. The live app's mock
 * class runs it in the browser today; the Worker's Durable Object will run
 * the same function, so the rules are written once.
 */
import { rulesFrom } from "@workspace/board-core/rules";

import {
  applyOp,
  type BoardState,
  DRAW_OPS,
  HOST_OPS,
  LEARNER_MAX,
  onBoard,
  type Op,
  type OpRefusal,
  OpSchema,
  type Pose2,
} from "./board";
import { atFinish, opInTheWay, opPlaceFault } from "./footprint";
import {
  CHAT_KEEP,
  type ChatMessage,
  chatText,
  type ClassState,
  type ClientMessage,
  type Control,
  type Cursor,
  CURSOR_SAY_MAX,
  type Exercise,
  EXERCISE_NAME_MAX,
  type ExerciseNow,
  EXERCISES_KEPT,
  type Fault,
  isStaffRole,
  type Person,
  type Ping,
  PING_LABEL_MAX,
  PINGS_KEPT,
  type Poll,
  type Pushed,
  type Reaction,
  type SavedView,
  SLOW_MODE_MS,
  type Topic,
  TOPIC_MAX,
  VIEW_NAME_MAX,
  VIEWS_KEPT,
} from "./room";

export type Refusal =
  | OpRefusal
  | "not_live"
  | "chat_off"
  | "slow_mode"
  | "empty"
  | "too_many_mics"
  | "no_poll"
  | "too_fast"
  /** An exercise is saved with its start: there is none on the board. */
  | "no_start";

/** What one screen is told. */
export type ServerEvent =
  | { type: "welcome"; me: string; state: ClassState }
  | { type: "op"; seq: number; op: Op; by: string; id: string | null }
  | { type: "refused"; clientOpId: string | null; reason: Refusal }
  | { type: "people"; people: Person[] }
  | { type: "left"; id: string; banned: boolean }
  | { type: "control"; control: Control }
  | { type: "chat"; message: ChatMessage }
  | { type: "chat.removed"; id: string }
  | { type: "chat.mode"; mode: ClassState["chatMode"] }
  | { type: "poll"; poll: Poll | null }
  | { type: "poll.mine"; pollId: string; answer: number }
  | { type: "react"; id: string; by: string; emoji: Reaction }
  | { type: "fault"; fault: Fault }
  | { type: "finished"; by: string; at: number }
  | { type: "status"; status: ClassState["status"]; startedAt: number | null }
  | { type: "rules"; rules: ClassState["rules"] }
  | { type: "turn.minutes"; minutes: number }
  | { type: "recording"; on: boolean }
  | { type: "cursor"; id: string; cursor: Cursor | null }
  | { type: "ping"; ping: Ping }
  | { type: "presenter"; id: string | null }
  | { type: "topic"; topic: Topic | null }
  | { type: "camera"; camera: NonNullable<ClassState["camera"]> }
  | { type: "views"; views: SavedView[] }
  | { type: "exercise"; exercise: ExerciseNow | null }
  | { type: "exercises"; exercises: Exercise[] }
  | { type: "pose"; epoch: number; pose: Pose2; pushed?: Pushed[] }
  | { type: "bye"; reason: "removed" | "banned" | "ended" };

export type To = "all" | "staff" | "learners" | { id: string };
export type Outgoing = { to: To; event: ServerEvent };

export type ServeContext = {
  now: number;
  nextId: () => string;
  /** The poll answers so far, by learner (kept beside the state). */
  answers: Map<string, number>;
  /** When each learner last chatted, for slow mode. */
  lastChat: Map<string, number>;
  /** A learner's recent board changes, to slow down one who floods it. */
  opTimes: Map<string, number[]>;
};

/** A learner may change the board this many times in `OPS_WINDOW` ms. */
export const OPS_PER_WINDOW = 12;
export const OPS_WINDOW = 3000;

export type Served = { state: ClassState; out: Outgoing[] };

/** At most this many microphones open at once (hosts included). */
export const MAX_OPEN_MICS = 6;

/** A poll as a learner sees it: the counts only after the reveal. */
export function pollForLearners(poll: Poll | null): Poll | null {
  if (!poll || poll.state === "revealed") return poll;
  return { ...poll, counts: poll.counts.map(() => 0), correct: null };
}

/** The state a newcomer is sent (learners get no counts before a reveal). */
export function stateFor(state: ClassState, who: Person): ClassState {
  if (isStaffRole(who.role)) return state;
  return { ...state, poll: pollForLearners(state.poll) };
}

function may(person: Person, op: Op): boolean {
  if (isStaffRole(person.role)) return true;
  // A learner may clear their own drawing.
  if (op.type === "clear") {
    return op.what === "ink" && op.by === person.id && person.perms.draw;
  }
  if (HOST_OPS.has(op.type)) return false;
  if (DRAW_OPS.has(op.type)) return person.perms.draw;
  return person.perms.board;
}

/** A line for the cursor or a ping: one line, trimmed, at most `max`. */
function shortLine(raw: string | null | undefined, max: number): string | null {
  if (!raw) return null;
  const text = raw.replace(/\s+/g, " ").trim().slice(0, max);
  return text.length > 0 ? text : null;
}

/** May point on the board: staff, or a learner allowed to draw. */
const mayPoint = (p: Person) => isStaffRole(p.role) || p.perms.draw;

/** Their cursor leaves the board (they left, or may no longer point). */
export function dropCursor(
  state: ClassState,
  id: string,
  out: Outgoing[],
): ClassState {
  if (!state.cursors[id]) return state;
  const { [id]: _gone, ...cursors } = state.cursors;
  out.push({ to: "all", event: { type: "cursor", id, cursor: null } });
  return { ...state, cursors };
}

const openMics = (state: ClassState) =>
  Object.values(state.people).filter((p) => p.connected && p.mic).length;

/**
 * One message from `from`. Unknown senders and messages they may not send
 * change nothing; a refusal goes back to the sender only.
 */
export function serve(
  state: ClassState,
  fromId: string,
  msg: ClientMessage,
  ctx: ServeContext,
): Served {
  const from = state.people[fromId];
  const out: Outgoing[] = [];
  const me = { id: fromId };
  if (!from || !from.connected) return { state, out };
  const staffer = isStaffRole(from.role);
  const refuse = (
    reason: Refusal,
    clientOpId: string | null = null,
  ): Served => ({
    state,
    out: [{ to: me, event: { type: "refused", clientOpId, reason } }],
  });
  const person = (
    id: string,
    change: Partial<Person>,
    s: ClassState = state,
  ): ClassState => {
    const p = s.people[id];
    if (!p) return s;
    const next = { ...p, ...change };
    out.push({ to: "all", event: { type: "people", people: [next] } });
    return { ...s, people: { ...s.people, [id]: next } };
  };
  const setControl = (control: Control, s: ClassState): ClassState => {
    out.push({ to: "all", event: { type: "control", control } });
    return { ...s, control };
  };

  switch (msg.type) {
    case "op": {
      const parsed = OpSchema.safeParse(msg.op);
      if (!parsed.success) return refuse("not_allowed", msg.clientOpId);
      const op = parsed.data;
      if (!may(from, op)) return refuse("not_allowed", msg.clientOpId);
      // Pieces go on the road only, vehicles keep the car park's rules,
      // and two things never stand in one place (`footprint.ts`).
      const fault = opPlaceFault(state.board, op);
      if (fault) return refuse(fault, msg.clientOpId);
      if (opInTheWay(state.board, op, state.car)) {
        return refuse("in_the_way", msg.clientOpId);
      }
      if (!staffer) {
        const why = learnerLimit(state, fromId, op, ctx);
        if (why) return refuse(why, msg.clientOpId);
      }
      let made: string | null = null;
      const applied = applyOp(
        state.board,
        op,
        fromId,
        () => (made = ctx.nextId()),
        ctx.now,
        staffer,
      );
      if (!applied.ok) return refuse(applied.reason, msg.clientOpId);
      const seq = state.seq + 1;
      out.push({
        to: "all",
        event: { type: "op", seq, op, by: fromId, id: made },
      });
      return {
        state: afterOp({ ...state, board: applied.board, seq }, op),
        out,
      };
    }

    case "chat.send": {
      const text = chatText(msg.text);
      if (!text) return refuse("empty");
      if (!staffer) {
        if (state.chatMode === "off" || state.chatMode === "hosts") {
          return refuse("chat_off");
        }
        const last = ctx.lastChat.get(fromId) ?? 0;
        if (state.chatMode === "slow" && ctx.now - last < SLOW_MODE_MS) {
          return refuse("slow_mode");
        }
      }
      ctx.lastChat.set(fromId, ctx.now);
      const message: ChatMessage = {
        id: ctx.nextId(),
        by: fromId,
        name: from.name,
        text,
        at: ctx.now,
        staff: staffer,
      };
      out.push({ to: "all", event: { type: "chat", message } });
      return {
        state: { ...state, chat: [...state.chat, message].slice(-CHAT_KEEP) },
        out,
      };
    }
    case "chat.delete":
      if (!staffer) return refuse("not_allowed");
      out.push({ to: "all", event: { type: "chat.removed", id: msg.id } });
      return {
        state: { ...state, chat: state.chat.filter((m) => m.id !== msg.id) },
        out,
      };
    case "chat.mode":
      if (!staffer) return refuse("not_allowed");
      out.push({ to: "all", event: { type: "chat.mode", mode: msg.mode } });
      return { state: { ...state, chatMode: msg.mode }, out };

    case "hand.raise":
      if (staffer || from.hand !== null) return { state, out };
      return { state: person(fromId, { hand: ctx.now }), out };
    case "hand.lower": {
      const id = msg.userId ?? fromId;
      if (id !== fromId && !staffer) return refuse("not_allowed");
      return { state: person(id, { hand: null }), out };
    }
    case "hands.lower": {
      if (!staffer) return refuse("not_allowed");
      let s = state;
      for (const p of Object.values(state.people)) {
        if (p.hand !== null) s = person(p.id, { hand: null }, s);
      }
      return { state: s, out };
    }

    case "react":
      out.push({
        to: "all",
        event: {
          type: "react",
          id: ctx.nextId(),
          by: fromId,
          emoji: msg.emoji,
        },
      });
      return { state, out };

    case "control.ask":
      if (staffer || from.asked !== null) return { state, out };
      if (state.control.holder === fromId) return { state, out };
      return { state: person(fromId, { asked: ctx.now }), out };
    case "control.cancel":
      return { state: person(fromId, { asked: null }), out };
    case "control.give": {
      if (!staffer) return refuse("not_allowed");
      const to = state.people[msg.userId];
      if (!to || !to.connected) return refuse("no_such_thing");
      if (state.control.holder === msg.userId) return { state, out };
      // Someone else has it: their turn ends first (and its microphone).
      let s = handBack(state, ctx, out);
      s = person(msg.userId, { asked: null }, s);
      // The wheel comes with the microphone for the turn.
      if (!to.perms.speak) {
        s = person(msg.userId, { perms: { ...to.perms, speak: true } }, s);
      }
      s = setControl(
        {
          holder: msg.userId,
          epoch: s.control.epoch + 1,
          endsAt: ctx.now + msg.minutes * 60_000,
          // Every turn begins at the exercise's start, not where the
          // last driver stopped (docs/live/exercises.md).
          from: state.board.start ?? state.car,
        },
        s,
      );
      return { state: s, out };
    }
    case "control.extend": {
      if (!staffer) return refuse("not_allowed");
      const { holder, endsAt } = state.control;
      if (!holder || endsAt === null) return { state, out };
      // Never more than ten minutes ahead.
      const next = Math.min(
        Math.max(endsAt, ctx.now) + msg.minutes * 60_000,
        ctx.now + 10 * 60_000,
      );
      return {
        state: setControl({ ...state.control, endsAt: next }, state),
        out,
      };
    }
    case "control.take":
    case "control.release": {
      if (msg.type === "control.take" && !staffer) return refuse("not_allowed");
      if (msg.type === "control.release" && state.control.holder !== fromId) {
        return { state, out };
      }
      return { state: handBack(state, ctx, out), out };
    }

    case "permit": {
      if (!staffer) return refuse("not_allowed");
      if (msg.userId === "all") {
        let s = state;
        for (const p of Object.values(state.people)) {
          if (!p.connected || isStaffRole(p.role)) continue;
          // The driver keeps the turn's microphone.
          const driving = p.id === state.control.holder;
          const perms = {
            speak: driving ? p.perms.speak : (msg.speak ?? p.perms.speak),
            draw: msg.draw ?? p.perms.draw,
            board: msg.board ?? p.perms.board,
          };
          const same =
            perms.speak === p.perms.speak &&
            perms.draw === p.perms.draw &&
            perms.board === p.perms.board;
          if (!same) {
            s = person(p.id, { perms, mic: perms.speak ? p.mic : false }, s);
            if (!perms.draw) s = dropCursor(s, p.id, out);
          }
        }
        return { state: s, out };
      }
      const p = state.people[msg.userId];
      if (!p || isStaffRole(p.role)) return refuse("no_such_thing");
      const perms = {
        speak: msg.speak ?? p.perms.speak,
        draw: msg.draw ?? p.perms.draw,
        board: msg.board ?? p.perms.board,
      };
      const s = person(msg.userId, {
        perms,
        // Taking speak away closes their mic too.
        mic: perms.speak ? p.mic : false,
      });
      return {
        state: perms.draw ? s : dropCursor(s, msg.userId, out),
        out,
      };
    }
    case "mute": {
      if (!staffer) return refuse("not_allowed");
      if (msg.userId === "all") {
        let s = state;
        for (const p of Object.values(state.people)) {
          // Everyone but staff: co-hosts talk on.
          if (p.mic && !isStaffRole(p.role)) {
            s = person(p.id, { mic: false }, s);
          }
        }
        return { state: s, out };
      }
      return { state: person(msg.userId, { mic: false }), out };
    }
    case "mic": {
      if (msg.on) {
        if (!staffer && !from.perms.speak) return refuse("not_allowed");
        if (!from.mic && openMics(state) >= MAX_OPEN_MICS) {
          return refuse("too_many_mics");
        }
      }
      return { state: person(fromId, { mic: msg.on }), out };
    }
    case "remove": {
      if (!staffer) return refuse("not_allowed");
      const p = state.people[msg.userId];
      if (!p || p.role === "host") return refuse("not_allowed");
      out.push({
        to: { id: msg.userId },
        event: { type: "bye", reason: msg.ban ? "banned" : "removed" },
      });
      const gone = leave(state, msg.userId, ctx, msg.ban);
      out.push(...gone.out);
      return { state: gone.state, out };
    }

    case "poll.start": {
      if (!staffer) return refuse("not_allowed");
      ctx.answers.clear();
      const options =
        msg.kind === "yes-no" ? ["Yes", "No"] : msg.options.slice(0, 4);
      const poll: Poll = {
        id: ctx.nextId(),
        kind: msg.kind,
        question: msg.question.trim(),
        options,
        correct:
          msg.correct !== null && msg.correct < options.length
            ? msg.correct
            : null,
        state: "open",
        counts: options.map(() => 0),
        answered: 0,
        of: Object.values(state.people).filter(
          (p) => p.connected && p.role === "learner",
        ).length,
      };
      return { state: sendPoll({ ...state, poll }, out), out };
    }
    case "poll.answer": {
      const poll = state.poll;
      if (staffer || !poll || poll.id !== msg.pollId || poll.state !== "open") {
        return refuse("no_poll");
      }
      if (msg.answer >= poll.options.length) return refuse("no_poll");
      const before = ctx.answers.get(fromId);
      ctx.answers.set(fromId, msg.answer);
      const counts = poll.counts.slice();
      if (before !== undefined) counts[before] = (counts[before] ?? 1) - 1;
      counts[msg.answer] = (counts[msg.answer] ?? 0) + 1;
      const next = {
        ...poll,
        counts,
        answered: ctx.answers.size,
      };
      out.push({
        to: me,
        event: { type: "poll.mine", pollId: poll.id, answer: msg.answer },
      });
      // Learners are not told every answer; staff are.
      out.push({ to: "staff", event: { type: "poll", poll: next } });
      return { state: { ...state, poll: next }, out };
    }
    case "poll.close":
    case "poll.reveal": {
      if (!staffer) return refuse("not_allowed");
      if (!state.poll || state.poll.id !== msg.pollId) return refuse("no_poll");
      const poll: Poll = {
        ...state.poll,
        state: msg.type === "poll.close" ? "closed" : "revealed",
      };
      return { state: sendPoll({ ...state, poll }, out), out };
    }
    case "poll.clear":
      if (!staffer) return refuse("not_allowed");
      ctx.answers.clear();
      return { state: sendPoll({ ...state, poll: null }, out), out };

    case "fault": {
      // The referee runs on the driver's phone; only the driver calls faults.
      if (
        state.control.holder !== fromId &&
        !(staffer && !state.control.holder)
      ) {
        return refuse("not_allowed");
      }
      const fault: Fault = {
        id: ctx.nextId(),
        by: fromId,
        kind: msg.kind,
        serious: msg.serious,
        x: msg.x,
        z: msg.z,
        at: ctx.now,
      };
      out.push({ to: "all", event: { type: "fault", fault } });
      return {
        state: { ...state, faults: [...state.faults, fault].slice(-50) },
        out,
      };
    }

    case "finish.reached": {
      // Only the driver, and only with the car at the finish.
      if (
        state.control.holder !== fromId &&
        !(staffer && !state.control.holder)
      ) {
        return refuse("not_allowed");
      }
      const { finish } = state.board;
      if (!finish || !state.car || !atFinish(state.car, finish)) {
        return { state, out };
      }
      out.push({
        to: "all",
        event: { type: "finished", by: fromId, at: ctx.now },
      });
      return { state, out };
    }

    case "class.start": {
      if (!staffer) return refuse("not_allowed");
      if (state.status !== "waiting") return { state, out };
      out.push({
        to: "all",
        event: { type: "status", status: "live", startedAt: ctx.now },
      });
      return { state: { ...state, status: "live", startedAt: ctx.now }, out };
    }
    case "class.end": {
      if (from.role !== "host") return refuse("not_allowed");
      out.push({
        to: "all",
        event: { type: "status", status: "ended", startedAt: state.startedAt },
      });
      out.push({ to: "all", event: { type: "bye", reason: "ended" } });
      return { state: { ...state, status: "ended" }, out };
    }
    case "recording":
      if (!staffer) return refuse("not_allowed");
      out.push({ to: "all", event: { type: "recording", on: msg.on } });
      return { state: { ...state, recording: msg.on }, out };

    case "rules.set": {
      if (!staffer) return refuse("not_allowed");
      const rules = rulesFrom(msg.rules);
      out.push({ to: "all", event: { type: "rules", rules } });
      return { state: { ...state, rules }, out };
    }
    case "turn.minutes":
      if (!staffer) return refuse("not_allowed");
      out.push({
        to: "staff",
        event: { type: "turn.minutes", minutes: msg.minutes },
      });
      return { state: { ...state, turnMinutes: msg.minutes }, out };

    case "cursor": {
      // A learner whose pointing was just taken away: dropped, not refused.
      if (!mayPoint(from)) return { state, out };
      if (!msg.at || !onBoard(msg.at.x, msg.at.z, 4)) {
        return { state: dropCursor(state, fromId, out), out };
      }
      const cursor: Cursor = {
        x: msg.at.x,
        z: msg.at.z,
        laser: msg.laser ?? false,
        say: staffer ? shortLine(msg.say, CURSOR_SAY_MAX) : null,
        picked: staffer ? (msg.picked ?? null) : null,
        at: ctx.now,
      };
      out.push({ to: "all", event: { type: "cursor", id: fromId, cursor } });
      return {
        state: { ...state, cursors: { ...state.cursors, [fromId]: cursor } },
        out,
      };
    }
    case "ping": {
      if (!mayPoint(from)) return refuse("not_allowed");
      if (!onBoard(msg.x, msg.z)) return refuse("off_the_board");
      const ping: Ping = {
        id: ctx.nextId(),
        by: fromId,
        x: msg.x,
        z: msg.z,
        label: shortLine(msg.label, PING_LABEL_MAX),
        at: ctx.now,
      };
      out.push({ to: "all", event: { type: "ping", ping } });
      return {
        state: { ...state, pings: [...state.pings, ping].slice(-PINGS_KEPT) },
        out,
      };
    }
    case "present": {
      if (!staffer) return refuse("not_allowed");
      const presenter = msg.on ? fromId : null;
      if (presenter === state.presenter) return { state, out };
      out.push({ to: "all", event: { type: "presenter", id: presenter } });
      return { state: { ...state, presenter }, out };
    }
    case "topic": {
      if (!staffer) return refuse("not_allowed");
      const title = shortLine(msg.title, TOPIC_MAX);
      const of = title ? (msg.of ?? null) : null;
      const step =
        title && msg.step && (!of || msg.step <= of) ? msg.step : null;
      const topic: Topic | null = title
        ? { title, step, of: step ? of : null, at: ctx.now }
        : null;
      out.push({ to: "all", event: { type: "topic", topic } });
      return { state: { ...state, topic }, out };
    }
    case "presence": {
      if ((from.away ?? false) === msg.away) return { state, out };
      const next = { ...from, away: msg.away };
      // Only the people teaching need to know who is away.
      out.push({ to: "staff", event: { type: "people", people: [next] } });
      return {
        state: { ...state, people: { ...state.people, [fromId]: next } },
        out,
      };
    }
    case "camera":
      if (!staffer) return refuse("not_allowed");
      // While someone presents, the class follows their camera only.
      if (state.presenter && state.presenter !== fromId) return { state, out };
      out.push({
        to: "learners",
        event: { type: "camera", camera: msg.camera },
      });
      return { state: { ...state, camera: msg.camera }, out };
    case "view.save": {
      if (!staffer) return refuse("not_allowed");
      const name = shortLine(msg.name, VIEW_NAME_MAX);
      if (!name) return refuse("empty");
      // A name used again moves that view; a tenth drops the oldest.
      const kept = state.views.filter((v) => v.name !== name);
      const views = [
        ...kept,
        { id: ctx.nextId(), name, camera: msg.camera },
      ].slice(-VIEWS_KEPT);
      out.push({ to: "all", event: { type: "views", views } });
      return { state: { ...state, views }, out };
    }
    case "view.remove": {
      if (!staffer) return refuse("not_allowed");
      const views = state.views.filter((v) => v.id !== msg.id);
      if (views.length === state.views.length) return { state, out };
      out.push({ to: "all", event: { type: "views", views } });
      return { state: { ...state, views }, out };
    }
    case "exercise.name": {
      if (!staffer) return refuse("not_allowed");
      const name = shortLine(msg.name, EXERCISE_NAME_MAX);
      const exercise = name ? { name, id: state.exercise?.id ?? null } : null;
      if (
        exercise?.name === state.exercise?.name &&
        exercise?.id === state.exercise?.id
      ) {
        return { state, out };
      }
      out.push({ to: "all", event: { type: "exercise", exercise } });
      return { state: { ...state, exercise }, out };
    }
    case "exercise.save": {
      if (!staffer) return refuse("not_allowed");
      const now = state.exercise;
      if (!now) return refuse("empty");
      const { start, finish } = state.board;
      if (!start) return refuse("no_start");
      // The saved one it came from, else one of the same name, is
      // replaced where it stands; a new one goes last, a tenth drops the
      // oldest.
      const at = state.exercises.findIndex((e) =>
        now.id ? e.id === now.id : e.name === now.name,
      );
      const same =
        at >= 0 ? at : state.exercises.findIndex((e) => e.name === now.name);
      const id = same >= 0 ? state.exercises[same]!.id : ctx.nextId();
      const saved: Exercise = { id, name: now.name, start, finish };
      const exercises =
        same >= 0
          ? state.exercises.map((e, i) => (i === same ? saved : e))
          : [...state.exercises, saved].slice(-EXERCISES_KEPT);
      const exercise = { name: now.name, id };
      out.push({ to: "all", event: { type: "exercises", exercises } });
      out.push({ to: "all", event: { type: "exercise", exercise } });
      return { state: { ...state, exercises, exercise }, out };
    }
    case "exercise.load": {
      if (!staffer) return refuse("not_allowed");
      const saved = state.exercises.find((e) => e.id === msg.id);
      if (!saved) return refuse("no_such_thing");
      // The start and the finish go down as the instructor's own ops, so
      // every screen's board stays in step.
      let s = state;
      const ops: Op[] = [
        { type: "start.set", pose: saved.start },
        { type: "finish.set", point: saved.finish },
      ];
      for (const op of ops) {
        const fault = opPlaceFault(s.board, op);
        if (fault) return refuse(fault);
        if (opInTheWay(s.board, op, s.car)) return refuse("in_the_way");
        const applied = applyOp(s.board, op, fromId, ctx.nextId, ctx.now, true);
        if (!applied.ok) return refuse(applied.reason);
        const seq = s.seq + 1;
        out.push({
          to: "all",
          event: { type: "op", seq, op, by: fromId, id: null },
        });
        s = afterOp({ ...s, board: applied.board, seq }, op);
      }
      const exercise = { name: saved.name, id: saved.id };
      out.push({ to: "all", event: { type: "exercise", exercise } });
      return { state: { ...s, exercise }, out };
    }
    case "exercise.remove": {
      if (!staffer) return refuse("not_allowed");
      const exercises = state.exercises.filter((e) => e.id !== msg.id);
      if (exercises.length === state.exercises.length) return { state, out };
      out.push({ to: "all", event: { type: "exercises", exercises } });
      let s: ClassState = { ...state, exercises };
      if (state.exercise?.id === msg.id) {
        const exercise = { ...state.exercise, id: null };
        out.push({ to: "all", event: { type: "exercise", exercise } });
        s = { ...s, exercise };
      }
      return { state: s, out };
    }
    case "pose": {
      const driving =
        state.control.holder === fromId ||
        (staffer && state.control.holder === null);
      if (!driving || msg.epoch !== state.control.epoch) return { state, out };
      const pushed = shoved(state.board, msg.pushed);
      out.push({
        to: "all",
        event: {
          type: "pose",
          epoch: msg.epoch,
          pose: msg.pose,
          ...(pushed.length ? { pushed } : {}),
        },
      });
      return {
        state: {
          ...state,
          car: msg.pose,
          board: pushed.length ? pushPieces(state.board, pushed) : state.board,
        },
        out,
      };
    }
  }
}

/**
 * What a learner may not do even with the permission: flood the board, or
 * fill it alone (`LEARNER_MAX`). Null when the op may go ahead.
 */
function learnerLimit(
  state: ClassState,
  id: string,
  op: Op,
  ctx: ServeContext,
): Refusal | null {
  const recent = (ctx.opTimes.get(id) ?? []).filter(
    (t) => ctx.now - t < OPS_WINDOW,
  );
  if (recent.length >= OPS_PER_WINDOW) return "too_fast";
  recent.push(ctx.now);
  ctx.opTimes.set(id, recent);
  const mine = <T extends { by: string }>(list: T[]) =>
    list.filter((t) => t.by === id).length;
  const board = state.board;
  if (op.type === "piece.add" && mine(board.pieces) >= LEARNER_MAX.pieces) {
    return "too_many";
  }
  if (op.type === "label.add" && mine(board.labels) >= LEARNER_MAX.labels) {
    return "too_many";
  }
  if (op.type === "ink.add" && mine(board.ink) >= LEARNER_MAX.strokes) {
    return "too_many";
  }
  // A learner's rubber takes off only their own ink.
  if (
    op.type === "ink.remove" &&
    board.ink.find((s) => s.id === op.id)?.by !== id
  ) {
    return "not_allowed";
  }
  return null;
}

/**
 * Someone's connection closed (or they were removed): their hand comes
 * down, they leave the line, their mic closes, and a turn on the wheel
 * ends. They may come back (`join`) as they were otherwise.
 */
export function leave(
  state: ClassState,
  id: string,
  ctx: ServeContext,
  banned = false,
): Served {
  const out: Outgoing[] = [];
  const p = state.people[id];
  if (!p || !p.connected) return { state, out };
  out.push({ to: "all", event: { type: "left", id, banned } });
  let s: ClassState = {
    ...state,
    people: {
      ...state.people,
      [id]: { ...p, connected: false, hand: null, asked: null, mic: false },
    },
  };
  if (s.control.holder === id) s = handBack(s, ctx, out);
  s = dropCursor(s, id, out);
  if (s.presenter === id) {
    out.push({ to: "all", event: { type: "presenter", id: null } });
    s = { ...s, presenter: null };
  }
  ctx.answers.delete(id);
  return { state: s, out };
}

/** The wheel goes back to the host; the turn's microphone goes with it. */
export function handBack(
  state: ClassState,
  ctx: ServeContext,
  out: Outgoing[],
): ClassState {
  const holder = state.control.holder;
  if (!holder) return state;
  const control: Control = {
    holder: null,
    epoch: state.control.epoch + 1,
    endsAt: null,
    from: state.car,
  };
  out.push({ to: "all", event: { type: "control", control } });
  let s: ClassState = { ...state, control };
  const p = s.people[holder];
  if (p && p.role === "learner") {
    const next = { ...p, perms: { ...p.perms, speak: false }, mic: false };
    out.push({ to: "all", event: { type: "people", people: [next] } });
    s = { ...s, people: { ...s.people, [holder]: next } };
  }
  void ctx;
  return s;
}

function sendPoll(state: ClassState, out: Outgoing[]): ClassState {
  out.push({ to: "staff", event: { type: "poll", poll: state.poll } });
  out.push({
    to: "learners",
    event: { type: "poll", poll: pollForLearners(state.poll) },
  });
  return state;
}

/** Someone joins (or comes back): everyone hears, they get the whole class. */
export function join(state: ClassState, person: Person): Served {
  const back = state.people[person.id];
  const next: Person = back
    ? { ...back, connected: true, away: false, name: person.name }
    : person;
  const s = { ...state, people: { ...state.people, [person.id]: next } };
  return {
    state: s,
    out: [
      { to: "all", event: { type: "people", people: [next] } },
      {
        to: { id: person.id },
        event: { type: "welcome", me: person.id, state: stateFor(s, next) },
      },
    ],
  };
}

/** A turn ran out (the Durable Object's alarm). */
export function turnUp(state: ClassState, ctx: ServeContext): Served {
  const out: Outgoing[] = [];
  if (!state.control.endsAt || state.control.endsAt > ctx.now) {
    return { state, out };
  }
  return { state: handBack(state, ctx, out), out };
}

/**
 * The shoves a driver's screen may make: pieces that are on the board, not
 * locked, and can be moved by a car (not a person, nor a car on its roof,
 * which stand fast), kept on the board.
 */
function shoved(
  board: BoardState,
  pushed: readonly Pushed[] | undefined,
): Pushed[] {
  if (!pushed?.length) return [];
  return pushed.filter((p) => {
    const piece = board.pieces.find((q) => q.id === p.id);
    return (
      piece !== undefined &&
      !piece.locked &&
      piece.kind !== "pedestrian" &&
      piece.kind !== "flipped-car" &&
      onBoard(p.pose.x, p.pose.z)
    );
  });
}

/** The board with shoved pieces where they are now (`reduce` does the same). */
export function pushPieces(
  board: BoardState,
  pushed: readonly Pushed[],
): BoardState {
  const at = new Map(pushed.map((p) => [p.id, p.pose]));
  return {
    ...board,
    pieces: board.pieces.map((piece) => {
      const pose = at.get(piece.id);
      return pose ? { ...piece, pose } : piece;
    }),
  };
}

/**
 * What an op does beyond the board: a new start with nobody else at the
 * wheel parks the school car on it (where the next drive begins), so the
 * instructor sets the start by placing the car. `reduce` does the same.
 */
export function afterOp(state: ClassState, op: Op): ClassState {
  if (op.type === "start.set" && op.pose && state.control.holder === null) {
    return { ...state, car: op.pose };
  }
  return state;
}
