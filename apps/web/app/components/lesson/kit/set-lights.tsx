/**
 * `<SetLights answer="red amber" why="...">Show the signal that comes just
 * before green.</SetLights>`: a signal head whose lamps the learner switches
 * on and off to make a signal. A wrong one is named for what it is ("That is
 * amber alone: stop at the line"), so the miss teaches too.
 */
import "../custom/traffic-lights.css";

import { TrafficSignal } from "@workspace/ui/components/brand/traffic-loader";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import {
  type Lamp,
  LAMP_ORDER,
  parseLamps,
  sameLamps,
  signalOf,
  SIGNALS,
} from "~/lib/lesson/lights";
import { itemsScore } from "~/lib/lesson/score";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { Prompt } from "./parts";
import { useQuestion } from "./use-question";

const LAMP_NAME: Record<Lamp, string> = {
  red: "Red",
  amber: "Amber",
  green: "Green",
};

/**
 * Where each lens sits down the house signal head (`TrafficSignal`), as a
 * share of its height: lens centres 32, 73 and 114 in a view from 1 to 144.
 */
const LENS_AT: Record<Lamp, number> = {
  red: ((32 - 1) / 143) * 100,
  amber: ((73 - 1) / 143) * 100,
  green: ((114 - 1) / 143) * 100,
};

/** What the learner's lamps say, for the feedback line. */
function said(lamps: readonly Lamp[]): string {
  const signal = signalOf(lamps);
  if (!signal) return "Traffic lights never show those lamps together.";
  const { name, means } = SIGNALS[signal];
  return `That is ${name.toLowerCase()}: ${means.toLowerCase()}`;
}

export function SetLights({
  answer,
  why,
  children,
}: {
  id: string;
  /** The lamps that are lit in the right answer: `"red amber"`. */
  answer: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const feel = useFeel();
  const target = parseLamps(answer);
  const signal = signalOf(target);
  const q = useQuestion<Lamp[]>({
    block,
    why,
    ready: (lamps) => lamps !== null && lamps.length > 0,
    judge: (lamps) => {
      const right = sameLamps(lamps, target);
      return {
        right,
        message: right
          ? signal
            ? `${SIGNALS[signal].name}: ${SIGNALS[signal].means.toLowerCase()} ${SIGNALS[signal].driver}`
            : undefined
          : said(lamps),
      };
    },
    score: (misses) => itemsScore(3, misses),
    reveal: signal
      ? `${SIGNALS[signal].name}: ${SIGNALS[signal].means.toLowerCase()}`
      : undefined,
  });

  const lit: readonly Lamp[] =
    q.phase === "revealed" || (q.showAnswer && q.answer === null)
      ? target
      : (q.answer ?? []);
  const toggle = (lamp: Lamp) => {
    feel("tap");
    q.setAnswer(
      lit.includes(lamp) ? lit.filter((l) => l !== lamp) : [...lit, lamp],
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="flex items-center gap-5">
        <div
          role="group"
          aria-label="The traffic light"
          className={cn(
            "relative h-56 shrink-0",
            q.phase === "wrong" && "dr-shake",
          )}
        >
          <TrafficSignal lit={lit} className="h-full w-auto" />
          {/* Each lens is a button: round, over its lamp, a ring on hover
              and focus; the lens itself shows it on or off. */}
          {LAMP_ORDER.map((lamp) => (
            <Button
              key={lamp}
              type="button"
              variant="ghost"
              data-lamp={lamp}
              aria-pressed={lit.includes(lamp)}
              aria-label={LAMP_NAME[lamp]}
              disabled={q.locked}
              onClick={() => toggle(lamp)}
              style={{ top: `${LENS_AT[lamp]}%` }}
              className="tl-set-lamp absolute left-1/2 size-12 -translate-1/2 rounded-full! p-0 hover:bg-white/10 disabled:opacity-100"
            />
          ))}
        </div>
        <p className="m-0 text-[15px] leading-snug text-ink-2">
          Choose a lamp to switch it on or off.
          {lit.length > 0 ? (
            <span className="mt-1.5 block font-semibold text-ink">
              On now: {lit.map((l) => LAMP_NAME[l].toLowerCase()).join(" and ")}
              .
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}
