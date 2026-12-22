import { parkingBays } from "@workspace/board-core/full-board";
import { describe, expect, it } from "vitest";

import { emptyBoard, type Op } from "./board";
import { reduce } from "./reduce";
import {
  ALL_PERMS,
  type ClassState,
  type ClientMessage,
  ClientMessageSchema,
  driveQueue,
  emptyClass,
  handsUp,
  NO_PERMS,
  type Person,
  type Role,
} from "./room";
import {
  join,
  leave,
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
    opTimes: new Map(),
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
    leave: (id: string) => {
      const done = leave(state, id, ctx);
      state = done.state;
      deliver(done.out);
    },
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
  pose: { x: 6, z: 20, heading: 0 },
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
          op({ type: "piece.move", id, pose: { x: 6, z: 30, heading: 0 } }),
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

describe("solid pieces", () => {
  it("nothing goes down on top of something else", () => {
    const r = room();
    r.send("host", op(CAR));
    // The same place, and half a car along: both refused.
    expect(refusedOf(r.send("host", op(CAR)))).toMatchObject({
      reason: "in_the_way",
    });
    expect(
      refusedOf(
        r.send("host", op({ ...CAR, pose: { x: 6, z: 22, heading: 0 } })),
      ),
    ).toMatchObject({ reason: "in_the_way" });
    // A car's length and a gap behind it: room.
    r.send("host", op({ ...CAR, pose: { x: 6, z: 25, heading: 0 } }));
    expect(r.screen("amina").board.pieces).toHaveLength(2);
  });

  it("pieces go on the road: not the grass, not the strip down the middle", () => {
    const r = room();
    for (const pose of [
      { x: 20, z: 40, heading: 0 },
      { x: 0, z: 40, heading: 0 },
    ]) {
      expect(refusedOf(r.send("host", op({ ...CAR, pose })))).toMatchObject({
        reason: "off_road",
      });
    }
    // Half on the kerb is off the road too; a person may wait on the verge.
    expect(
      refusedOf(
        r.send("host", op({ ...CAR, pose: { x: 3, z: 40, heading: 0 } })),
      ),
    ).toMatchObject({ reason: "off_road" });
    r.send(
      "host",
      op({ ...CAR, kind: "pedestrian", pose: { x: 0, z: 40, heading: 0 } }),
    );
    expect(r.state.board.pieces).toHaveLength(1);
    // The finish and the start too.
    expect(
      refusedOf(
        r.send("host", op({ type: "finish.set", point: { x: 20, z: 40 } })),
      ),
    ).toMatchObject({ reason: "off_road" });
    expect(
      refusedOf(
        r.send(
          "host",
          op({ type: "start.set", pose: { x: 20, z: 40, heading: 0 } }),
        ),
      ),
    ).toMatchObject({ reason: "off_road" });
  });

  it("vehicles keep the car park's rules", () => {
    const r = room();
    const left2 = parkingBays().find((b) => b.id === "left:2")!.pose;
    // A lorry in an angle bay, a car on the corner at the end of a row.
    expect(
      refusedOf(r.send("host", op({ ...CAR, model: "lorry", pose: left2 }))),
    ).toMatchObject({ reason: "too_big" });
    expect(
      refusedOf(
        r.send("host", op({ ...CAR, pose: { x: 31, z: -21, heading: 0 } })),
      ),
    ).toMatchObject({ reason: "not_a_bay" });
    // A car squarely in the bay goes in; made a lorry there, it is refused.
    r.send("host", op({ ...CAR, pose: left2 }));
    const parked = r.state.board.pieces[0]!;
    expect(parked.pose).toEqual(left2);
    expect(
      refusedOf(
        r.send(
          "host",
          op({ type: "piece.set", id: parked.id, model: "lorry" }),
        ),
      ),
    ).toMatchObject({ reason: "too_big" });
  });

  it("a vehicle takes up its own model's room: a lorry is longer", () => {
    const r = room();
    r.send("host", op(CAR));
    // Behind a saloon there is room for a saloon at 25, not for a lorry.
    expect(
      refusedOf(
        r.send(
          "host",
          op({ ...CAR, model: "lorry", pose: { x: 6, z: 25, heading: 0 } }),
        ),
      ),
    ).toMatchObject({ reason: "in_the_way" });
    r.send(
      "host",
      op({ ...CAR, model: "lorry", pose: { x: 6, z: 26, heading: 0 } }),
    );
    expect(r.state.board.pieces[1]).toMatchObject({ model: "lorry" });
    // A saloon made a lorry where a lorry does not fit: refused.
    r.send("host", op({ ...CAR, pose: { x: 6, z: 15.3, heading: 0 } }));
    const tight = r.state.board.pieces[2]!.id;
    expect(
      refusedOf(
        r.send("host", op({ type: "piece.set", id: tight, model: "lorry" })),
      ),
    ).toMatchObject({ reason: "in_the_way" });
    // Turned over, it is no bigger: allowed.
    r.send("host", op({ type: "piece.set", id: tight, kind: "flipped-car" }));
    expect(r.screen("otieno").board.pieces[2]!.kind).toBe("flipped-car");
  });

  it("a piece is not dragged onto another, nor onto the driven car", () => {
    const r = room();
    r.send("host", op(CAR));
    r.send(
      "host",
      op({ ...CAR, kind: "cone", pose: { x: 8, z: 20, heading: 0 } }),
    );
    const cone = r.state.board.pieces[1]!.id;
    expect(
      refusedOf(
        r.send(
          "host",
          op({
            type: "piece.move",
            id: cone,
            pose: { x: 6.5, z: 20, heading: 0 },
          }),
        ),
      ),
    ).toMatchObject({ reason: "in_the_way" });
    r.send("host", { type: "control.give", userId: "amina", minutes: 2 });
    r.send("amina", {
      type: "pose",
      epoch: r.state.control.epoch,
      pose: { x: 20, z: 0, heading: 0 },
    });
    expect(
      refusedOf(
        r.send("host", op({ ...CAR, pose: { x: 20, z: 1, heading: 0 } })),
      ),
    ).toMatchObject({ reason: "in_the_way" });
  });

  it("a new start parks the school car on it, unless a learner is driving", () => {
    const r = room();
    const start = { x: 6, z: 30, heading: 0 };
    r.send("host", op({ type: "start.set", pose: start }));
    expect(r.screen("amina").car).toEqual(start);
    // Not on a piece.
    r.send("host", op({ ...CAR, pose: { x: 20, z: 0, heading: 0 } }));
    expect(
      refusedOf(
        r.send(
          "host",
          op({ type: "start.set", pose: { x: 20, z: 1, heading: 0 } }),
        ),
      ),
    ).toMatchObject({ reason: "in_the_way" });
    // A learner at the wheel keeps the car where it is.
    r.send("host", { type: "control.give", userId: "amina", minutes: 2 });
    const driving = { x: 5, z: 5, heading: 1 };
    r.send("amina", {
      type: "pose",
      epoch: r.state.control.epoch,
      pose: driving,
    });
    r.send(
      "host",
      op({ type: "start.set", pose: { x: 6, z: 40, heading: 0 } }),
    );
    expect(r.screen("otieno").car).toEqual(driving);
    // Their turn over, the instructor puts it back on the start.
    r.send("host", { type: "control.take" });
    r.send(
      "host",
      op({ type: "start.set", pose: { x: 6, z: 40, heading: 0 } }),
    );
    expect(r.screen("otieno").car).toEqual({ x: 6, z: 40, heading: 0 });
    expect(r.screen("host")).toMatchObject({ car: r.state.car });
  });

  it("the driver at the finish is told to every screen, once there", () => {
    const r = room();
    r.send("host", op({ type: "finish.set", point: { x: 6, z: 40 } }));
    r.send("host", { type: "control.give", userId: "amina", minutes: 2 });
    const epoch = r.state.control.epoch;
    r.send("amina", { type: "pose", epoch, pose: { x: 6, z: 30, heading: 0 } });
    // Not there yet: nothing.
    expect(r.send("amina", { type: "finish.reached" })).toEqual([]);
    r.send("amina", {
      type: "pose",
      epoch,
      pose: { x: 6, z: 40.5, heading: 0 },
    });
    expect(r.send("amina", { type: "finish.reached" })).toEqual([
      { type: "finished", by: "amina", at: expect.any(Number) },
    ]);
    // Only the driver says so.
    expect(
      refusedOf(r.send("otieno", { type: "finish.reached" })),
    ).toMatchObject({
      reason: "not_allowed",
    });
  });

  it("the driver's shoves move pieces on every screen, never a locked one or a person", () => {
    const r = room();
    r.send("host", op(CAR));
    r.send("host", op({ ...CAR, pose: { x: 6, z: 30, heading: 0 } }));
    r.send(
      "host",
      op({ ...CAR, kind: "pedestrian", pose: { x: 10, z: 30, heading: 0 } }),
    );
    const [car, locked, person] = r.state.board.pieces.map((p) => p.id);
    r.send("host", op({ type: "piece.lock", id: locked!, locked: true }));
    r.send("host", { type: "control.give", userId: "amina", minutes: 2 });
    const epoch = r.state.control.epoch;
    const moved = { x: 1, z: 21, heading: 0.3 };
    r.send("amina", {
      type: "pose",
      epoch,
      pose: { x: 0, z: 15, heading: 0 },
      pushed: [
        { id: car!, pose: moved },
        { id: locked!, pose: { x: 3, z: 33, heading: 0 } },
        { id: person!, pose: { x: 12, z: 30, heading: 0 } },
      ],
    });
    const pieces = r.screen("otieno").board.pieces;
    expect(pieces[0]!.pose).toEqual(moved);
    expect(pieces[1]!.pose).toEqual({ x: 6, z: 30, heading: 0 });
    expect(pieces[2]!.pose).toEqual({ x: 10, z: 30, heading: 0 });
    expect(r.screen("host").board).toEqual(r.state.board);
    // Someone who is not driving shoves nothing.
    r.send("otieno", {
      type: "pose",
      epoch,
      pose: { x: 0, z: 15, heading: 0 },
      pushed: [{ id: car!, pose: { x: 9, z: 9, heading: 0 } }],
    });
    expect(r.state.board.pieces[0]!.pose).toEqual(moved);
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

describe("teaching tools", () => {
  it("a car is turned over, broken down and repainted on every screen", () => {
    const r = room();
    r.send("host", op(CAR));
    const id = r.state.board.pieces[0]!.id;
    r.send("host", op({ type: "piece.set", id, kind: "flipped-car" }));
    r.send("host", op({ type: "piece.set", id, colour: "amber" }));
    expect(r.screen("amina").board.pieces[0]).toMatchObject({
      kind: "flipped-car",
      colour: "amber",
    });
  });

  it("a locked piece stays put for learners: no move, change or removal", () => {
    const r = room();
    r.send("host", op(CAR));
    const id = r.state.board.pieces[0]!.id;
    r.send("host", op({ type: "piece.lock", id, locked: true }));
    r.send("host", { type: "permit", userId: "amina", board: true });
    for (const o of [
      { type: "piece.remove", id },
      { type: "piece.set", id, kind: "car" },
    ] as Op[]) {
      expect(refusedOf(r.send("amina", op(o)))).toMatchObject({
        reason: "locked",
      });
    }
    // A learner's "clear the pieces" is not theirs to send at all.
    expect(
      refusedOf(r.send("amina", op({ type: "clear", what: "pieces" }))),
    ).toMatchObject({ reason: "not_allowed" });
    // The host takes it off.
    r.send("host", op({ type: "piece.remove", id }));
    expect(r.screen("amina").board.pieces).toHaveLength(0);
  });

  it("clears: the learners' drawings, one person's, and a learner their own", () => {
    const r = room();
    const line = (from: string) =>
      r.send(
        from,
        op({
          type: "ink.add",
          stroke: {
            colour: "rush",
            width: 2,
            points: [0, 0, 5, 5],
            arrow: false,
          },
        }),
      );
    r.send("host", { type: "permit", userId: "all", draw: true });
    line("host");
    line("amina");
    line("otieno");
    r.send("amina", op({ type: "clear", what: "ink", by: "amina" }));
    expect(r.state.board.ink.map((s) => s.by)).toEqual(["host", "otieno"]);
    // A learner may not clear someone else's.
    expect(
      refusedOf(
        r.send("amina", op({ type: "clear", what: "ink", by: "otieno" })),
      ),
    ).toBeTruthy();
    r.send("host", op({ type: "clear", what: "ink", by: "others" }));
    expect(r.state.board.ink.map((s) => s.by)).toEqual(["host"]);
    expect(r.screen("otieno").board.ink).toEqual(r.state.board.ink);
  });

  it("labels move, and stay on the board", () => {
    const r = room();
    r.send("host", op({ type: "label.add", x: 0, z: 20, text: "Give way" }));
    const id = r.state.board.labels[0]!.id;
    r.send("host", op({ type: "label.move", id, x: 4, z: 22 }));
    expect(r.screen("amina").board.labels[0]).toMatchObject({ x: 4, z: 22 });
    expect(
      refusedOf(r.send("host", op({ type: "label.move", id, x: 9999, z: 0 }))),
    ).toMatchObject({ reason: "off_the_board" });
  });

  it("a learner can't flood the board or fill it alone", () => {
    const r = room();
    r.send("host", { type: "permit", userId: "amina", board: true });
    const results = Array.from({ length: 10 }, (_, i) =>
      refusedOf(
        r.send(
          "amina",
          op({
            ...CAR,
            pose: {
              x: i % 2 ? 8 : -8,
              z: 20 + Math.floor(i / 2) * 6,
              heading: 0,
            },
          } as Op),
        ),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(2);
    expect(results.at(-1)).toMatchObject({ reason: "too_many" });
    r.ctx.now += 5000;
    r.send("host", op({ type: "clear", what: "pieces", by: "amina" }));
    for (let i = 0; i < 12; i++) {
      r.send("amina", op({ type: "label.remove", id: "nothing" }));
    }
    expect(refusedOf(r.send("amina", op(CAR)))).toMatchObject({
      reason: "too_fast",
    });
  });

  it("mute everyone, and nobody but the driver may unmute", () => {
    const r = room();
    r.send("host", { type: "permit", userId: "all", speak: true });
    r.send("amina", { type: "mic", on: true });
    r.send("otieno", { type: "control.ask" });
    r.send("host", { type: "control.give", userId: "otieno", minutes: 3 });
    r.send("otieno", { type: "mic", on: true });
    r.send("host", { type: "mic", on: true });
    r.send("host", { type: "mute", userId: "all" });
    expect(r.state.people.amina!.mic).toBe(false);
    expect(r.state.people.host!.mic).toBe(true);
    r.send("host", { type: "permit", userId: "all", speak: false });
    expect(r.state.people.amina!.perms.speak).toBe(false);
    // The driver keeps the turn's microphone.
    expect(r.state.people.otieno!.perms.speak).toBe(true);
    expect(refusedOf(r.send("amina", { type: "mic", on: true }))).toBeTruthy();
    expect(r.send("otieno", { type: "mic", on: true })).not.toContainEqual(
      expect.objectContaining({ type: "refused" }),
    );
  });

  it("passing the wheel on ends the last turn, and its microphone", () => {
    const r = room();
    r.send("host", { type: "control.give", userId: "amina", minutes: 3 });
    r.send("amina", { type: "mic", on: true });
    r.send("host", { type: "control.give", userId: "otieno", minutes: 3 });
    expect(r.state.control.holder).toBe("otieno");
    expect(r.state.people.amina).toMatchObject({
      mic: false,
      perms: { speak: false },
    });
    expect(r.screen("amina").control.holder).toBe("otieno");
    // Amina's old turn can't move the car any more.
    const epoch = r.state.control.epoch;
    r.send("amina", {
      type: "pose",
      epoch: epoch - 1,
      pose: { x: 1, z: 1, heading: 0 },
    });
    expect(r.state.car).toBeNull();
  });

  it("more time on the wheel, never more than ten minutes ahead", () => {
    const r = room();
    r.send("host", { type: "control.give", userId: "amina", minutes: 3 });
    r.send("host", { type: "control.extend", minutes: 2 });
    expect(r.state.control.endsAt).toBe(r.ctx.now + 5 * 60_000);
    for (let i = 0; i < 5; i++) {
      r.send("host", { type: "control.extend", minutes: 5 });
    }
    expect(r.state.control.endsAt).toBe(r.ctx.now + 10 * 60_000);
    expect(
      refusedOf(r.send("amina", { type: "control.extend", minutes: 5 })),
    ).toBeTruthy();
  });

  it("a driver whose connection drops hands the wheel back", () => {
    const r = room();
    r.send("amina", { type: "hand.raise" });
    r.send("host", { type: "control.give", userId: "amina", minutes: 3 });
    r.leave("amina");
    expect(r.state.control.holder).toBeNull();
    expect(r.state.people.amina).toMatchObject({
      connected: false,
      hand: null,
    });
    expect(r.screen("otieno").control.holder).toBeNull();
    expect(r.screen("otieno").people.amina!.connected).toBe(false);
  });
});

describe("being in the room together (live-together.md)", () => {
  it("shares the instructor's cursor, laser, line and pick with everyone", () => {
    const r = room();
    r.send("host", {
      type: "cursor",
      at: { x: 10, z: -4 },
      laser: true,
      say: "  Mirror,   signal, then move  ",
      picked: "p1",
    });
    const seen = r.screen("amina").cursors.host;
    expect(seen).toMatchObject({ x: 10, z: -4, laser: true, picked: "p1" });
    expect(seen?.say).toBe("Mirror, signal, then move");
    r.send("host", { type: "cursor", at: null });
    expect(r.screen("amina").cursors.host).toBeUndefined();
    expect(r.state.cursors.host).toBeUndefined();
  });

  it("shows a learner's cursor only while they may draw, never their line", () => {
    const r = room();
    r.send("amina", { type: "cursor", at: { x: 1, z: 1 } });
    expect(r.state.cursors.amina).toBeUndefined();
    r.send("host", { type: "permit", userId: "amina", draw: true });
    r.send("amina", { type: "cursor", at: { x: 1, z: 1 }, say: "hi" });
    expect(r.screen("otieno").cursors.amina).toMatchObject({ x: 1, say: null });
    r.send("host", { type: "permit", userId: "amina", draw: false });
    expect(r.screen("otieno").cursors.amina).toBeUndefined();
  });

  it("drops a cursor that leaves the board", () => {
    const r = room();
    r.send("host", { type: "cursor", at: { x: 0, z: 0 } });
    r.send("host", { type: "cursor", at: { x: 9_999, z: 0 } });
    expect(r.screen("amina").cursors.host).toBeUndefined();
  });

  it("pings with a label, keeping the last few", () => {
    const r = room();
    for (let i = 0; i < 10; i += 1) {
      r.send("host", { type: "ping", x: i, z: 0, label: "Watch here" });
    }
    const pings = r.screen("otieno").pings;
    expect(pings).toHaveLength(8);
    expect(pings.at(-1)).toMatchObject({
      x: 9,
      label: "Watch here",
      by: "host",
    });
    const refused = r.send("amina", { type: "ping", x: 0, z: 0 });
    expect(refused[0]).toMatchObject({
      type: "refused",
      reason: "not_allowed",
    });
  });

  it("presents to the class until stopped or the presenter leaves", () => {
    const r = room();
    const refused = r.send("amina", { type: "present", on: true });
    expect(refused[0]).toMatchObject({ reason: "not_allowed" });
    r.send("host", { type: "present", on: true });
    expect(r.screen("amina").presenter).toBe("host");
    r.send("host", { type: "present", on: false });
    expect(r.screen("amina").presenter).toBeNull();
    r.send("host", { type: "present", on: true });
    r.send("host", { type: "cursor", at: { x: 2, z: 2 } });
    r.leave("host");
    expect(r.screen("amina").presenter).toBeNull();
    expect(r.screen("amina").cursors.host).toBeUndefined();
  });

  it("tells only the staff who is away, and clears it on return", () => {
    const r = room();
    const out = r.send("amina", { type: "presence", away: true });
    expect(out).toHaveLength(1);
    expect(r.screen("host").people.amina?.away).toBe(true);
    expect(r.screen("otieno").people.amina?.away).toBeUndefined();
    expect(r.send("amina", { type: "presence", away: true })).toHaveLength(0);
    r.send("amina", { type: "presence", away: false });
    expect(r.screen("host").people.amina?.away).toBe(false);
  });
});

describe("what the class is on", () => {
  it("shows the instructor's step to every learner, and clears it", () => {
    const r = room();
    r.send("host", {
      type: "topic",
      title: " Giving way at the roundabout ",
      step: 2,
      of: 5,
    });
    expect(r.screen("amina").topic).toMatchObject({
      title: "Giving way at the roundabout",
      step: 2,
      of: 5,
    });
    r.send("host", { type: "topic", title: "Free practice", step: 7, of: 5 });
    expect(r.screen("amina").topic).toMatchObject({ step: null, of: null });
    r.send("host", { type: "topic", title: null });
    expect(r.screen("otieno").topic).toBeNull();
    const refused = r.send("amina", { type: "topic", title: "Mine" });
    expect(refused[0]).toMatchObject({ reason: "not_allowed" });
  });
});

describe("the instructor's view", () => {
  it("sends the angle, the turn and riding behind the car to learners", () => {
    const r = room();
    const camera = {
      x: 4,
      z: -6,
      w: 50,
      h: 50,
      tilt: 1.1,
      turn: 1.5,
      chase: true,
    };
    r.send("host", { type: "camera", camera });
    expect(r.screen("amina").camera).toEqual(camera);
    expect(
      ClientMessageSchema.safeParse({
        type: "camera",
        camera: { ...camera, tilt: 1.5 },
      }).success,
    ).toBe(false);
  });

  it("keeps named views for everyone, a name used again moving it", () => {
    const r = room();
    const camera = { x: 0, z: 0, w: 60, h: 60 };
    r.send("host", { type: "view.save", name: " North approach ", camera });
    r.send("host", {
      type: "view.save",
      name: "Car park",
      camera: { ...camera, x: 30 },
    });
    r.send("host", {
      type: "view.save",
      name: "North approach",
      camera: { ...camera, z: -40, turn: Math.PI },
    });
    const views = r.screen("amina").views;
    expect(views.map((v) => v.name)).toEqual(["Car park", "North approach"]);
    expect(views[1]!.camera).toMatchObject({ z: -40, turn: Math.PI });
    r.send("host", { type: "view.remove", id: views[0]!.id });
    expect(r.screen("otieno").views.map((v) => v.name)).toEqual([
      "North approach",
    ]);
    const refused = r.send("amina", {
      type: "view.save",
      name: "Mine",
      camera,
    });
    expect(refused[0]).toMatchObject({ reason: "not_allowed" });
    expect(
      r.send("host", { type: "view.save", name: "  ", camera })[0],
    ).toMatchObject({
      reason: "empty",
    });
  });
});

describe("exercises", () => {
  const start = { x: 6, z: 30, heading: 0 };
  const finish = { x: 6, z: 40 };

  it("names the drive, saves it with its start and finish, sets it up again", () => {
    const r = room();
    r.send("host", { type: "exercise.name", name: "  Turn  right " });
    expect(r.screen("amina").exercise).toEqual({
      name: "Turn right",
      id: null,
    });
    // Saved with its start: none on the board yet.
    expect(refusedOf(r.send("host", { type: "exercise.save" }))).toMatchObject({
      reason: "no_start",
    });
    r.send("host", op({ type: "start.set", pose: start }));
    r.send("host", op({ type: "finish.set", point: finish }));
    r.send("host", { type: "exercise.save" });
    const [saved] = r.screen("amina").exercises;
    expect(saved).toMatchObject({ name: "Turn right", start, finish });
    expect(r.screen("otieno").exercise).toEqual({
      name: "Turn right",
      id: saved!.id,
    });
    // Renamed and saved again, it is the same exercise.
    r.send("host", { type: "exercise.name", name: "Turn right, lane 2" });
    r.send("host", { type: "exercise.save" });
    expect(r.screen("amina").exercises).toEqual([
      { ...saved, name: "Turn right, lane 2" },
    ]);
    // A clean board, then the saved one set up again for everyone.
    r.send("host", op({ type: "start.set", pose: null }));
    r.send("host", op({ type: "finish.set", point: null }));
    r.send("host", { type: "exercise.name", name: "" });
    expect(r.screen("amina").exercise).toBeNull();
    r.send("host", { type: "exercise.load", id: saved!.id });
    expect(r.screen("amina").board).toMatchObject({ start, finish });
    expect(r.screen("amina").car).toEqual(start);
    expect(r.screen("amina").seq).toBe(r.state.seq);
    expect(r.screen("otieno").exercise).toEqual({
      name: "Turn right, lane 2",
      id: saved!.id,
    });
    // Removed, the board keeps it as it is.
    r.send("host", { type: "exercise.remove", id: saved!.id });
    expect(r.screen("amina").exercises).toEqual([]);
    expect(r.screen("amina").exercise).toEqual({
      name: "Turn right, lane 2",
      id: null,
    });
  });

  it("is the instructor's: learners and empty saves are refused", () => {
    const r = room();
    expect(
      refusedOf(r.send("amina", { type: "exercise.name", name: "Mine" })),
    ).toMatchObject({ reason: "not_allowed" });
    r.send("host", op({ type: "start.set", pose: start }));
    expect(refusedOf(r.send("host", { type: "exercise.save" }))).toMatchObject({
      reason: "empty",
    });
  });

  it("starts every turn at the start, not where the last car stopped", () => {
    const r = room();
    r.send("host", op({ type: "start.set", pose: start }));
    r.send("host", { type: "control.give", userId: "amina", minutes: 2 });
    r.send("amina", {
      type: "pose",
      epoch: r.state.control.epoch,
      pose: { x: 6, z: 10, heading: 0 },
    });
    r.send("host", { type: "control.give", userId: "otieno", minutes: 2 });
    expect(r.screen("otieno").control.from).toEqual(start);
  });
});

describe("presenting holds the class on one camera", () => {
  it("takes the presenter's camera only", () => {
    const ctx: ServeContext = {
      now: 1_000,
      nextId: () => "x",
      answers: new Map(),
      lastChat: new Map(),
      opTimes: new Map(),
    };
    const camera = { x: 1, z: 2, w: 40, h: 40 };
    let s = join(emptyClass(), person("host", "host")).state;
    s = join(s, person("co", "cohost")).state;
    expect(serve(s, "co", { type: "camera", camera }, ctx).out).toHaveLength(1);
    s = serve(s, "host", { type: "present", on: true }, ctx).state;
    expect(serve(s, "co", { type: "camera", camera }, ctx).out).toHaveLength(0);
    expect(serve(s, "host", { type: "camera", camera }, ctx).out).toHaveLength(
      1,
    );
  });
});
