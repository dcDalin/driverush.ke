/**
 * Errors that are not ours (2026-12-11): scripts an app's in-app browser or
 * a browser extension puts into the page throw on their own, and PostHog's
 * exception capture reports them as the site's. Facebook and Instagram's
 * browser on Android is the loud one: its `iabjs://` loggers throw "Error
 * invoking postMessage: Java object is gone" when the app drops its bridge,
 * on every ad click that lands here. Nothing of ours ran and nothing broke.
 *
 * An exception is foreign only when every frame of every error in it comes
 * from such a script. One frame of ours (or none to judge by) and it is
 * reported, so a real bug that passes through an injected script still is.
 */

/** Where injected scripts live: never a page of ours. */
const FOREIGN_SCRIPT =
  /^(?:iabjs|chrome-extension|moz-extension|safari-extension|safari-web-extension):\/\//;

type Frame = { filename?: unknown };
type ExceptionEntry = { stacktrace?: { frames?: unknown } | null };

function framesOf(entry: ExceptionEntry): Frame[] {
  const frames = entry.stacktrace?.frames;
  return Array.isArray(frames) ? (frames as Frame[]) : [];
}

/** True when an `$exception`'s properties hold only injected scripts' frames. */
export function isForeignException(
  properties: Record<string, unknown> | undefined,
): boolean {
  const list = properties?.$exception_list;
  if (!Array.isArray(list) || list.length === 0) return false;
  return (list as ExceptionEntry[]).every((entry) => {
    const frames = framesOf(entry);
    return (
      frames.length > 0 &&
      frames.every(
        (frame) =>
          typeof frame.filename === "string" &&
          FOREIGN_SCRIPT.test(frame.filename),
      )
    );
  });
}
