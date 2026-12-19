/**
 * The board of a live class: one document the class's Durable Object owns
 * (docs/live/realtime-protocol.md, The board state), changed only by ops.
 * Positions are board metres (`@workspace/board-core/full-board`: x east,
 * z south, the roundabout's centre at the origin), so every screen places
 * things the same whatever its size. `applyOp` is the one place a change is
 * checked and made: the mock class in the browser runs it now, the Durable
 * Object later.
 */
import { BOUNDS } from "@workspace/board-core/full-board";
import { z } from "zod";

export const MAX_PIECES = 60;
export const MAX_STROKES = 300;
export const MAX_STROKE_POINTS = 2000;
export const MAX_LABELS = 30;
export const MAX_ROUTE_POINTS = 400;

export const Pose2Schema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
  heading: z.number().finite(),
});
export type Pose2 = z.infer<typeof Pose2Schema>;

export const PointSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
});
export type Point = z.infer<typeof PointSchema>;

export const PIECE_KINDS = [
  "car",
  "flipped-car",
  "broken-down",
  "triangle",
  "cone",
  "pedestrian",
] as const;
export const PieceKindSchema = z.enum(PIECE_KINDS);
export type PieceKind = z.infer<typeof PieceKindSchema>;

export const PieceSchema = z.object({
  id: z.string().min(1).max(16),
  kind: PieceKindSchema,
  /** A fleet colour for a car; the kind's own look for the rest. */
  colour: z.string().max(16),
  pose: Pose2Schema,
  /** Drives can hit it, but nobody can drag it. */
  locked: z.boolean(),
  by: z.string(),
});
export type Piece = z.infer<typeof PieceSchema>;

export const INK_COLOURS = ["rush", "blue", "amber", "green", "ink"] as const;
export const InkColourSchema = z.enum(INK_COLOURS);
export type InkColour = z.infer<typeof InkColourSchema>;

export const StrokeSchema = z.object({
  id: z.string().min(1).max(16),
  by: z.string(),
  colour: InkColourSchema,
  width: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** Pairs of board coordinates, x then z, rounded to 5 cm. */
  points: z.array(z.number().finite()).max(MAX_STROKE_POINTS * 2),
  /** Ends in an arrowhead. */
  arrow: z.boolean(),
});
export type Stroke = z.infer<typeof StrokeSchema>;

export const LabelSchema = z.object({
  id: z.string().min(1).max(16),
  x: z.number().finite(),
  z: z.number().finite(),
  text: z.string().min(1).max(40),
  by: z.string(),
});
export type Label = z.infer<typeof LabelSchema>;

export const TIME_SCALES = [1, 0.5, 0.25] as const;
export const WorldSchema = z.object({
  paused: z.boolean(),
  timeScale: z.union([z.literal(1), z.literal(0.5), z.literal(0.25)]),
  /** Faults are called for the whole class. */
  referee: z.boolean(),
});
export type World = z.infer<typeof WorldSchema>;

export const FocusSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
  /** How close everyone's camera goes: the width of board shown, metres. */
  span: z.number().min(10).max(260),
  at: z.number(),
});
export type Focus = z.infer<typeof FocusSchema>;

export const BoardStateSchema = z.object({
  v: z.literal(1),
  pieces: z.array(PieceSchema).max(MAX_PIECES),
  start: Pose2Schema.nullable(),
  finish: PointSchema.nullable(),
  ink: z.array(StrokeSchema).max(MAX_STROKES),
  labels: z.array(LabelSchema).max(MAX_LABELS),
  world: WorldSchema,
  focus: FocusSchema.nullable(),
});
export type BoardState = z.infer<typeof BoardStateSchema>;

export function emptyBoard(): BoardState {
  return {
    v: 1,
    pieces: [],
    start: null,
    finish: null,
    ink: [],
    labels: [],
    world: { paused: false, timeScale: 1, referee: true },
    focus: null,
  };
}

export const OpSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("piece.add"),
    kind: PieceKindSchema,
    colour: z.string().max(16),
    pose: Pose2Schema,
  }),
  z.object({
    type: z.literal("piece.move"),
    id: z.string(),
    pose: Pose2Schema,
  }),
  z.object({ type: z.literal("piece.remove"), id: z.string() }),
  z.object({
    type: z.literal("piece.lock"),
    id: z.string(),
    locked: z.boolean(),
  }),
  z.object({ type: z.literal("start.set"), pose: Pose2Schema.nullable() }),
  z.object({ type: z.literal("finish.set"), point: PointSchema.nullable() }),
  z.object({
    type: z.literal("ink.add"),
    stroke: StrokeSchema.omit({ id: true, by: true }),
  }),
  z.object({ type: z.literal("ink.remove"), id: z.string() }),
  z.object({
    type: z.literal("ink.clear"),
    by: z.string().optional(),
  }),
  z.object({
    type: z.literal("label.add"),
    x: z.number().finite(),
    z: z.number().finite(),
    text: z.string(),
  }),
  z.object({ type: z.literal("label.remove"), id: z.string() }),
  z.object({ type: z.literal("world.set"), world: WorldSchema.partial() }),
  z.object({
    type: z.literal("focus.set"),
    focus: FocusSchema.omit({ at: true }).nullable(),
  }),
  z.object({ type: z.literal("board.reset") }),
]);
export type Op = z.infer<typeof OpSchema>;
export type OpType = Op["type"];

/** Ops only a host or co-host may send; the rest need the board permission. */
export const HOST_OPS: ReadonlySet<OpType> = new Set<OpType>([
  "piece.lock",
  "ink.clear",
  "world.set",
  "focus.set",
  "board.reset",
]);
/** Ops the draw permission allows (ink of one's own). */
export const DRAW_OPS: ReadonlySet<OpType> = new Set<OpType>([
  "ink.add",
  "ink.remove",
]);

export type OpRefusal =
  | "not_allowed"
  | "no_such_thing"
  | "locked"
  | "off_the_board"
  | "too_many"
  | "bad_text";

export type Applied =
  { ok: true; board: BoardState } | { ok: false; reason: OpRefusal };

export function onBoard(x: number, zz: number, margin = 0): boolean {
  return (
    x >= BOUNDS.x0 - margin &&
    x <= BOUNDS.x1 + margin &&
    zz >= BOUNDS.z0 - margin &&
    zz <= BOUNDS.z1 + margin
  );
}

/** A board coordinate to 5 cm, as ink is sent. */
export const to5cm = (v: number) => Math.round(v * 20) / 20;

const LINK = /(https?:\/\/|www\.|\.[a-z]{2,}\/)/i;

/**
 * Apply one op from `by` (already checked as allowed to send it). Pure: the
 * board passed in is never changed; ids come from `nextId`.
 */
export function applyOp(
  board: BoardState,
  op: Op,
  by: string,
  nextId: () => string,
  now = Date.now(),
): Applied {
  const refuse = (reason: OpRefusal): Applied => ({ ok: false, reason });
  const done = (next: Partial<BoardState>): Applied => ({
    ok: true,
    board: { ...board, ...next },
  });
  const piece = (id: string) => board.pieces.find((p) => p.id === id);
  switch (op.type) {
    case "piece.add":
      if (board.pieces.length >= MAX_PIECES) return refuse("too_many");
      if (!onBoard(op.pose.x, op.pose.z)) return refuse("off_the_board");
      return done({
        pieces: [
          ...board.pieces,
          {
            id: nextId(),
            kind: op.kind,
            colour: op.colour,
            pose: op.pose,
            locked: false,
            by,
          },
        ],
      });
    case "piece.move": {
      const p = piece(op.id);
      if (!p) return refuse("no_such_thing");
      if (p.locked) return refuse("locked");
      if (!onBoard(op.pose.x, op.pose.z)) return refuse("off_the_board");
      return done({
        pieces: board.pieces.map((q) =>
          q.id === op.id ? { ...q, pose: op.pose } : q,
        ),
      });
    }
    case "piece.remove":
      if (!piece(op.id)) return refuse("no_such_thing");
      return done({ pieces: board.pieces.filter((q) => q.id !== op.id) });
    case "piece.lock":
      if (!piece(op.id)) return refuse("no_such_thing");
      return done({
        pieces: board.pieces.map((q) =>
          q.id === op.id ? { ...q, locked: op.locked } : q,
        ),
      });
    case "start.set":
      if (op.pose && !onBoard(op.pose.x, op.pose.z)) {
        return refuse("off_the_board");
      }
      return done({ start: op.pose });
    case "finish.set":
      if (op.point && !onBoard(op.point.x, op.point.z)) {
        return refuse("off_the_board");
      }
      return done({ finish: op.point });
    case "ink.add": {
      if (op.stroke.points.length < 4 || op.stroke.points.length % 2) {
        return refuse("bad_text");
      }
      const ink = [
        ...board.ink,
        {
          ...op.stroke,
          points: op.stroke.points.map(to5cm),
          id: nextId(),
          by,
        },
      ];
      // The oldest stroke goes when the board is full of ink.
      return done({ ink: ink.slice(-MAX_STROKES) });
    }
    case "ink.remove":
      if (!board.ink.some((s) => s.id === op.id)) {
        return refuse("no_such_thing");
      }
      return done({ ink: board.ink.filter((s) => s.id !== op.id) });
    case "ink.clear":
      return done({
        ink: op.by ? board.ink.filter((s) => s.by !== op.by) : [],
      });
    case "label.add": {
      const text = op.text.replace(/\s+/g, " ").trim();
      if (!text || text.length > 40 || LINK.test(text)) {
        return refuse("bad_text");
      }
      if (board.labels.length >= MAX_LABELS) return refuse("too_many");
      if (!onBoard(op.x, op.z)) return refuse("off_the_board");
      return done({
        labels: [...board.labels, { id: nextId(), x: op.x, z: op.z, text, by }],
      });
    }
    case "label.remove":
      if (!board.labels.some((l) => l.id === op.id)) {
        return refuse("no_such_thing");
      }
      return done({ labels: board.labels.filter((l) => l.id !== op.id) });
    case "world.set":
      return done({ world: { ...board.world, ...op.world } });
    case "focus.set":
      return done({ focus: op.focus ? { ...op.focus, at: now } : null });
    case "board.reset":
      return done({
        pieces: [],
        start: null,
        finish: null,
        ink: [],
        labels: [],
        focus: null,
      });
  }
}
