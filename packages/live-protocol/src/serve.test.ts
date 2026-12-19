import { describe, expect, it } from "vitest";

import { emptyBoard, type Op } from "./board";
import { reduce } from "./reduce";
import {
  ALL_PERMS,
  type ClassState,
  type ClientMessage,
  driveQueue,
  emptyClass,
  handsUp,
  NO_PERMS,
  type Person,
  type Role,
} from "./room";
import {
  join,
  MAX_OPEN_MICS,
  type Outgoing,
  serve,
  type ServeContext,
  type ServerEvent,
  turnUp,
} from "./serve";

const person = (id: string, role: Role = "learner"): Person => ({
  id,
  name: id,
  role,
  perms: role === "learner" ? NO_PERMS : ALL_PERMS,
  hand: null,
  asked: null,
  mic: false,
  camera: false,
  connected: true,
  joinedAt: 0,
});

/** A class with a host and two learners, and each screen's own copy. */
function room() {
  let n = 0;
  const ctx: ServeContext = {
    now: 1_000,
    nextId: () => `i${(n += 1)}`,
    answers: new Map(),
    lastChat: new Map(),
  };
  let state: ClassState = emptyClass();
  const screens: Record<string, ClassState> = {};
  const deliver = (out: Outgoing[]) => {
    for (const { to, event } of out) {
      for (const [id, view] of Object.entries(screens)) {
        const role = state.people[id]?.role;
        const goes =
          to === "all" ||
          (to === "staff" && role !== "learner") ||
          (to === "learners" && role === "learner") ||
          (typeof to === "object" && to.id === id);
        if (goes) screens[id] = reduce(view, event);
      }
    }
  };
  const add = (p: Person) => {
    screens[p.id] = emptyClass();
    const done = join(state, p);
    state = done.state;
    deliver(done.out);
  };
  add(person("host", "host"));
  add(person("amina"));
  add(person("otieno"));
  const send = (from: string, msg: ClientMessage) => {
    const done = serve(state, from, msg, ctx);
    state = done.state;
    deliver(done.out);
    return done.out.map((o) => o.event);
  };
  return {
    ctx,
    send,
    get state() {
      return state;
    },
    screen: (id: string) => screens[id]!,
    tick: (ms: number) => {
      ctx.now += ms;
      const done = turnUp(state, ctx);
      state = done.state;
      deliver(done.out);
    },
  };
}

const refusedOf = (events: ServerEvent[]) =>
  events.find((e) => e.type === "refused");

const op = (o: Op): ClientMessage => ({ type: "op", clientOpId: "c1", op: o });
const CAR: Op = {
  type: "piece.add",
  kind: "car",
  colour: "blue",
  pose: { x: 0, z: 20, heading: 0 },
};

describe("the board", () => {
  it("the host places a piece and every screen has it, with the same id", () => {
    const r = room();
    r.send("host", op(CAR));
    expect(r.state.board.pieces).toHaveLength(1);
    expect(r.screen("amina").board).toEqual(r.state.board);
    expect(r.screen("host").seq).toBe(1);
  });

  it("a learner may not, until given the board", () => {
    const r = room();
    expect(refusedOf(r.send("amina", op(CAR)))).toMatchObject({
      reason: "not_allowed",
    });
    r.send("host", { type: "permit", userId: "amina", board: true });
    r.send("amina", op(CAR));
    expect(r.screen("otieno").board.pieces).toHaveLength(1);
  });

  it("refuses a piece off the board and a locked piece's move", () => {
    const r = room();
    expect(
      refusedOf(
        r.send("host", op({ ...CAR, pose: { x: 999, z: 0, heading: 0 } })),
      ),
    ).toMatchObject({ reason: "off_the_board" });
    r.send("host", op(CAR));
    const id = r.state.board.pieces[0]!.id;
    r.send("host", op({ type: "piece.lock", id, locked: true }));
    r.send("host", { type: "permit", userId: "amina", board: true });
    expect(
      refusedOf(
        r.send(
          "amina",
          op({ type: "piece.move", id, pose: { x: 1, z: 1, heading: 0 } }),
        ),
      ),
    ).toMatchObject({ reason: "locked" });
  });

  it("only staff reset the board or set the world", () => {
    const r = room();
    r.send("host", { type: "permit", userId: "amina", board: true });
    expect(
      refusedOf(r.send("amina", op({ type: "board.reset" }))),
    ).toBeTruthy();
    r.send("host", op({ type: "world.set", world: { paused: true } }));
    expect(r.screen("amina").board.world.paused).toBe(true);
    r.send("host", op({ type: "board.reset" }));
    expect(r.screen("otieno").board).toMatchObject({
      pieces: emptyBoard().pieces,
    });
  });

  it("ink: a learner with draw removes only their own strokes", () => {
    const r = room();
    r.send("host", {
      type: "op",
      clientOpId: "x",
      op: {
        type: "ink.add",
        stroke: {
          colour: "rush",
          width: 2,
          points: [0, 0, 5, 5],
          arrow: false,
        },
      },
    });
    const hostStroke = r.state.board.ink[0]!.id;
    r.send("host", { type: "permit", userId: "amina", draw: true });
    expect(
      refusedOf(r.send("amina", op({ type: "ink.remove", id: hostStroke }))),
    ).toBeTruthy();
  });
});

describe("the room", () => {
  it("hands go up in order and staff lower them all", () => {
    const r = room();
    r.send("otieno", { type: "hand.raise" });
    r.ctx.now += 5;
    r.send("amina", { type: "hand.raise" });
    expect(handsUp(r.screen("host").people).map((p) => p.id)).toEqual([
      "otieno",
      "amina",
    ]);
    r.send("host", { type: "hands.lower" });
    expect(handsUp(r.screen("amina").people)).toHaveLength(0);
  });

  it("asking to drive, getting the wheel with the mic, and the brake", () => {
    const r = room();
    r.send("amina", { type: "control.ask" });
    expect(driveQueue(r.screen("host").people)).toHaveLength(1);
    r.send("host", { type: "control.give", userId: "amina", minutes: 2 });
    const c = r.screen("otieno").control;
    expect(c.holder).toBe("amina");
    expect(r.state.people.amina!.perms.speak).toBe(true);
    expect(driveQueue(r.state.people)).toHaveLength(0);
    // Only the driver's poses of this epoch count.
    r.send("otieno", {
      type: "pose",
      epoch: c.epoch,
      pose: { x: 1, z: 1, heading: 0 },
    });
    expect(r.state.car).toBeNull();
    r.send("amina", {
      type: "pose",
      epoch: c.epoch,
      pose: { x: 2, z: 3, heading: 0 },
    });
    expect(r.screen("host").car).toEqual({ x: 2, z: 3, heading: 0 });
    r.send("host", { type: "control.take" });
    expect(r.screen("amina").control.holder).toBeNull();
    expect(r.state.people.amina!.perms.speak).toBe(false);
  });

  it("a turn runs out", () => {
    const r = room();
    r.send("host", { type: "control.give", userId: "amina", minutes: 1 });
    r.tick(30_000);
    expect(r.state.control.holder).toBe("amina");
    r.tick(31_000);
    expect(r.screen("otieno").control.holder).toBeNull();
  });

  it("chat: modes, slow mode, staff delete", () => {
    const r = room();
    r.send("amina", { type: "chat.send", text: "  Hello   there " });
    expect(r.screen("otieno").chat.at(-1)?.text).toBe("Hello there");
    r.send("host", { type: "chat.mode", mode: "slow" });
    r.send("otieno", { type: "chat.send", text: "one" });
    expect(
      refusedOf(r.send("otieno", { type: "chat.send", text: "two" })),
    ).toMatchObject({ reason: "slow_mode" });
    r.send("host", { type: "chat.mode", mode: "off" });
    expect(
      refusedOf(r.send("amina", { type: "chat.send", text: "hi" })),
    ).toMatchObject({ reason: "chat_off" });
    const id = r.state.chat[0]!.id;
    r.send("host", { type: "chat.delete", id });
    expect(r.screen("amina").chat.some((m) => m.id === id)).toBe(false);
  });

  it("polls: learners see the counts only at the reveal", () => {
    const r = room();
    r.send("host", {
      type: "poll.start",
      kind: "choice",
      question: "Who goes first?",
      options: ["Red car", "Blue car"],
      correct: 1,
    });
    r.send("amina", {
      type: "poll.answer",
      pollId: r.state.poll!.id,
      answer: 1,
    });
    r.send("otieno", {
      type: "poll.answer",
      pollId: r.state.poll!.id,
      answer: 0,
    });
    r.send("otieno", {
      type: "poll.answer",
      pollId: r.state.poll!.id,
      answer: 1,
    });
    expect(r.screen("host").poll?.counts).toEqual([0, 2]);
    expect(r.screen("amina").poll?.counts).toEqual([0, 0]);
    expect(r.screen("amina").poll?.correct).toBeNull();
    r.send("host", { type: "poll.reveal", pollId: r.state.poll!.id });
    expect(r.screen("amina").poll).toMatchObject({
      counts: [0, 2],
      correct: 1,
    });
  });

  it("at most six microphones, and taking speak closes one", () => {
    const r = room();
    expect(refusedOf(r.send("amina", { type: "mic", on: true }))).toBeTruthy();
    r.send("host", { type: "permit", userId: "amina", speak: true });
    r.send("amina", { type: "mic", on: true });
    expect(r.screen("host").people.amina!.mic).toBe(true);
    r.send("host", { type: "permit", userId: "amina", speak: false });
    expect(r.screen("host").people.amina!.mic).toBe(false);
    expect(MAX_OPEN_MICS).toBe(6);
  });

  it("the rules switch reaches every board; only the host ends the class", () => {
    const r = room();
    r.send("host", { type: "rules.set", rules: { kerbs: false } });
    expect(r.screen("amina").rules.kerbs).toBe(false);
    expect(refusedOf(r.send("amina", { type: "class.end" }))).toBeTruthy();
    r.send("host", { type: "class.start" });
    expect(r.screen("otieno").status).toBe("live");
  });

  it("a removed learner leaves, and their turn ends", () => {
    const r = room();
    r.send("host", { type: "control.give", userId: "otieno", minutes: 3 });
    r.send("host", { type: "remove", userId: "otieno", ban: false });
    expect(r.screen("amina").people.otieno!.connected).toBe(false);
    expect(r.state.control.holder).toBeNull();
  });
});
