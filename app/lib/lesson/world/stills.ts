/**
 * The street scenes' still pictures and films, for a phone that cannot
 * draw 3D (`npm run scenes:posters` takes them from `/tools/world`).
 * A moment is `start` (the story's first frame), `freeze` (where a
 * prediction holds), `end` (the story's end) or `end-<outcome>`; a scene
 * with a hazard also has `tap`, the film of the clip a learner taps on.
 */
import { POSTERS } from "./posters.gen";

export type StillMoment = "start" | "freeze" | "end" | `end-${string}`;

export function stillsFor(
  scene: string,
  moment: StillMoment,
  film?: "tap",
): { poster?: string; video?: string } | undefined {
  const shots = (POSTERS as Record<string, Record<string, string>>)[scene];
  if (!shots) return undefined;
  return {
    poster: shots[moment] ?? shots.end ?? shots.start,
    video: film ? shots[film] : undefined,
  };
}
