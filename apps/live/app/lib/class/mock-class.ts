/**
 * A class with nobody else in it yet (docs/live/realtime-protocol.md): the
 * Durable Object's part played in the browser by the same `serve` function
 * the Worker will run, with made-up people who act on timers. Testing as
 * the instructor, the room fills with learners who raise hands, chat, ask
 * to drive and answer polls; testing as a learner, an instructor runs the
 * class (sets the board up, points, asks, hands over the wheel) beside a
 * few other learners. Nothing leaves the page.
 */
import { laneBearing, lanePoint } from "@workspace/board-core/geometry";
import { lanePath } from "@workspace/board-core/lane-paths";
import type { Op, Pose2 } from "@workspace/live-protocol/board";
import {
  ALL_PERMS,
  type ClassState,
  type ClientMessage,
  emptyClass,
  NO_PERMS,
  type Person,
  REACTIONS,
  type Role,
} from "@workspace/live-protocol/room";
import {
  join,
  leave,
  type Outgoing,
  serve,
  type ServeContext,
  type ServerEvent,
  turnUp,
} from "@workspace/live-protocol/serve";

import { defaultStart } from "./board-view";

export type Listener = (event: ServerEvent) => void;

/** What a screen holds: send to the class, and leave it. */
export type Connection = {
  send: (msg: ClientMessage) => void;
  close: () => void;
};

const LEARNER_NAMES = [
  "Wanjiru K.",
  "Otieno M.",
  "Achieng O.",
  "Kiprop J.",
  "Amina H.",
  "Mutua P.",
  "Njeri W.",
  "Hassan A.",
  "Chebet L.",
  "Kamau D.",
  "Wafula S.",
  "Akinyi R.",
  "Barasa T.",
  "Nyambura G.",
];

const CHAT_LINES = [
  "Good evening!",
  "Who goes first at the roundabout?",
  "Can you show lane 3 again please",
  "Which lane for the third exit?",
  "Thank you, that was clear",
  "The yellow box means don't stop in it, right?",
  "I always mix up lane 2 and 3",
  "Can I drive next?",
  "Is the test board the same as this one?",
  "👍🏾",
];

/** Where a car starts by default: the south road, lane 1, coming in. */
export { defaultStart };

const pick = <T>(list: readonly T[]) =>
  list[Math.floor(Math.random() * list.length)]!;

const personOf = (
  id: string,
  name: string,
  role: Role,
  at: number,
): Person => ({
  id,
  name,
  role,
  perms: role === "learner" ? NO_PERMS : ALL_PERMS,
  hand: null,
  asked: null,
  mic: false,
  camera: role !== "learner",
  connected: true,
  joinedAt: at,
});

export class MockClass {
  state: ClassState = emptyClass();
  private ctx: ServeContext;
  private listeners = new Map<string, Listener>();
  private timers: ReturnType<typeof setTimeout>[] = [];
  private loops: ReturnType<typeof setInterval>[] = [];
  private n = 0;
  /** A made-up driver's progress along their path, by person. */
  private drives = new Map<string, { path: Pose2[]; at: number }>();
  /** Made-up learners allowed to draw (each draws once when allowed). */
  private drawers = new Set<string>();
  /** The poll the made-up learners have already answered. */
  private pollSeen: string | null = null;

  constructor() {
    this.ctx = {
      now: Date.now(),
      nextId: () => `m${(this.n += 1).toString(36)}`,
      answers: new Map(),
      lastChat: new Map(),
      opTimes: new Map(),
    };
    // The Durable Object's alarm: turns that run out.
    this.every(1000, () => this.apply(turnUp(this.state, this.tick())));
  }

  private tick() {
    this.ctx.now = Date.now();
    return this.ctx;
  }

  private apply(done: { state: ClassState; out: Outgoing[] }) {
    this.state = done.state;
    for (const { to, event } of done.out) {
      for (const [id, listen] of this.listeners) {
        const role = this.state.people[id]?.role;
        const goes =
          to === "all" ||
          (to === "staff" && role !== "learner") ||
          (to === "learners" && role === "learner") ||
          (typeof to === "object" && to.id === id);
        if (goes) listen(event);
      }
      // The made-up people hear each thing once (a poll goes out twice:
      // to staff with its answer, to learners without).
      if (to !== "learners") this.watch(event);
    }
  }

  /** A message from someone in the class. */
  handle(from: string, msg: ClientMessage) {
    this.apply(serve(this.state, from, msg, this.tick()));
  }

  /** Someone arrives; a listener hears what they would be sent. */
  enter(person: Person, listen?: Listener) {
    if (listen) this.listeners.set(person.id, listen);
    this.apply(join(this.state, person));
  }

  /** A made-up person leaves (as a socket closing would). */
  private leave(id: string) {
    this.apply(leave(this.state, id, this.tick()));
  }

  private after(ms: number, fn: () => void) {
    this.timers.push(setTimeout(fn, ms));
  }

  private every(ms: number, fn: () => void) {
    this.loops.push(setInterval(fn, ms));
  }

  private op(from: string, op: Op) {
    this.handle(from, { type: "op", clientOpId: "bot", op });
  }

  /** What the made-up people do when something happens. */
  private watch(event: ServerEvent) {
    // A made-up learner allowed to draw marks the board once: an arrow
    // where they would go, so "Clear the learners' drawings" has something
    // to clear.
    if (event.type === "people") {
      for (const p of event.people) {
        const was = this.drawers.has(p.id);
        if (p.perms.draw && !was && !this.listeners.has(p.id)) {
          this.drawers.add(p.id);
          this.after(1500 + Math.random() * 4000, () => {
            if (!this.state.people[p.id]?.perms.draw) return;
            const lane = pick([1, 2, 3] as const);
            const turn =
              lane === 1 ? "left" : lane === 2 ? "straight" : "right";
            const points = lanePath(
              pick(["S", "E", "W"] as const),
              lane,
              turn,
              30,
              20,
            )
              .filter((_, i) => i % 3 === 0)
              .flatMap((q) => [
                Math.round(q.x * 20) / 20,
                Math.round(q.z * 20) / 20,
              ]);
            if (points.length >= 4) {
              this.op(p.id, {
                type: "ink.add",
                stroke: {
                  colour: pick(["blue", "green", "amber"] as const),
                  width: 2,
                  points,
                  arrow: true,
                },
              });
            }
          });
        } else if (!p.perms.draw) {
          this.drawers.delete(p.id);
        }
      }
    }
    if (event.type === "control") {
      const holder = event.control.holder;
      this.drives.clear();
      const p = holder ? this.state.people[holder] : null;
      // A made-up learner given the wheel drives a lane round the roundabout.
      if (p && !this.listeners.has(p.id)) {
        const turn = pick(["left", "straight", "right"] as const);
        const lane = turn === "left" ? 1 : turn === "straight" ? 2 : 3;
        const points = lanePath("S", lane, turn, 46, 40);
        this.drives.set(p.id, { path: posesAlong(points), at: 0 });
        this.after(1500, () =>
          this.handle(p.id, { type: "chat.send", text: "Here I go!" }),
        );
      }
    }
    if (
      event.type === "poll" &&
      event.poll?.state === "open" &&
      event.poll.id !== this.pollSeen
    ) {
      const poll = event.poll;
      this.pollSeen = poll.id;
      for (const p of this.learnersMadeUp()) {
        // Most get it right.
        const answer =
          poll.correct !== null && Math.random() < 0.7
            ? poll.correct
            : Math.floor(Math.random() * poll.options.length);
        this.after(1500 + Math.random() * 9000, () => {
          if (
            this.state.poll?.id === poll.id &&
            this.state.poll.state === "open"
          ) {
            this.handle(p.id, { type: "poll.answer", pollId: poll.id, answer });
          }
        });
      }
    }
  }

  private learnersMadeUp(): Person[] {
    return Object.values(this.state.people).filter(
      (p) => p.role === "learner" && p.connected && !this.listeners.has(p.id),
    );
  }

  /** Made-up drivers send their pose 20 times a second. */
  private driveLoop() {
    this.every(50, () => {
      for (const [id, drive] of this.drives) {
        const pose = drive.path[Math.floor(drive.at)];
        if (!pose) {
          this.drives.delete(id);
          this.handle(id, { type: "control.release" });
          this.handle(id, { type: "chat.send", text: "Done, thank you!" });
          continue;
        }
        drive.at += 1;
        this.handle(id, {
          type: "pose",
          epoch: this.state.control.epoch,
          pose,
        });
      }
    });
  }

  /** The room as the instructor finds it: learners arriving and busy. */
  startAsHost(me: Person, listen: Listener) {
    const now = Date.now();
    this.enter(me, listen);
    const names = LEARNER_NAMES.slice(0, 12);
    names.forEach((name, i) => {
      this.after(i < 8 ? 0 : 2000 + i * 1500, () =>
        this.enter(personOf(`l${i}`, name, "learner", now + i)),
      );
    });
    this.after(800, () => this.handle("l0", { type: "hand.raise" }));
    this.after(1200, () =>
      this.handle("l1", { type: "chat.send", text: CHAT_LINES[0]! }),
    );
    this.after(2500, () => this.handle("l2", { type: "control.ask" }));
    this.after(4000, () =>
      this.handle("l3", { type: "chat.send", text: CHAT_LINES[1]! }),
    );
    this.after(5000, () => this.handle("l4", { type: "presence", away: true }));
    // The room keeps moving: hands, chat, reactions, someone stepping out.
    this.every(6000, () => {
      const people = this.learnersMadeUp();
      if (!people.length || this.state.status === "ended") return;
      const p = pick(people);
      const roll = Math.random();
      if (roll < 0.3) {
        this.handle(p.id, { type: p.hand ? "hand.lower" : "hand.raise" });
      } else if (roll < 0.6) {
        this.handle(p.id, { type: "chat.send", text: pick(CHAT_LINES) });
      } else if (roll < 0.8) {
        this.handle(p.id, { type: "react", emoji: pick(REACTIONS) });
      } else if (roll < 0.9 && !p.asked) {
        this.handle(p.id, { type: "control.ask" });
      } else {
        // Someone looks at another app for a while, then comes back.
        this.handle(p.id, { type: "presence", away: !p.away });
      }
    });
    this.after(45_000, () => this.leave("l5"));
    this.after(60_000, () =>
      this.enter(personOf("l5", LEARNER_NAMES[5]!, "learner", Date.now())),
    );
    this.driveLoop();
  }

  /** The class as a learner finds it: an instructor running it. */
  startAsLearner(me: Person, listen: Listener, instructor: string) {
    const now = Date.now();
    const host = personOf("host", instructor, "host", now);
    this.enter(host);
    LEARNER_NAMES.slice(0, 9).forEach((name, i) =>
      this.enter(personOf(`l${i}`, name, "learner", now + i)),
    );
    this.enter(me, listen);
    const h = (ms: number, msg: ClientMessage) =>
      this.after(ms, () => this.handle("host", msg));
    const start = defaultStart();
    // Setting the board up while the room waits.
    this.after(600, () => this.op("host", { type: "start.set", pose: start }));
    this.after(1200, () =>
      this.handle("host", { type: "pose", epoch: 0, pose: start }),
    );
    h(1500, { type: "camera", camera: { x: 0, z: -10, w: 120, h: 120 } });
    // Views prepared for the lesson, as an instructor would before class.
    h(1600, {
      type: "view.save",
      name: "The roundabout from above",
      camera: { x: 0, z: -4, w: 72, h: 72, tilt: 0 },
    });
    h(1650, {
      type: "view.save",
      name: "South approach",
      camera: { x: 4, z: 22, w: 46, h: 46, tilt: 1.12 },
    });
    h(1700, {
      type: "view.save",
      name: "East approach",
      camera: { x: 34, z: 2, w: 46, h: 46, tilt: 1.12, turn: -Math.PI / 2 },
    });
    // Two exercises made before class, the second left on the board.
    const exit = (arm: "N" | "E") => {
      const at = lanePoint(arm, "exit", 1, 30);
      return { x: at.x, z: at.z };
    };
    this.after(1720, () =>
      this.op("host", { type: "finish.set", point: exit("N") }),
    );
    h(1740, { type: "exercise.name", name: "Straight on at the roundabout" });
    h(1750, { type: "exercise.save" });
    h(1760, { type: "exercise.name", name: "" });
    this.after(1770, () =>
      this.op("host", { type: "finish.set", point: exit("E") }),
    );
    h(1780, {
      type: "exercise.name",
      name: "Turn right at the roundabout, give way to the right",
    });
    h(1790, { type: "exercise.save" });
    this.after(1800, () => {
      const cars: [number, number][] = [
        [-1, 18],
        [1, 26],
      ];
      for (const [lane, along] of cars) {
        const at = lanePoint("E", "approach", lane === -1 ? 1 : 2, along);
        this.op("host", {
          type: "piece.add",
          kind: "car",
          colour: lane === -1 ? "blue" : "amber",
          pose: { x: at.x, z: at.z, heading: laneBearing("E", "approach") },
        });
      }
      const w = lanePoint("W", "approach", 1, 20);
      this.op("host", {
        type: "piece.add",
        kind: "broken-down",
        colour: "plain",
        pose: { x: w.x, z: w.z, heading: laneBearing("W", "approach") },
      });
    });
    h(3500, { type: "class.start" });
    h(4500, {
      type: "chat.send",
      text: "Good evening everyone. Tonight: who goes first at the roundabout.",
    });
    this.after(7000, () =>
      this.op("host", {
        type: "ink.add",
        stroke: {
          colour: "rush",
          width: 2,
          arrow: true,
          points: lanePath("S", 2, "right", 30, 24).flatMap((p) => [p.x, p.z]),
        },
      }),
    );
    // The lesson, as an instructor teaches it (docs/live/live-together.md):
    // a step on the top, the cursor going where they talk, a line beside
    // it, a laser and pings on what matters, and a stretch presenting.
    h(4000, {
      type: "topic",
      title: "The roundabout and its lanes",
      step: 1,
      of: 4,
    });
    const ring = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return { x: Math.cos(a) * 14, z: -4 + Math.sin(a) * 14 };
    });
    this.glide(5000, 3600, ring, {
      say: "Traffic goes round clockwise: keep left.",
    });
    this.glide(8800, 900, [
      { x: 14, z: -4 },
      { x: 22, z: -2 },
    ]);
    this.glide(
      9800,
      1600,
      [
        { x: 22, z: -2 },
        { x: 26, z: 3 },
        { x: 20, z: 6 },
      ],
      { laser: true },
    );
    h(11500, { type: "ping", x: 18, z: 4, label: "Give way line" });
    this.after(11500, () => this.cursorAt({ x: 18, z: 4 }));
    this.after(12000, () =>
      this.op("host", { type: "focus.set", focus: { x: 0, z: 10, span: 60 } }),
    );
    h(13000, {
      type: "topic",
      title: "Who has priority",
      step: 2,
      of: 4,
    });
    h(13200, { type: "present", on: true });
    // Low, from where the learner's car waits.
    h(13400, {
      type: "camera",
      camera: { x: 10, z: 12, w: 48, h: 48, tilt: 1.12 },
    });
    // Then from the blue car's side: the board turned to face west.
    h(19000, {
      type: "camera",
      camera: { x: 20, z: 4, w: 52, h: 52, tilt: 0.8, turn: -Math.PI / 2 },
    });
    this.after(13600, () => {
      const blue = this.state.board.pieces.find((p) => p.colour === "blue");
      this.glide(
        0,
        1400,
        [
          { x: 30, z: 6 },
          { x: blue?.pose.x ?? 24, z: blue?.pose.z ?? 4 },
        ],
        {
          say: "This blue car is already on your right.",
          picked: blue?.id ?? null,
        },
      );
    });
    h(15500, { type: "ping", x: 14, z: 2, label: "Look right first" });
    h(17000, { type: "cursor", at: null });
    h(26000, { type: "present", on: false });
    h(26500, {
      type: "camera",
      camera: { x: 0, z: -4, w: 72, h: 72, tilt: 0.8, turn: 0 },
    });
    h(15000, {
      type: "poll.start",
      kind: "choice",
      question:
        "The blue car and you reach the roundabout together. Who goes first?",
      options: ["You", "The blue car", "Whoever is faster"],
      correct: 1,
    });
    this.after(32000, () => {
      if (this.state.poll)
        this.handle("host", {
          type: "poll.reveal",
          pollId: this.state.poll.id,
        });
    });
    h(34000, {
      type: "chat.send",
      text: "Right: give way to traffic from your right. Who wants to drive it?",
    });
    this.glide(
      34200,
      900,
      [
        { x: 6, z: 20 },
        { x: 9, z: 12 },
      ],
      { say: "Give way to traffic from your right." },
    );
    h(35500, { type: "cursor", at: null });
    h(36000, { type: "topic", title: "Your turn to drive", step: 3, of: 4 });
    h(40000, { type: "rules.set", rules: { kerbs: false, standing: false } });
    // The instructor hands the wheel to whoever asked, the learner first.
    this.every(4000, () => {
      if (this.state.status !== "live" || this.state.control.holder) return;
      const asked = Object.values(this.state.people)
        .filter((p) => p.asked !== null && p.connected)
        .sort((a, b) => a.asked! - b.asked!)[0];
      if (asked) {
        this.handle("host", {
          type: "chat.send",
          text: `${asked.name}, the wheel is yours.`,
        });
        this.handle("host", {
          type: "control.give",
          userId: asked.id,
          minutes: 2,
        });
      }
    });
    this.after(20000, () => this.handle("l4", { type: "control.ask" }));
    this.every(7000, () => {
      const people = this.learnersMadeUp();
      if (!people.length || this.state.status !== "live") return;
      const p = pick(people);
      const roll = Math.random();
      if (roll < 0.35)
        this.handle(p.id, { type: "react", emoji: pick(REACTIONS) });
      else if (roll < 0.65)
        this.handle(p.id, { type: "chat.send", text: pick(CHAT_LINES) });
      else this.handle(p.id, { type: p.hand ? "hand.lower" : "hand.raise" });
    });
    this.driveLoop();
  }

  /** The host's cursor where they point, with what they are saying. */
  private cursorAt(
    at: { x: number; z: number },
    extra: { laser?: boolean; say?: string; picked?: string | null } = {},
  ) {
    this.handle("host", { type: "cursor", at, ...extra });
  }

  /**
   * The host's cursor moving along `points` from `ms` for `over` ms, 15 times
   * a second, as their mouse would send it.
   */
  private glide(
    ms: number,
    over: number,
    points: { x: number; z: number }[],
    extra: { laser?: boolean; say?: string; picked?: string | null } = {},
  ) {
    const steps = Math.max(2, Math.round(over / 66));
    const lengths = points.slice(1).map((b, i) => {
      const a = points[i]!;
      return Math.hypot(b.x - a.x, b.z - a.z);
    });
    const total = lengths.reduce((a, b) => a + b, 0) || 1;
    for (let k = 0; k <= steps; k += 1) {
      let d = (k / steps) * total;
      let i = 0;
      while (i < lengths.length - 1 && d > lengths[i]!) d -= lengths[i++]!;
      const a = points[i]!;
      const b = points[i + 1] ?? a;
      const t = lengths[i] ? Math.min(1, d / lengths[i]!) : 0;
      const at = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      this.after(ms + (k / steps) * over, () => this.cursorAt(at, extra));
    }
  }

  close() {
    for (const t of this.timers) clearTimeout(t);
    for (const t of this.loops) clearInterval(t);
    // The screen's own people leave, as a socket closing would.
    const ids = [...this.listeners.keys()];
    this.listeners.clear();
    for (const id of ids) this.leave(id);
  }
}

/** Points along a path as poses 20 a second at about 5 m/s. */
function posesAlong(points: { x: number; z: number }[]): Pose2[] {
  const out: Pose2[] = [];
  const step = 0.25;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const heading = Math.atan2(b.x - a.x, -(b.z - a.z));
    for (let d = 0; d < len; d += step) {
      const t = d / len;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading });
    }
  }
  return out;
}

/**
 * Join a made-up class as `me`. The connection sends to it; `listen`
 * hears what the class sends this screen.
 */
export function connectMock(
  me: Person,
  listen: Listener,
  options: { instructor: string },
): Connection {
  const room = new MockClass();
  if (me.role === "learner")
    room.startAsLearner(me, listen, options.instructor);
  else room.startAsHost(me, listen);
  return {
    send: (msg) => room.handle(me.id, msg),
    close: () => room.close(),
  };
}
