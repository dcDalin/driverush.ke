/**
 * How a lesson's MDX becomes blocks. Build-time only (the MDX plugin and
 * `npm run lessons:check` call it; the app never does), so it may use Node.
 *
 * A lesson file is its blocks, top to bottom:
 *
 * - Plain Markdown between blocks is a reading block: a run of it becomes one
 *   `<Read>`, and a `---` line splits two reads.
 * - Every other top-level element is a block from `BLOCK_TYPES`, and needs an
 *   `id` (what progress is saved under, so it never changes once shipped).
 * - Parts a block reads (`<Option>`, `<Card>`, ...) are lifted out of the
 *   paragraph Markdown wraps them in, so an option is not a `<p>` in a button.
 * - Each block is wrapped in `<LessonBlock id>`, which the player uses to show
 *   one block at a time.
 */
import { createHash } from "node:crypto";

import type { Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import type {
  MdxJsxAttribute,
  MdxJsxFlowElement,
  MdxJsxTextElement,
} from "mdast-util-mdx-jsx";

import {
  BLOCK_PARTS,
  BLOCK_TYPES,
  type BlockInfo,
  type BlockType,
  INLINE_TAGS,
  isBlockName,
} from "./block-types";

type JsxElement = MdxJsxFlowElement | MdxJsxTextElement;

/** A JSX attribute's value: a string, `true` for a bare name, an expression's source. */
export function attrValue(
  node: JsxElement,
  name: string,
): string | true | undefined {
  const found = node.attributes.find(
    (a): a is MdxJsxAttribute =>
      a.type === "mdxJsxAttribute" && a.name === name,
  );
  if (!found) return undefined;
  if (found.value === null || found.value === undefined) return true;
  return typeof found.value === "string" ? found.value : found.value.value;
}

function setAttr(node: JsxElement, name: string, value: string) {
  node.attributes = node.attributes.filter(
    (a) => !(a.type === "mdxJsxAttribute" && a.name === name),
  );
  node.attributes.push({ type: "mdxJsxAttribute", name, value });
}

const isJsx = (node: { type: string }): node is JsxElement =>
  node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";

/** Text inside a node, for word counts and checks. */
export function textOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { value?: unknown; children?: unknown[] };
  if (typeof n.value === "string") return n.value;
  return (n.children ?? []).map(textOf).join(" ");
}

function hashOf(source: string, nodes: readonly RootContent[]): string {
  const first = nodes[0]?.position?.start.offset;
  const last = nodes.at(-1)?.position?.end.offset;
  const slice =
    first !== undefined && last !== undefined
      ? source.slice(first, last)
      : JSON.stringify(nodes);
  return createHash("sha256")
    .update(slice.trim().replace(/\s+/g, " "))
    .digest("hex")
    .slice(0, 12);
}

/** Callouts (`kit/callouts.tsx`): boxes, so never inside a paragraph. */
const CALLOUTS: ReadonlySet<string> = new Set(["Rule", "Tip", "Careful"]);

/**
 * Lifts a block's parts out of paragraphs: `Pick one <Option>a</Option>`
 * becomes a paragraph "Pick one" and a flow `<Option>`. Callouts too, in
 * any block or reading: a box written on the line under some words would
 * otherwise sit inside their paragraph (a box in a <p>).
 */
function liftParts(block: MdxJsxFlowElement) {
  const out: MdxJsxFlowElement["children"] = [];
  for (const child of block.children) {
    if (child.type !== "paragraph") {
      out.push(child);
      continue;
    }
    let run: PhrasingContent[] = [];
    const flush = () => {
      if (run.some((n) => textOf(n).trim() !== "" || isJsx(n))) {
        out.push({ type: "paragraph", children: trimRun(run) } as Paragraph);
      }
      run = [];
    };
    for (const node of child.children) {
      if (
        node.type === "mdxJsxTextElement" &&
        (BLOCK_PARTS.has(node.name ?? "") || CALLOUTS.has(node.name ?? ""))
      ) {
        flush();
        out.push({
          ...node,
          type: "mdxJsxFlowElement",
          children: node.children as MdxJsxFlowElement["children"],
        });
      } else {
        run.push(node);
      }
    }
    flush();
  }
  block.children = out;
}

/** Drops the newlines left at the edges of a run of text. */
function trimRun(run: PhrasingContent[]): PhrasingContent[] {
  const copy = [...run];
  const first = copy[0];
  if (first?.type === "text")
    copy[0] = { ...first, value: first.value.trimStart() };
  const lastIndex = copy.length - 1;
  const last = copy[lastIndex];
  if (last?.type === "text")
    copy[lastIndex] = { ...last, value: last.value.trimEnd() };
  return copy;
}

function wrap(id: string, block: MdxJsxFlowElement): MdxJsxFlowElement {
  return {
    type: "mdxJsxFlowElement",
    name: "LessonBlock",
    attributes: [{ type: "mdxJsxAttribute", name: "id", value: id }],
    children: [block],
  };
}

/**
 * A block written on one line (`<TrueFalse ...>text</TrueFalse>`) is parsed
 * as a paragraph holding it; treat it as the block it is.
 */
function asBlock(node: RootContent): RootContent {
  if (node.type !== "paragraph") return node;
  const meaningful = node.children.filter(
    (c) => !(c.type === "text" && c.value.trim() === ""),
  );
  const only = meaningful[0];
  if (
    meaningful.length === 1 &&
    only?.type === "mdxJsxTextElement" &&
    isBlockName(only.name ?? "")
  ) {
    return {
      ...only,
      type: "mdxJsxFlowElement",
      children: only.children as MdxJsxFlowElement["children"],
    };
  }
  return node;
}

/** Markdown that may sit at the top level, gathered into reads. */
const READ_NODES = new Set([
  "paragraph",
  "heading",
  "list",
  "blockquote",
  "table",
  "code",
]);

/** The skills a block names: `skills="stop-sign give-way-sign"`. */
export function skillsOf(element: JsxElement): string[] {
  const value = attrValue(element, "skills");
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}

/** Modes in which a scored block only explores: a guess, a sandbox. */
const EXPLORING_MODES = new Set(["explore", "conditions", "driver", "watch"]);

function unscored(element: MdxJsxFlowElement): boolean {
  const mode = attrValue(element, "mode");
  return (
    attrValue(element, "predict") !== undefined ||
    (typeof mode === "string" && EXPLORING_MODES.has(mode))
  );
}

export type ShapedLesson = {
  blocks: BlockInfo[];
  problems: string[];
  /** The block elements (unwrapped), in order, for checks. */
  elements: MdxJsxFlowElement[];
};

/**
 * Turns the lesson's tree into blocks, in place, and returns its manifest.
 * Problems are things the author must fix; the tree is still usable.
 */
export function shapeLesson(tree: Root, source: string): ShapedLesson {
  const blocks: BlockInfo[] = [];
  const elements: MdxJsxFlowElement[] = [];
  const problems: string[] = [];
  const kept: RootContent[] = [];
  let reading: RootContent[] = [];
  let reads = 0;

  const addBlock = (
    element: MdxJsxFlowElement,
    id: string,
    source_: readonly RootContent[],
  ) => {
    const name = element.name ?? "";
    if (!isBlockName(name)) return;
    const type = BLOCK_TYPES[name];
    const weightAttr = attrValue(element, "weight");
    const weight =
      typeof weightAttr === "string" ? Number(weightAttr) : type.weight;
    if (!Number.isInteger(weight) || weight < 1 || weight > 10) {
      problems.push(`${id}: weight must be a whole number from 1 to 10`);
    }
    if (blocks.some((b) => b.id === id)) {
      problems.push(`${id}: two blocks have this id`);
    }
    blocks.push({
      id,
      type: name,
      scored: type.scored && !unscored(element),
      weight: Number.isInteger(weight) ? weight : type.weight,
      hash: hashOf(source, source_),
      skills: skillsOf(element),
    });
    elements.push(element);
    kept.push(wrap(id, element));
  };

  const flushRead = () => {
    if (reading.length === 0) return;
    const id = `read-${++reads}`;
    const element: MdxJsxFlowElement = {
      type: "mdxJsxFlowElement",
      name: "Read",
      attributes: [{ type: "mdxJsxAttribute", name: "id", value: id }],
      children: reading as MdxJsxFlowElement["children"],
    };
    liftParts(element);
    addBlock(element, id, reading);
    reading = [];
  };

  for (const raw of tree.children) {
    const node = asBlock(raw);
    if (node.type === "yaml" || node.type === "mdxjsEsm") {
      kept.push(node);
      continue;
    }
    if (node.type === "mdxFlowExpression") continue; // {/* comments */}
    if (node.type === "thematicBreak") {
      flushRead();
      continue;
    }
    if (node.type === "mdxJsxFlowElement") {
      const name = node.name ?? "";
      if (INLINE_TAGS.has(name)) {
        reading.push(node);
        continue;
      }
      flushRead();
      if (!isBlockName(name)) {
        problems.push(
          `<${name}> is not a lesson block (add it to BLOCK_TYPES in block-types.ts)`,
        );
        continue;
      }
      if (name === "Read") {
        problems.push("write a reading block as plain Markdown, not <Read>");
        continue;
      }
      const id = attrValue(node, "id");
      const blockId =
        typeof id === "string" && id.trim() !== ""
          ? id
          : `${name.toLowerCase()}-${blocks.length + 1}`;
      if (typeof id !== "string") {
        problems.push(`<${name}> number ${blocks.length + 1} has no id`);
        setAttr(node, "id", blockId);
      }
      for (const need of (BLOCK_TYPES[name] as BlockType).required ?? []) {
        // A guess before the teaching has nothing to explain yet.
        if (need === "why" && attrValue(node, "predict") !== undefined)
          continue;
        if (attrValue(node, need) === undefined) {
          problems.push(`${blockId}: <${name}> needs ${need}`);
        }
      }
      liftParts(node);
      addBlock(node, blockId, [node]);
      continue;
    }
    if (READ_NODES.has(node.type)) {
      reading.push(node);
      continue;
    }
    problems.push(`a ${node.type} cannot sit in a lesson`);
  }
  flushRead();
  tree.children = kept;
  return { blocks, problems, elements };
}
