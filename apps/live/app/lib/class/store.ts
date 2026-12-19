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
  type Reaction,
} from "@workspace/live-protocol/room";
import type { Refusal, ServerEvent } from "@workspace/live-protocol/serve";
import { createContext, useContext } from "react";
import { toast } from "sonner";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

export type Tool =
  | "move"
  | "pen"
  | "arrow"
  | "pointer"
  | "label"
  | "piece"
  | "erase"
  | "start"
  | "finish";

/** How a learner's camera moves: with the instructor's, with the car, or by hand. */
export type Follow = "instructor" | "car" | "free";

export type PanelTab = "people" | "hands" | "queue" | "chat" | "poll" | "board";

export type FloatingReaction = {
  id: string;
  emoji: Reaction;
  name: string;
  /** Across the strip they rise in, 0 to 1. */
  lane: number;
};

export type Bye = "removed" | "banned" | "ended";

/** Something outside the board asks its camera to move. */
export type ViewRequest =
  | { kind: "zoom"; factor: number }
  | { kind: "go"; camera: Camera }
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
  ink: InkColour;
  follow: Follow;
  panel: PanelTab;
  /** The side panel as a sheet (narrow screens) is open. */
  sheetOpen: boolean;
  /** The host drives the car themself (nobody has the wheel). */
  hostDriving: boolean;
  /** This person's own car, every frame, while they drive. */
  localCar: Pose2 | null;
  /** The piece the move tool has picked. */
  selected: string | null;
  /** Sound from the class (the instructor's voice, later). */
  sound: boolean;
  /** No video, to save data. */
  dataSaver: boolean;
  /** The camera as this person set it. */
  camOn: boolean;
  /** The last view request, numbered so the same one twice still counts. */
  view: { n: number; request: ViewRequest } | null;

  send: (msg: ClientMessage) => void;
  receive: (event: ServerEvent) => void;
  setConnection: (send: ((msg: ClientMessage) => void) | null) => void;
  setTool: (tool: Tool) => void;
  setPiece: (piece: PieceKind) => void;
  setInk: (ink: InkColour) => void;
  setFollow: (follow: Follow) => void;
  /** Open the room's sheet (narrow screens) on a tab. */
  openPanel: (panel: PanelTab) => void;
  /** Switch tab, the sheet as it is. */
  setPanel: (panel: PanelTab) => void;
  setSheetOpen: (open: boolean) => void;
  setChatShown: (shown: boolean) => void;
  setHostDriving: (on: boolean) => void;
  setLocalCar: (pose: Pose2 | null) => void;
  select: (id: string | null) => void;
  setSound: (on: boolean) => void;
  setDataSaver: (on: boolean) => void;
  setCamOn: (on: boolean) => void;
  requestView: (request: ViewRequest) => void;
};

/** What a refusal says to the person whose message it was. */
export const REFUSAL_WORDS: Record<Refusal, string> = {
  not_allowed: "You can't do that in this class.",
  no_such_thing: "That is not on the board any more.",
  locked: "That piece is locked. The instructor can unlock it.",
  off_the_board: "That is off the board.",
  too_many: "The board is full. Take something off first.",
  bad_text: "That can't go on the board. Keep it short, with no links.",
  not_live: "The class has not started yet.",
  chat_off: "The chat is closed for now.",
  slow_mode: "Slow chat: one message every 10 seconds.",
  empty: "Write something first.",
  too_many_mics: "Six people are talking already. Try again in a moment.",
  no_poll: "That poll has closed.",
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
    ink: "rush",
    // Staff steer their own camera; learners start on the instructor's.
    follow: init.staff ? "free" : "instructor",
    panel: "people",
    sheetOpen: false,
    hostDriving: false,
    localCar: null,
    selected: null,
    sound: true,
    dataSaver: init.dataSaver,
    camOn: init.camOn,
    view: null,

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

      switch (event.type) {
        case "refused":
          toast.error(REFUSAL_WORDS[event.reason]);
          break;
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
        case "poll.mine":
          next.myAnswer = { pollId: event.pollId, answer: event.answer };
          break;
        case "poll":
          if (event.poll?.id !== before.myAnswer?.pollId) next.myAnswer = null;
          break;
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
            toast.success(
              "The wheel is yours. Drive with the stick or the arrow keys.",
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
              toast.success("You can draw on the board now.");
            }
            if (mine.perms.board && !old.perms.board) {
              toast.success("You can move things on the board now.");
            }
            if (old.mic && !mine.mic && room.control.holder !== me) {
              toast("Your microphone was turned off.");
            }
          }
          break;
        }
        case "bye":
          next.bye = event.reason;
          break;
        case "welcome":
          next.me = event.me;
          break;
        default:
          break;
      }
      if (before.chatShown) next.chatRead = room.chat.length;
      set(next);
    },

    setTool: (tool) => set({ tool, selected: null }),
    setPiece: (piece) => set({ piece, tool: "piece" }),
    setInk: (ink) => set({ ink }),
    setFollow: (follow) => set({ follow }),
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
    select: (selected) => set({ selected }),
    setSound: (sound) => set({ sound }),
    setDataSaver: (dataSaver) => set({ dataSaver }),
    setCamOn: (camOn) => set({ camOn }),
    requestView: (request) =>
      set((s) => ({ view: { n: (s.view?.n ?? 0) + 1, request } })),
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
