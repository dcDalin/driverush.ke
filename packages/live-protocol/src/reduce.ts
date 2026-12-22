/**
 * A screen's copy of the class, kept in step with the events it is sent
 * (`serve.ts` says which). Pure: the live app's store calls it; tests call
 * it beside `serve` to check every screen ends where the class is.
 */
import { applyOp } from "./board";
import { CHAT_KEEP, type ClassState, PINGS_KEPT } from "./room";
import { afterOp, pushPieces, type ServerEvent } from "./serve";

export function reduce(state: ClassState, event: ServerEvent): ClassState {
  switch (event.type) {
    case "welcome":
      return event.state;
    case "op": {
      // Already applied (a repeat after a gap): skip.
      if (event.seq <= state.seq) return state;
      const applied = applyOp(
        state.board,
        event.op,
        event.by,
        () => event.id ?? "",
      );
      return applied.ok
        ? afterOp({ ...state, board: applied.board, seq: event.seq }, event.op)
        : { ...state, seq: event.seq };
    }
    case "people": {
      const people = { ...state.people };
      for (const p of event.people) people[p.id] = p;
      return { ...state, people };
    }
    case "left": {
      const p = state.people[event.id];
      if (!p) return state;
      return {
        ...state,
        people: {
          ...state.people,
          [event.id]: {
            ...p,
            connected: false,
            hand: null,
            asked: null,
            mic: false,
          },
        },
      };
    }
    case "control":
      return { ...state, control: event.control };
    case "chat":
      return {
        ...state,
        chat: [...state.chat, event.message].slice(-CHAT_KEEP),
      };
    case "chat.removed":
      return { ...state, chat: state.chat.filter((m) => m.id !== event.id) };
    case "chat.mode":
      return { ...state, chatMode: event.mode };
    case "poll":
      return { ...state, poll: event.poll };
    case "fault":
      return { ...state, faults: [...state.faults, event.fault].slice(-50) };
    case "status":
      return { ...state, status: event.status, startedAt: event.startedAt };
    case "rules":
      return { ...state, rules: event.rules };
    case "turn.minutes":
      return { ...state, turnMinutes: event.minutes };
    case "recording":
      return { ...state, recording: event.on };
    case "cursor": {
      if (event.cursor) {
        return {
          ...state,
          cursors: { ...state.cursors, [event.id]: event.cursor },
        };
      }
      if (!state.cursors[event.id]) return state;
      const { [event.id]: _gone, ...cursors } = state.cursors;
      return { ...state, cursors };
    }
    case "ping":
      return {
        ...state,
        pings: [...state.pings, event.ping].slice(-PINGS_KEPT),
      };
    case "presenter":
      return { ...state, presenter: event.id };
    case "topic":
      return { ...state, topic: event.topic };
    case "camera":
      return { ...state, camera: event.camera };
    case "views":
      return { ...state, views: event.views };
    case "exercise":
      return { ...state, exercise: event.exercise };
    case "exercises":
      return { ...state, exercises: event.exercises };
    case "pose":
      if (event.epoch !== state.control.epoch) return state;
      return {
        ...state,
        car: event.pose,
        board: event.pushed?.length
          ? pushPieces(state.board, event.pushed)
          : state.board,
      };
    // Said to the screen, not kept: the store handles them.
    case "refused":
    case "finished":
    case "react":
    case "poll.mine":
    case "bye":
      return state;
  }
}
