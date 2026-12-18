/**
 * The lessons' emphasis on screen (`lib/lesson/rich-text.ts`): `<Rich>`
 * sets a question, an answer or a line of feedback with what you must not
 * do in small capitals over a red line, the words that limit in small
 * capitals, a number and its unit on a plate, and an author's marks under
 * a highlighter. It reads the words only (the tree stays as written: a
 * `<Term>`, a sign, an author's own tags are left alone), so the words a
 * screen reader says, and that the tests find, are the same.
 *
 * And the tags an author can use in a lesson:
 *
 *     <No>must not</No>  <Stress>only</Stress>  <Num>30 km/h</Num>
 *     <Plain>not</Plain> (left as it is)   <Btn>Overtake</Btn> (a button's look)
 */
import * as React from "react";

import {
  askStart,
  isAsk,
  type RichPiece,
  richPieces,
} from "~/lib/lesson/rich-text";

import { Peek, Term } from "./term";

export function No({ children }: { children?: React.ReactNode }) {
  return <span className="lt-no">{children}</span>;
}

export function Stress({ children }: { children?: React.ReactNode }) {
  return <span className="lt-stress">{children}</span>;
}

export function Num({ children }: { children?: React.ReactNode }) {
  return (
    <span className="lt-num">
      {typeof children === "string" ? children.replace(/ /g, " ") : children}
    </span>
  );
}

/** Words left exactly as written. */
export function Plain({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

/** A button named in the words ("press Overtake"), in the app's look. */
export function Btn({ children }: { children?: React.ReactNode }) {
  return <span className="lt-btn">{children}</span>;
}

/** An author's `**words**` in a lesson: a highlighter stroke. */
export function Mark({ children }: { children?: React.ReactNode }) {
  return <strong className="lt-mark">{children}</strong>;
}

/** Left as written: their words are their own. */
const LEFT = new Set<unknown>([Term, Peek, Plain, No, Stress, Num, Btn]);

function piece(p: RichPiece, key: React.Key): React.ReactNode {
  switch (p.kind) {
    case "no":
      return (
        <span key={key} className="lt-no">
          {p.text}
        </span>
      );
    case "stress":
      return (
        <span key={key} className="lt-stress">
          {p.text}
        </span>
      );
    case "num":
      return (
        <span key={key} className="lt-num">
          {p.text.replace(/ /g, " ")}
        </span>
      );
    case "mark":
      return (
        <strong key={key} className="lt-mark">
          {p.text}
        </strong>
      );
    default:
      return p.text;
  }
}

/** One string as its marked pieces. */
export function richText(
  text: string,
  marks = false,
  caps = true,
): React.ReactNode {
  const pieces = richPieces(text, { marks, caps });
  if (pieces.length === 1 && pieces[0]!.kind === "text") return pieces[0]!.text;
  return pieces.map((p, i) => piece(p, i));
}

/** A tree with its words marked, its shape kept. */
export function enrich(
  node: React.ReactNode,
  marks = false,
  caps = true,
): React.ReactNode {
  if (typeof node === "string") return richText(node, marks, caps);
  if (Array.isArray(node)) {
    return node.map((child, i) => {
      const done = enrich(child as React.ReactNode, marks, caps);
      return React.isValidElement(done) && done.key == null ? (
        React.cloneElement(done, { key: i })
      ) : Array.isArray(done) ? (
        <React.Fragment key={i}>{done}</React.Fragment>
      ) : (
        done
      );
    });
  }
  if (!React.isValidElement(node)) return node;
  if (LEFT.has(node.type)) return node;
  const props = node.props as {
    children?: React.ReactNode;
    className?: string;
  };
  if (props.children == null) return node;
  // A question's situation: numbers and marks, no capitals.
  const calm = !caps || /\blt-situation\b/.test(props.className ?? "");
  return React.cloneElement(
    node,
    undefined,
    enrich(props.children, marks, !calm),
  );
}

/**
 * Words marked as the lessons set them. `marks`: the text is an
 * attribute's (`because`, `why`, `hint`), so `**words**` in it count.
 */
export function Rich({
  children,
  marks = false,
}: {
  children?: React.ReactNode;
  marks?: boolean;
}) {
  return <>{enrich(children, marks)}</>;
}

/** The words of a tree, as a screen reader would say them. */
export function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement(node)) {
    return textOf((node.props as { children?: React.ReactNode }).children);
  }
  return "";
}

/** Whether an answer is a picture (a sign, a line): no words in it at all. */
export function isPicture(node: React.ReactNode): boolean {
  return React.isValidElement(node) && textOf(node).trim() === "";
}

type WithChildren = React.ReactElement<{
  children?: React.ReactNode;
  className?: string;
}>;

const withClass = (
  el: WithChildren,
  className: string,
  children?: React.ReactNode,
) =>
  React.cloneElement(
    el,
    { className: [el.props.className, className].filter(Boolean).join(" ") },
    ...(children === undefined ? [] : [children]),
  );

/**
 * A question as its situation, then its ask (owner, 2026-12-04): the
 * sentences that set the scene in reading type, the one that asks in the
 * question's. Two paragraphs or more: the last asks. One: split at its
 * last sentence, if that one asks and the split falls in plain words.
 * Anything else stays as written.
 */
export function askLayout(children: React.ReactNode): React.ReactNode {
  const all = React.Children.toArray(children);
  // Words in paragraphs only; a picture (a sign) stays where it is.
  if (all.some((c) => !React.isValidElement(c))) return children;
  const isWords = (c: React.ReactNode): c is WithChildren =>
    React.isValidElement(c) && textOf(c).trim() !== "";
  const paras = all.filter(isWords);
  if (paras.length === 0) return children;
  if (paras.length >= 2) {
    const last = paras[paras.length - 1]!;
    if (!isAsk(textOf(last))) return children;
    return all.map((c) =>
      isWords(c) ? withClass(c, c === last ? "lt-ask" : "lt-situation") : c,
    );
  }
  const para = paras[0]!;
  const split = splitAsk(para);
  if (!split) return children;
  return all.flatMap((c) => (c === para ? split : [c]));
}

/** One paragraph as its situation and its ask, or null. */
function splitAsk(para: WithChildren): React.ReactElement[] | null {
  const kids = React.Children.toArray(para.props.children);
  const at = askStart(textOf(para));
  if (at < 0) return null;
  // Find the plain words the split falls in.
  let seen = 0;
  for (let i = 0; i < kids.length; i += 1) {
    const kid = kids[i];
    const words = textOf(kid);
    if (seen + words.length > at) {
      if (typeof kid !== "string") return null;
      const cut = at - seen;
      const before = [...kids.slice(0, i), kid.slice(0, cut).trimEnd()];
      const after = [kid.slice(cut), ...kids.slice(i + 1)];
      return [
        React.cloneElement(withClass(para, "lt-situation", before), {
          key: "situation",
        }),
        React.cloneElement(withClass(para, "lt-ask", after), { key: "ask" }),
      ];
    }
    seen += words.length;
  }
  return null;
}
