/**
 * Whether the driven car touches a piece, when the board's physics did not
 * load (`use-drive.ts` falls back to the car rolling on the flat): both are
 * boxes their real size (`@workspace/live-protocol/footprint`). And what a
 * hit on each kind of piece is called.
 */
import type { Piece, PieceKind } from "@workspace/live-protocol/board";
import {
  type Box,
  boxesTouch,
  pieceSize,
} from "@workspace/live-protocol/footprint";

export { boxesTouch };

/** Hitting one of these is a collision; the rest are obstacles. */
const VEHICLES: readonly PieceKind[] = ["car", "flipped-car", "broken-down"];

/** The first piece the car touches, if any. */
export function touching(car: Box, pieces: readonly Piece[]): Piece | null {
  for (const piece of pieces) {
    if (boxesTouch(car, { ...piece.pose, ...pieceSize(piece) })) return piece;
  }
  return null;
}

/**
 * The fault a contact with this piece is called as (`faultName` says it:
 * "Hitting another car", "Hit a pedestrian", "Hit an obstacle").
 */
export function contactFault(kind: PieceKind): string {
  if (VEHICLES.includes(kind)) return "collision";
  if (kind === "pedestrian") return "hit_a_pedestrian";
  return "hit_an_obstacle";
}
