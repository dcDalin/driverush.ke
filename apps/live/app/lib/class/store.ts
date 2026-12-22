/**
 * One live class on this screen: a zustand store holding the class as the
 * class's server last said it (`ClassState`, kept by `reduce` from
 * `@workspace/live-protocol`) beside what is this screen's own (the tool in
 * hand, the camera mode, the open panel, reactions floating up, the car
 * while this person drives). Components read it through `useClass` with a
 * selector, so a pose 20 times a second redraws the car and nothing else.
 *
 * Every change to the class is a message (`send`); nothing here changes the
 * class itself. Today the messages go to the mock class in the page
 * (`mock-class.ts`); the WebSocket to the class's Durable Object takes its
 * place with the same messages and events.
 */
import type { BoardCarId } from "@workspace/board-core/cars";
import type {
  InkColour,
  PieceKind,
  Pose2,
} from "@workspace/live-protocol/board";
import { reduce } from "@workspace/live-protocol/reduce";
import {
  type Camera,
  type ClassState,
  type ClientMessage,
  emptyClass,
  isStaffRole,
  type Ping,
  PING_MS,
  type Reaction,
} from "@workspace/live-protocol/room";
import type { Refusal, ServerEvent } from "@workspace/live-protocol/serve";
import { createContext, useContext } from "react";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

import { toast } from "~/lib/class/notify";

/** What can be dragged from the menu onto the board. */
export type DragItem =
  /** A piece; a car as `model` (else the one chosen in the menu). */
  { kind: PieceKind; model?: BoardCarId } | { mark: "start" | "finish" };

export type Tool =
  "move" | "pen" | "arrow" | "circle" | "pointer" | "label" | "erase";

/** How a learner's camera moves: with the instructor's, with the car, or by hand. */
export type Follow = "instructor" | "car" | "free";

export type PanelTab =
  "build" | "people" | "hands" | "queue" | "chat" | "poll" | "board";

export type FloatingReaction = {
  id: string;
  emoji: Reaction;
  name: string;
  /** Across the strip they rise in, 0 to 1. */
  lane: number;
};

export type Bye = "removed" | "banned" | "ended";

/**
 * One line of a learner's class notes, gathered as the class goes (docs/
 * live/live-together.md): the steps, what the instructor said at the
 * cursor, labelled pings and each poll's answer: what the instructor
 * meant to teach, not the chat's back and forth.
 */
export type Note = {
  id: string;
  kind: "topic" | "say" | "ping" | "answer";
  text: string;
  /** Who said it, for lines; null for a step. */
  by: string | null;
  /** "Step 2 of 5", for a step. */
  step: string | null;
  at: number;
};
const NOTES_KEPT = 120;

/** What a learner missed while the class was out of sight. */
export type CatchUp = { seconds: number; notes: Note[]; changes: number };
/** Away at least this long before a catch-up is worth showing, ms. */
const CATCH_UP_AFTER = 4000;

/** A ping on this screen: when it came, for its pulses. */
export type LivePing = { ping: Ping; seen: number };

/** Something this person put on the board, newest last, for Undo. */
export type Made = { kind: "ink" | "piece" | "label"; id: string };

/** Pen sizes: thin, medium, thick. */
export type PenWidth = 1 | 2 | 3;

/** The tools each permission allows; the rest are staff's. */
const DRAW_TOOLS: readonly Tool[] = ["pen", "arrow", "circle"];
const BOARD_TOOLS: readonly Tool[] = ["label"];
const STAFF_TOOLS: readonly Tool[] = ["pointer"];

/**
 * Whether this person may put pieces down and move them (the board
 * permission). Pieces, the start and the finish go down only by dragging
 * them onto the road (owner, 2026-12-19: "it MUST be drag and drop"), so
 * there is no tool for them.
 */
export function mayBuild(
  staff: boolean,
  perms: { board: boolean } | undefined,
): boolean {
  return staff || Boolean(perms?.board);
}

/** Whether this person may use a tool now. */
export function mayUse(
  tool: Tool,
  staff: boolean,
  perms: { draw: boolean; board: boolean } | undefined,
): boolean {
  if (staff) return true;
  if (STAFF_TOOLS.includes(tool)) return false;
  if (DRAW_TOOLS.includes(tool)) return Boolean(perms?.draw);
  if (BOARD_TOOLS.includes(tool)) return Boolean(perms?.board);
  return true;
}

/** Something outside the board asks its camera to move. */
export type ViewRequest =
  | { kind: "zoom"; factor: number }
  | { kind: "go"; camera: Camera }
  /** Lean the camera: 0 straight down, up to `MAX_TILT`. */
  | { kind: "angle"; tilt: number }
  /** Turn the board by `by` radians, or to `to` (0 north up). */
  | { kind: "turn"; by?: number; to?: number }
  /** Ride behind the car, turning with it, or stop. */
  | { kind: "chase"; on: boolean }
  /** "Look here": everyone's camera goes where this host's is. */
  | { kind: "focus" };

export type ClassStore = {
  me: string;
  room: ClassState;
  connected: boolean;
  bye: Bye | null;
  /** This learner's answer to the poll on screen. */
  myAnswer: { pollId: string; answer: number } | null;
  reactions: FloatingReaction[];
  /** Who drove this class, for the summary. */
  drivers: string[];
  /** Chat messages read: the badge counts the rest. */
  chatRead: number;
  /** The chat is on screen, so new messages count as read. */
  chatShown: boolean;
  tool: Tool;
  piece: PieceKind;
  /** Something being dragged from the menu onto the board, on this screen. */
  dragging: DragItem | null;
  /** The colour a car is put down in. */
  pieceColour: string;
  ink: InkColour;
  width: PenWidth;
  /** What this person put on the board, for Undo. */
  made: Made[];
  follow: Follow;
  /** The 3D camera leans back (true) or looks straight down: this screen's own. */
  /** Following the car from behind it, turning with it. */
  chase: boolean;
  panel: PanelTab;
  /** The side panel as a sheet (narrow screens) is open. */
  sheetOpen: boolean;
  /** The host drives the car themself (nobody has the wheel). */
  hostDriving: boolean;
  /** This person's own car, every frame, while they drive. */
  localCar: Pose2 | null;
  /** Pieces this person's car is shoving, where they are this frame. */
  shoved: Record<string, Pose2> | null;
  /** The vehicle a car is put down as. */
  pieceModel: BoardCarId;
  /**
   * What the move tool has picked: a piece's id, or the school car
   * (`SCHOOL_CAR`) or the finish (`FINISH`).
   */
  selected: string | null;
  /** What is under the mouse that could be picked, the same way. */
  hovered: string | null;
  /**
   * Pieces picked together, two or more (a box dragged round them). Picking
   * one thing, or nothing, lets the group go.
   */
  group: string[];
  /** Where the last order sent something, for the mark on the board. */
  order: { x: number; z: number; n: number } | null;
  /** Where this screen's board is looking, a few times a second (the map). */
  looking: Camera | null;
  /** Sound from the class (the instructor's voice, later). */
  sound: boolean;
  /** No video, to save data. */
  dataSaver: boolean;
  /** The camera as this person set it. */
  camOn: boolean;
  /** The last view request, numbered so the same one twice still counts. */
  view: { n: number; request: ViewRequest } | null;
  /** The line this staffer shows beside their cursor, or null. */
  saying: string | null;
  /** Pings showing now. */
  livePings: LivePing[];
  /** This learner's class notes, oldest first. */
  notes: Note[];
  /** Board changes heard, for "what you missed". */
  changes: number;
  /** The class is out of sight since then (ms), or null. */
  awaySince: { at: number; changes: number } | null;
  /** What was missed, shown when the learner comes back. */
  catchUp: CatchUp | null;

  send: (msg: ClientMessage) => void;
  receive: (event: ServerEvent) => void;
  setConnection: (send: ((msg: ClientMessage) => void) | null) => void;
  setTool: (tool: Tool) => void;
  setPiece: (piece: PieceKind) => void;
  setDragging: (dragging: DragItem | null) => void;
  setInk: (ink: InkColour) => void;
  setWidth: (width: PenWidth) => void;
  setPieceColour: (colour: string) => void;
  /** Take off the last thing this person put on the board that is still there. */
  undo: () => void;
  setFollow: (follow: Follow) => void;
  setChase: (chase: boolean) => void;
  /** Open the room's sheet (narrow screens) on a tab. */
  openPanel: (panel: PanelTab) => void;
  /** Switch tab, the sheet as it is. */
  setPanel: (panel: PanelTab) => void;
  setSheetOpen: (open: boolean) => void;
  setChatShown: (shown: boolean) => void;
  setHostDriving: (on: boolean) => void;
  setLocalCar: (pose: Pose2 | null) => void;
  setShoved: (shoved: Record<string, Pose2> | null) => void;
  setPieceModel: (model: BoardCarId) => void;
  select: (id: string | null) => void;
  setHovered: (id: string | null) => void;
  setGroup: (ids: string[]) => void;
  markOrder: (at: { x: number; z: number }) => void;
  setLooking: (camera: Camera) => void;
  setSound: (on: boolean) => void;
  setDataSaver: (on: boolean) => void;
  setCamOn: (on: boolean) => void;
  requestView: (request: ViewRequest) => void;
  setSaying: (line: string | null) => void;
  /** The class tab was hidden, or came back. */
  setAway: (away: boolean) => void;
  dismissCatchUp: () => void;
};

/** What a refusal says to the person whose message it was. */
export const REFUSAL_WORDS: Record<Refusal, string> = {
  not_allowed: "You can't do that in this class.",
  no_such_thing: "That is not on the board any more.",
  locked: "That piece is locked. The instructor can unlock it.",
  off_the_board: "That is off the board.",
  in_the_way: "Something is already there.",
  off_road: "Pieces go on the road, not the grass.",
  not_a_bay: "Park it inside a bay, not on the corners or across the lines.",
  too_big: "Angle bays are for cars. A van or a lorry parks in a flush bay.",
  too_many: "The board is full. Take something off first.",
  bad_text: "That can't go on the board. Keep it short, with no links.",
  not_live: "The class has not started yet.",
  chat_off: "The chat is closed for now.",
  slow_mode: "Slow chat: one message every 10 seconds.",
  empty: "Write something first.",
  too_many_mics: "Six people are talking already. Try again in a moment.",
  no_poll: "That poll has closed.",
  too_fast: "Slow down a little: too many changes at once.",
  no_start: "Put the start on the board first.",
};

const MADE_KIND: Partial<Record<string, Made["kind"]>> = {
  "ink.add": "ink",
  "piece.add": "piece",
  "label.add": "label",
};

const REACTION_MS = 2600;

export function createClassStore(init: {
  me: string;
  staff: boolean;
  dataSaver: boolean;
  camOn: boolean;
}): StoreApi<ClassStore> {
  let pending: ClientMessage[] = [];
  let connection: ((msg: ClientMessage) => void) | null = null;
  /** The last line each person said at their cursor, so it is noted once. */
  const lastSaid = new Map<string, string>();
  let noteN = 0;
  const note = (
    kind: Note["kind"],
    text: string,
    by: string | null,
    step: string | null = null,
  ): Note => ({
    id: `n${(noteN += 1)}`,
    kind,
    text,
    by,
    step,
    at: Date.now(),
  });

  return createStore<ClassStore>()((set, get) => ({
    me: init.me,
    room: emptyClass(),
    connected: false,
    bye: null,
    myAnswer: null,
    reactions: [],
    drivers: [],
    chatRead: 0,
    chatShown: false,
    tool: "move",
    piece: "car",
    pieceColour: "blue",
    dragging: null,
    ink: "rush",
    width: 2,
    made: [],
    // Staff steer their own camera; learners start on the instructor's.
    follow: init.staff ? "free" : "instructor",
    chase: false,
    panel: "people",
    sheetOpen: false,
    hostDriving: false,
    localCar: null,
    shoved: null,
    pieceModel: "saloon",
    selected: null,
    hovered: null,
    group: [],
    order: null,
    looking: null,
    sound: true,
    dataSaver: init.dataSaver,
    camOn: init.camOn,
    view: null,
    saying: null,
    livePings: [],
    notes: [],
    changes: 0,
    awaySince: null,
    catchUp: null,

    send: (msg) => {
      // Sent before the class answered: kept until it does.
      if (connection) connection(msg);
      else pending.push(msg);
    },

    setConnection: (send) => {
      connection = send;
      set({ connected: Boolean(send) });
      if (send) {
        for (const msg of pending) send(msg);
        pending = [];
      }
    },

    receive: (event) => {
      const before = get();
      const room = reduce(before.room, event);
      const next: Partial<ClassStore> = { room };
      const me = before.me;
      const meStaff = isStaffRole(room.people[me]?.role ?? "learner");
      const added: Note[] = [];
      const nameOf = (id: string) => room.people[id]?.name ?? "The instructor";

      switch (event.type) {
        case "refused":
          // Gone already (someone else took it off first): nothing to say.
          if (event.reason === "no_such_thing") break;
          // One toast per reason, however many refusals come at once.
          toast.error(REFUSAL_WORDS[event.reason], { id: event.reason });
          break;
        case "op": {
          next.changes = before.changes + 1;
          const kind = MADE_KIND[event.op.type];
          if (kind && event.by === me && event.id) {
            next.made = [...before.made, { kind, id: event.id }].slice(-50);
          }
          // What was picked is gone (taken off, cleared, the board reset).
          if (
            before.selected &&
            !room.board.pieces.some((p) => p.id === before.selected)
          ) {
            next.selected = null;
          }
          break;
        }
        case "react": {
          const name = room.people[event.by]?.name ?? "Someone";
          const reaction: FloatingReaction = {
            id: event.id,
            emoji: event.emoji,
            name,
            lane: Math.random(),
          };
          // At most twelve float at once; the oldest goes.
          next.reactions = [...before.reactions, reaction].slice(-12);
          setTimeout(
            () =>
              set((s) => ({
                reactions: s.reactions.filter((r) => r.id !== event.id),
              })),
            REACTION_MS,
          );
          break;
        }
        case "finished": {
          // Every screen hears who made it: the class sees a drive through.
          const name =
            event.by === me
              ? null
              : (room.people[event.by]?.name.split(" ")[0] ?? "The driver");
          toast.success(
            name
              ? `${name} made it to the finish`
              : "You made it to the finish!",
            { id: `finished:${event.by}` },
          );
          break;
        }
        case "poll.mine":
          next.myAnswer = { pollId: event.pollId, answer: event.answer };
          break;
        case "poll": {
          if (event.poll?.id !== before.myAnswer?.pollId) next.myAnswer = null;
          const poll = event.poll;
          const was = before.room.poll;
          if (
            poll?.state === "revealed" &&
            poll.correct !== null &&
            !(was?.id === poll.id && was.state === "revealed")
          ) {
            const answer = poll.options[poll.correct];
            if (answer) {
              added.push(note("answer", `${poll.question} ${answer}.`, null));
            }
          }
          break;
        }
        case "control": {
          const was = before.room.control.holder;
          const now = event.control.holder;
          if (now && now !== was) {
            const name = room.people[now]?.name;
            if (name && !before.drivers.includes(name)) {
              next.drivers = [...before.drivers, name];
            }
          }
          if (now === me && was !== me) {
            const task = room.exercise?.name;
            toast.success(
              task
                ? `The wheel is yours: ${task}`
                : "The wheel is yours. Drive with the stick or the arrow keys.",
              task
                ? {
                    description:
                      "From the green start to the chequered finish. Drive with the stick or the arrow keys.",
                  }
                : undefined,
            );
            next.localCar = event.control.from ?? room.board.start;
            next.follow = "car";
          } else if (was === me && now !== me) {
            toast("Your turn is over. Thank you!");
            next.localCar = null;
            next.follow = isStaffRole(room.people[me]?.role ?? "learner")
              ? "free"
              : "instructor";
          }
          // Someone else has the wheel: the host's own drive stops.
          if (now) next.hostDriving = false;
          break;
        }
        case "people": {
          const mine = event.people.find((p) => p.id === me);
          const old = before.room.people[me];
          if (mine && old && !isStaffRole(mine.role)) {
            if (mine.perms.speak && !old.perms.speak) {
              toast.success(
                "You may speak. Open your microphone when you are ready.",
              );
            }
            if (mine.perms.draw && !old.perms.draw) {
              toast.success(
                "You can point and draw on the board now. The class sees your pointer.",
              );
            }
            if (mine.perms.board && !old.perms.board) {
              toast.success("You can move things on the board now.");
            }
            if (old.mic && !mine.mic && room.control.holder !== me) {
              toast("Your microphone was turned off.");
            }
            if (old.perms.draw && !mine.perms.draw) {
              toast("The instructor stopped drawing on the board for now.");
            }
            if (old.perms.board && !mine.perms.board) {
              toast(
                "The instructor stopped moving things on the board for now.",
              );
            }
            // A tool this person may no longer use goes back to Move.
            if (!mayUse(before.tool, false, mine.perms)) {
              next.tool = "move";
              next.selected = null;
            } else if (!mine.perms.board) {
              next.selected = null;
            }
          }
          break;
        }
        case "bye":
          next.bye = event.reason;
          break;
        case "cursor": {
          const said = event.cursor?.say ?? null;
          if (said && event.id !== me && lastSaid.get(event.id) !== said) {
            added.push(note("say", said, nameOf(event.id)));
          }
          if (said) lastSaid.set(event.id, said);
          else lastSaid.delete(event.id);
          break;
        }
        case "ping": {
          const ping = event.ping;
          next.livePings = [
            ...before.livePings.filter((p) => p.ping.id !== ping.id),
            { ping, seen: performance.now() },
          ].slice(-8);
          setTimeout(
            () =>
              set((s) => ({
                livePings: s.livePings.filter((p) => p.ping.id !== ping.id),
              })),
            PING_MS,
          );
          if (ping.label && ping.by !== me) {
            added.push(note("ping", ping.label, nameOf(ping.by)));
          }
          break;
        }
        case "presenter": {
          if (meStaff) break;
          if (event.id) {
            next.follow = room.control.holder === me ? "car" : "instructor";
            toast(
              `${nameOf(event.id)} is presenting. Your view follows theirs.`,
              { id: "presenting" },
            );
          } else if (before.room.presenter) {
            toast("You can move the board yourself again.", {
              id: "presenting",
            });
          }
          break;
        }
        case "topic": {
          const t = event.topic;
          if (t) {
            const step = t.step && t.of ? `Step ${t.step} of ${t.of}` : null;
            added.push(note("topic", t.title, null, step));
          }
          break;
        }

        case "welcome":
          next.me = event.me;
          break;
        default:
          break;
      }
      if (before.chatShown) next.chatRead = room.chat.length;
      if (added.length) {
        next.notes = [...before.notes, ...added].slice(-NOTES_KEPT);
      }
      set(next);
    },

    setTool: (tool) => set({ tool, selected: null, group: [] }),
    setPiece: (piece) => set({ piece }),
    setDragging: (dragging) => set({ dragging }),
    setInk: (ink) => set({ ink }),
    setWidth: (width) => set({ width }),
    setPieceColour: (pieceColour) => set({ pieceColour }),
    undo: () => {
      const s = get();
      const board = s.room.board;
      const there = (m: Made) =>
        m.kind === "ink"
          ? board.ink.some((x) => x.id === m.id)
          : m.kind === "piece"
            ? board.pieces.some((x) => x.id === m.id && !x.locked)
            : board.labels.some((x) => x.id === m.id);
      const made = s.made.filter(there);
      const last = made.pop();
      set({ made });
      if (!last) {
        toast("Nothing of yours to take back.", { id: "undo" });
        return;
      }
      const type =
        last.kind === "ink"
          ? "ink.remove"
          : last.kind === "piece"
            ? "piece.remove"
            : "label.remove";
      s.send({
        type: "op",
        clientOpId: crypto.randomUUID(),
        op: { type, id: last.id },
      });
    },
    setFollow: (follow) => set({ follow }),
    setChase: (chase) => set({ chase }),
    openPanel: (panel) =>
      set((s) => ({
        panel,
        sheetOpen: true,
        chatRead: panel === "chat" ? s.room.chat.length : s.chatRead,
      })),
    setPanel: (panel) =>
      set((s) => ({
        panel,
        chatRead: panel === "chat" ? s.room.chat.length : s.chatRead,
      })),
    setSheetOpen: (sheetOpen) => set({ sheetOpen }),
    setChatShown: (chatShown) =>
      set((s) => ({
        chatShown,
        chatRead: chatShown ? s.room.chat.length : s.chatRead,
      })),
    setHostDriving: (hostDriving) =>
      set((s) => ({
        hostDriving,
        localCar: hostDriving ? (s.room.car ?? s.room.board.start) : null,
        follow: hostDriving ? "car" : "free",
      })),
    setLocalCar: (localCar) => set({ localCar }),
    setShoved: (shoved) => set({ shoved }),
    setPieceModel: (pieceModel) => set({ pieceModel }),
    select: (selected) => set({ selected, group: [] }),
    setGroup: (ids) =>
      set(
        ids.length > 1
          ? { group: ids, selected: null }
          : { group: [], selected: ids[0] ?? null },
      ),
    setLooking: (looking) => set({ looking }),
    markOrder: (at) =>
      set((s) => ({ order: { ...at, n: (s.order?.n ?? 0) + 1 } })),
    setHovered: (hovered) => {
      if (get().hovered !== hovered) set({ hovered });
    },
    setSound: (sound) => set({ sound }),
    setDataSaver: (dataSaver) => set({ dataSaver }),
    setCamOn: (camOn) => set({ camOn }),
    requestView: (request) =>
      set((s) => ({ view: { n: (s.view?.n ?? 0) + 1, request } })),
    setSaying: (saying) => set({ saying }),
    setAway: (away) => {
      const s = get();
      if (away === Boolean(s.awaySince)) return;
      s.send({ type: "presence", away });
      if (away) {
        set({ awaySince: { at: Date.now(), changes: s.changes } });
        return;
      }
      const since = s.awaySince!;
      const ms = Date.now() - since.at;
      const notes = s.notes.filter((n) => n.at >= since.at);
      const changes = s.changes - since.changes;
      const worth =
        s.room.status === "live" &&
        !isStaffRole(s.room.people[s.me]?.role ?? "learner") &&
        ms >= CATCH_UP_AFTER &&
        (notes.length > 0 || changes > 0);
      set({
        awaySince: null,
        catchUp: worth
          ? { seconds: Math.round(ms / 1000), notes: notes.slice(-4), changes }
          : s.catchUp,
      });
    },
    dismissCatchUp: () => set({ catchUp: null }),
  }));
}

export const ClassContext = createContext<StoreApi<ClassStore> | null>(null);

/** Read one slice of the class; the component redraws when it changes. */
export function useClass<T>(selector: (s: ClassStore) => T): T {
  const store = useContext(ClassContext);
  if (!store) throw new Error("useClass outside a class");
  return useStore(store, selector);
}

/** The store itself, for handlers that read without redrawing. */
export function useClassStore(): StoreApi<ClassStore> {
  const store = useContext(ClassContext);
  if (!store) throw new Error("useClassStore outside a class");
  return store;
}

/** This person, as the class knows them. */
export function useMe() {
  return useClass((s) => s.room.people[s.me] ?? null);
}

/** Whether this person drives now (given the wheel, or a host driving). */
export function useDriving(): boolean {
  return useClass(
    (s) =>
      s.room.control.holder === s.me ||
      (s.hostDriving && s.room.control.holder === null),
  );
}
