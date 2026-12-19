import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import { MockClass } from "./mock-class";
import { createClassStore } from "./store";

const me = {
  id: "me",
  name: "Brian",
  role: "learner" as const,
  perms: { speak: false, draw: false, board: false },
  hand: null,
  asked: null,
  mic: false,
  camera: false,
  connected: true,
  joinedAt: 0,
};

/** A learner's store joined to a mock class with an instructor. */
function joined() {
  vi.useFakeTimers();
  const store = createClassStore({
    me: "me",
    staff: false,
    dataSaver: false,
    camOn: false,
  });
  const room = new MockClass();
  room.startAsLearner(me, store.getState().receive, "Mr Kamau");
  store.getState().setConnection((msg) => room.handle("me", msg));
  return { store, room };
}

describe("a learner's class store", () => {
  it("gets the whole class on joining, and keeps in step", () => {
    const { store, room } = joined();
    expect(store.getState().room.people.host?.name).toBe("Mr Kamau");
    vi.advanceTimersByTime(4000);
    expect(store.getState().room.status).toBe("live");
    expect(store.getState().room.board.pieces.length).toBeGreaterThan(0);
    expect(store.getState().room.board).toEqual(room.state.board);
    room.close();
    vi.useRealTimers();
  });

  it("asks to drive, is given the wheel and follows the car", () => {
    const { store, room } = joined();
    vi.advanceTimersByTime(4000);
    store.getState().send({ type: "control.ask" });
    vi.advanceTimersByTime(4100);
    const s = store.getState();
    expect(s.room.control.holder).toBe("me");
    expect(s.follow).toBe("car");
    expect(s.localCar).not.toBeNull();
    expect(s.drivers).toContain("Brian");
    store.getState().send({ type: "control.release" });
    expect(store.getState().follow).toBe("instructor");
    room.close();
    vi.useRealTimers();
  });

  it("counts unread chat until the chat is shown", () => {
    const { store, room } = joined();
    vi.advanceTimersByTime(5000);
    const s = store.getState();
    expect(s.room.chat.length - s.chatRead).toBeGreaterThan(0);
    s.setChatShown(true);
    expect(store.getState().chatRead).toBe(store.getState().room.chat.length);
    room.close();
    vi.useRealTimers();
  });

  it("sees a poll's counts only once it is shown", () => {
    const { store, room } = joined();
    vi.advanceTimersByTime(16_000);
    const poll = store.getState().room.poll;
    expect(poll?.state).toBe("open");
    store.getState().send({ type: "poll.answer", pollId: poll!.id, answer: 1 });
    vi.advanceTimersByTime(10_000);
    expect(store.getState().room.poll?.counts.every((n) => n === 0)).toBe(true);
    expect(store.getState().myAnswer?.answer).toBe(1);
    vi.advanceTimersByTime(8000);
    expect(store.getState().room.poll?.state).toBe("revealed");
    expect(store.getState().room.poll?.counts[1]).toBeGreaterThan(0);
    room.close();
    vi.useRealTimers();
  });
});

describe("the board tools in the store", () => {
  it("Undo takes back this person's last thing still on the board", () => {
    const { store, room } = joined();
    vi.advanceTimersByTime(4000);
    // Brian may draw: the instructor lets everyone.
    room.handle("host", {
      type: "permit",
      userId: "all",
      draw: true,
      board: true,
    });
    const add = (x: number) =>
      store.getState().send({
        type: "op",
        clientOpId: "c",
        op: {
          type: "piece.add",
          kind: "cone",
          colour: "plain",
          pose: { x, z: 30, heading: 0 }, // a lane: pieces go on the road
        },
      });
    add(6);
    add(8);
    const mine = () =>
      store.getState().room.board.pieces.filter((p) => p.by === "me");
    expect(mine()).toHaveLength(2);
    store.getState().undo();
    expect(mine().map((p) => p.pose.x)).toEqual([6]);
    store.getState().undo();
    expect(mine()).toHaveLength(0);
    room.close();
    vi.useRealTimers();
  });

  it("a tool goes back to Move when its permission is taken away", () => {
    const { store, room } = joined();
    vi.advanceTimersByTime(4000);
    room.handle("host", { type: "permit", userId: "me", draw: true });
    store.getState().setTool("pen");
    room.handle("host", { type: "permit", userId: "me", draw: false });
    expect(store.getState().tool).toBe("move");
    room.close();
    vi.useRealTimers();
  });

  it("a driver who leaves hands the wheel back for everyone", () => {
    const { store, room } = joined();
    vi.advanceTimersByTime(4000);
    store.getState().send({ type: "control.ask" });
    vi.advanceTimersByTime(4100);
    expect(room.state.control.holder).toBe("me");
    room.close();
    expect(room.state.control.holder).toBeNull();
    vi.useRealTimers();
  });
});
