/**
 * Theory lessons are built behind a switch: on only when the build says
 * `VITE_THEORY=on`. Off, `/theory` is not found; the authoring preview
 * (`?preview=1`, linked from `/tools/lessons`) works either way.
 */
export function theoryOn(
  env: Record<string, string | boolean | undefined> = import.meta.env,
): boolean {
  return env.VITE_THEORY === "on";
}
