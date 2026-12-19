/**
 * The two pictures the board draws: `high` (shadows, reflections, the
 * sharpest paint) and `low` (plain materials, for phones that struggle).
 * Which one a screen gets is the app's to decide.
 */
export type BoardTier = "low" | "high";
