/**
 * The MDX plugin for lessons (`vite.config.ts`). For a file under
 * `app/content/` it shapes the tree into blocks (`lesson-blocks.ts`) and adds
 * `export const blocks = [...]`, the lesson's manifest, which the player
 * reads for the progress bar before any block has rendered. A lesson with a
 * problem fails the build, so a broken lesson never ships; the same problems
 * come out of `npm run lessons:check` with every one listed.
 *
 * Other MDX (guides, blog posts) passes through untouched.
 */
import { valueToEstree } from "estree-util-value-to-estree";
import type { Root } from "mdast";
import type { VFile } from "vfile";

import { shapeLesson } from "./lesson-blocks";

export function isLessonFile(path: string | undefined): boolean {
  return Boolean(
    path && /[/\\]app[/\\]content[/\\]/.test(path) && path.endsWith(".mdx"),
  );
}

export default function remarkLessonBlocks() {
  return (tree: Root, file: VFile) => {
    if (!isLessonFile(file.path)) return;
    const { blocks, problems } = shapeLesson(tree, String(file.value));
    if (problems.length > 0) {
      file.fail(`Lesson problems:\n- ${problems.join("\n- ")}`);
    }
    // Every tag the lesson writes, inline ones and those inside attributes
    // (`art={<SignArt />}`) included: the player fetches the code of just
    // these before the lesson opens (`lazy-blocks.tsx`).
    const uses = [
      ...new Set(
        [...String(file.value).matchAll(/<([A-Z][A-Za-z]*)/g)].map(
          (m) => m[1] ?? "",
        ),
      ),
    ].sort();
    tree.children.push({
      type: "mdxjsEsm",
      value: "",
      data: {
        estree: {
          type: "Program",
          sourceType: "module",
          body: [
            {
              type: "ExportNamedDeclaration",
              specifiers: [],
              attributes: [],
              source: null,
              declaration: {
                type: "VariableDeclaration",
                kind: "const",
                declarations: [
                  {
                    type: "VariableDeclarator",
                    id: { type: "Identifier", name: "blocks" },
                    init: valueToEstree(blocks),
                  },
                  {
                    type: "VariableDeclarator",
                    id: { type: "Identifier", name: "uses" },
                    init: valueToEstree(uses),
                  },
                ],
              },
            },
          ],
        },
      },
    });
  };
}
