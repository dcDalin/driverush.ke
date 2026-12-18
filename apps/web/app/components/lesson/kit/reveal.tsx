/**
 * `<Reveal>`: cards the learner turns over one by one (Gonasi's step-by-step
 * reveal). Done when every card is turned.
 *
 *     <Reveal id="two-parts">
 *       <Card title="Thinking distance">The car moves while you react.</Card>
 *       <Card title="Braking distance">The car moves while it slows.</Card>
 *     </Reveal>
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { RotateIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { feel } from "../feel";
import { useRevealRef } from "../glide";
import { useBlock } from "../lesson-runtime";
import { partsOf, Prompt, promptOf } from "./parts";
import { Rich } from "./rich";
import { InAnswer } from "./term";

type CardProps = {
  title: string;
  /** Shown on the front, above the title (a sign, a picture). */
  art?: React.ReactNode;
  children?: React.ReactNode;
};

/** One card of a `<Reveal>` (read by the Reveal, renders nothing itself). */
export function Card(_: CardProps) {
  return null;
}

export function Reveal({
  children,
}: {
  id: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const cards = partsOf(children, Card);
  const prompt = promptOf(children, [Card]);
  const [turned, setTurned] = React.useState<number[]>(
    () => (block.savedState as number[] | undefined) ?? [],
  );
  const all = block.settled || turned.length >= cards.length;
  const { active, result, complete, setFooter, save, sound } = block;

  React.useEffect(() => {
    if (!active || result) return;
    if (all) {
      complete({ score: 100, tries: 0, revealed: false });
    } else {
      setFooter({
        tone: "neutral",
        message: `Turn each card over (${turned.length} of ${cards.length}).`,
      });
    }
  }, [active, result, all, turned.length, cards.length, complete, setFooter]);

  // The card just turned comes into view, words and all.
  const reveal = useRevealRef<HTMLSpanElement>(turned.length);
  const turn = (i: number) => {
    if (turned.includes(i)) return;
    const next = [...turned, i];
    setTurned(next);
    save(next);
    feel("flip", sound);
  };

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c, i) => {
          const open = all || turned.includes(i) || block.preview;
          return (
            <Button
              key={i}
              type="button"
              variant="paper"
              onClick={() => turn(i)}
              aria-expanded={open}
              className={cn(
                // A card with a picture is tall enough for it; one of words
                // only is as tall as its words.
                "h-auto flex-col items-start justify-start gap-2 border-2 p-4 text-left whitespace-normal select-none disabled:opacity-100",
                c.props.art ? "min-h-40" : "min-h-24",
                open ? "border-state-done bg-state-done-soft" : "border-line",
              )}
            >
              {c.props.art ? (
                <span className="block">
                  <InAnswer>{c.props.art}</InAnswer>
                </span>
              ) : null}
              <span className="lt-text font-bold text-ink">
                {c.props.title}
              </span>
              {open ? (
                <span
                  ref={turned.at(-1) === i ? reveal : undefined}
                  className="dr-rise lt-text leading-snug font-normal text-ink"
                >
                  <Rich>{c.props.children}</Rich>
                </span>
              ) : (
                <span className="mt-auto flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
                  <Icon icon={RotateIcon} size={14} /> Turn over
                </span>
              )}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
