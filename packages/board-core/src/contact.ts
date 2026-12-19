/**
 * What the learner's car touched in a physics step, as the referees read it
 * (`road-rules.ts`): another car, a car turned over to close a way, a kerb,
 * the central reserve, the island, or the frame at a road's end. The board's
 * physics (`packages/board-3d/src/physics.ts`, both apps) tags its bodies with
 * these; the referees need nothing else from it, so they run anywhere (the
 * browser, a test, a Worker).
 */
export type Contact = "car" | "block" | "kerb" | "reserve" | "island" | "end";
