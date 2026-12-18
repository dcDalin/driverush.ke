/**
 * What a push changes, for the pre-push hook (`scripts/prepush.ts`; owner,
 * 2026-12-18): a push of docs only runs the docs' own checks, not the
 * minutes of suites and journeys meant for code.
 *
 * Docs only means every file the push changes is under `docs/` or is a
 * Markdown file (`.md`, never `.mdx`: lessons and help guides are code the
 * site builds). No code reads a `.md` file. Anything unsure is not docs
 * only: no files known (no `origin/main`, or nothing to compare), or any
 * other file.
 */

/** Files that are only docs. */
const DOCS: readonly RegExp[] = [/^docs\//, /\.md$/];

export function isDocsOnly(files: readonly string[]): boolean {
  return (
    files.length > 0 &&
    files.every((file) => DOCS.some((pattern) => pattern.test(file)))
  );
}
