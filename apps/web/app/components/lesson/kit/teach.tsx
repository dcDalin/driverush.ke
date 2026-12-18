/**
 * `<Teach id title="A tyre has a grip budget">...</Teach>`: the lesson's
 * teaching, before any question asks it. A titled card: a picture first
 * when the body opens with one (a sign, a line, a light, shown large), the
 * idea and why it works in a few short paragraphs, then the points to keep
 * as a short checklist (`<Key>`). Done as soon as it shows, as a reading
 * is; Continue moves on.
 *
 *     <Teach id="grip" title="A tyre has a grip budget">
 *       <SignArt slug="slippery-road" size="stimulus" />
 *       Each tyre can only do so much at once...
 *       <Key>Slow down in a straight line, before the bend</Key>
 *     </Teach>
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon } from "@workspace/ui/components/icons/icons";
import * as React from "react";

import { useBlock } from "../lesson-runtime";
import { partsOf, promptOf } from "./parts";
import { Rich } from "./rich";

/** A point to keep, listed under the teaching (read by `<Teach>`). */
export function Key(_: { children?: React.ReactNode }) {
  return null;
}

export function Teach({
  title,
  children,
}: {
  id: string;
  title: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const keys = partsOf(children, Key);
  const body = promptOf(children, [Key]);
  const { active, result, complete } = block;
  React.useEffect(() => {
    if (active && !result) {
      complete({ score: 100, tries: 0, revealed: false });
    }
  }, [active, result, complete]);

  return (
    // On its own screen (one step at a time) the step is the card: open on
    // the page, its picture large, its points in a tinted box.
    <article className="lt-gap flex flex-col">
      <div className="flex flex-col gap-1.5">
        <p className="lt-eyebrow m-0">Learn</p>
        <h2 className="lt-heading m-0">{title}</h2>
      </div>
      <div className="lesson-prose lt-body flex flex-col gap-4 text-ink">
        {body}
      </div>
      {keys.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2.5 rounded-2xl bg-paper-2 p-4">
          {keys.map((k, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 text-[clamp(15px,4.2vw,16px)] leading-snug"
            >
              <Icon
                icon={CheckIcon}
                size={18}
                className="mt-0.5 shrink-0 text-state-done"
              />
              <span className="font-semibold text-ink">
                <Rich>{k.props.children}</Rich>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
