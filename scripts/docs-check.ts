/**
 * Keeps the docs true to the repo (`npm run docs:check`, also part of
 * `npm run check` and CI's static job), as thinkrush's `docs:check` does.
 * For every Markdown file under `docs/`, plus the README of the seed, the
 * schema and every app and package, it fails when:
 *
 *   - a backticked repo path (`app/...`, `supabase/...`, `seed/...`,
 *     `apps/...`, `packages/...`) no longer exists. The repo is a
 *     workspace: a path is the repository's (`supabase/`, `docs/`,
 *     `apps/live/...`) or else the web app's, so the docs keep writing the
 *     web app's files as `app/...`, `public/...`, `seed/...` (they live
 *     under `apps/web/`). A path also counts when the same path with
 *     `.example` appended exists, so a git-ignored local file such as
 *     `.env` passes through its checked-in example. Paths with `*`, `<`,
 *     `>` or `{` are patterns, not files, and are skipped;
 *   - a relative link does not resolve;
 *   - it contains an em dash (U+2014), which reads as machine-written.
 *
 * Fenced code blocks are not checked: they show commands and examples.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = process.cwd();
/** Where a path that is not the repository's is looked for: the web app. */
const WEB = join(ROOT, "apps/web");
const PATH_ROOTS =
  /`((?:app|apps|packages|supabase|docs|scripts|seed|e2e|test|public|\.github)\/[^`\s]+)`/g;

function readmes(): string[] {
  const inside = (dir: string) =>
    readdirSync(join(ROOT, dir))
      .map((name) => join(dir, name, "README.md"))
      .filter((path) => existsSync(join(ROOT, path)));
  return [
    "apps/web/seed/README.md",
    "supabase/schemas/README.md",
    ...inside("apps"),
    ...inside("packages"),
  ];
}

function exists(ref: string): boolean {
  return [ROOT, WEB].some(
    (base) =>
      existsSync(join(base, ref)) || existsSync(join(base, `${ref}.example`)),
  );
}

function markdownUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return markdownUnder(path);
    return name.endsWith(".md") ? [path] : [];
  });
}

/** What is wrong with one doc, as messages. */
export function problemsIn(path: string, text: string): string[] {
  const problems: string[] = [];
  const prose = text.replace(/```[\s\S]*?```/g, "");
  for (const m of prose.matchAll(PATH_ROOTS)) {
    const ref = (m[1] ?? "").replace(/[:#].*$/, "").replace(/[.,)]+$/, "");
    if (/[*<>{]/.test(ref)) continue;
    if (!exists(ref)) {
      problems.push(`missing path \`${ref}\``);
    }
  }
  for (const m of prose.matchAll(/\]\((?!https?:|mailto:|#)([^)\s]+)\)/g)) {
    const target = (m[1] ?? "").split("#")[0] ?? "";
    if (target && !existsSync(resolve(dirname(join(ROOT, path)), target))) {
      problems.push(`broken link (${m[1]})`);
    }
  }
  if (text.includes("—")) problems.push("contains an em dash (U+2014)");
  return problems;
}

function main() {
  const docs = [...markdownUnder("docs"), ...readmes()];
  const problems = docs.flatMap((path) =>
    problemsIn(path, readFileSync(join(ROOT, path), "utf8")).map(
      (p) => `${relative(ROOT, join(ROOT, path))}: ${p}`,
    ),
  );
  if (problems.length > 0) {
    console.error("docs check found problems:\n");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`docs check passed (${docs.length} files)`);
}

main();
