/**
 * Keeps the docs true to the repo (`npm run docs:check`, also part of
 * `npm run check` and CI's static job), as thinkrush's `docs:check` does.
 * For every Markdown file under `docs/`, plus `seed/README.md` and
 * `supabase/schemas/README.md`, it fails when:
 *
 *   - a backticked repo path (`app/...`, `supabase/...`, `seed/...`, ...)
 *     no longer exists. A path also counts when the same path with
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
const EXTRA = ["seed/README.md", "supabase/schemas/README.md"];
const PATH_ROOTS =
  /`((?:app|supabase|docs|scripts|seed|e2e|test|public|\.github)\/[^`\s]+)`/g;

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
    if (
      !existsSync(join(ROOT, ref)) &&
      !existsSync(join(ROOT, `${ref}.example`))
    ) {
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
  const docs = [...markdownUnder("docs"), ...EXTRA];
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
