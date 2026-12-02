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
import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { CheckIcon } from "~/components/brand/icons";

import { useBlock } from "../lesson-runtime";
import { partsOf, promptOf } from "./parts";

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
    <article className="flex flex-col gap-5">
      <p className="m-0 text-[12.5px] font-bold tracking-wide text-ink-2 uppercase">
        Learn
      </p>
      <h2 className="m-0 font-display text-[28px] leading-tight font-semibold text-ink">
        {title}
      </h2>
      <div className="lesson-prose flex flex-col gap-4 text-[18px] leading-relaxed text-ink">
        {body}
      </div>
      {keys.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2.5 rounded-2xl bg-paper-2 p-4">
          {keys.map((k, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 text-[16px] leading-snug"
            >
              <Icon
                icon={CheckIcon}
                size={18}
                className="mt-0.5 shrink-0 text-state-done"
              />
              <span className="font-semibold text-ink">{k.props.children}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
