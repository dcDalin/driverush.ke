/**
 * `<CabinFind id part="handbrake" among="handbrake gear-lever steering-wheel"
 * why="...">You have stopped on a slope. Tap the control that holds the
 * car.</CabinFind>`: find one part in the car's cabin in 3D (chapter 5),
 * as the examiner points and asks. Numbered pins stand on the part asked
 * for and the others (`among`, `parts.ts`), all in one shot; the learner
 * taps a pin or the part itself.
 *
 * It plays as theory's questions do: the pins wait for the cabin, the
 * frame says "your turn", a wrong pick says what that part does and stays
 * crossed out on Try again, and the "Why?" sheet names every pin. Found,
 * the part works (the handbrake clicks, the pedal goes down).
 *
 * `warn="brake"` lights the brake warning light on the dashboard.
 * `shot` picks the camera's shot; else the closest that shows every pin.
 * A phone that cannot draw the cabin gets the parts as named answers.
 */
import * as React from "react";

import {
  CABIN_PARTS,
  cabinPartsOf,
  type CabinShotName,
  isCabinPart,
  shotForAll,
} from "~/lib/lesson/cabin/parts";
import { pickScore } from "~/lib/lesson/score";

import { useFeel } from "../feel";
import {
  AnswerButton,
  type AnswerState,
  Prompt,
  seededShuffle,
} from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import type { SceneAsk } from "../world3d/scene-cue";
import { type CabinPin, CabinStage, useCabinControls } from "./cabin-stage";

export function CabinFind({
  id,
  part,
  among = "",
  shot: asked,
  warn,
  why,
  predict,
  children,
}: {
  id: string;
  part: string;
  among?: string;
  shot?: CabinShotName;
  warn?: "brake";
  why?: string;
  predict?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const feel = useFeel();
  const pins = React.useMemo(() => {
    const answer = isCabinPart(part) ? CABIN_PARTS[part] : null;
    if (!answer) return [];
    const others = cabinPartsOf(among).filter((p) => p.id !== answer.id);
    return seededShuffle([answer, ...others], id);
  }, [part, among, id]);
  const answer = pins.findIndex((p) => p.id === part);
  const shot = asked ?? shotForAll(pins) ?? "view";
  const [ready, setReady] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const { controls, warnBrake, work } = useCabinControls(block.sound);
  const open = ready || failed || block.settled || block.preview;

  const q = useQuestion<number>({
    block,
    why,
    predict,
    choices: pins.length,
    ready: (a) => a !== null && open,
    judge: (picked) => {
      const p = pins[picked];
      return {
        right: predict ? true : picked === answer,
        message: p
          ? picked === answer
            ? `That's the ${p.name.toLowerCase()}.`
            : `That's the ${p.name.toLowerCase()}. ${p.job}`
          : undefined,
      };
    },
    score: (misses) => pickScore(pins.length, misses),
    reveal: pins[answer]
      ? `Pin ${answer + 1} is the ${pins[answer].name.toLowerCase()}.`
      : undefined,
    explore: predict ? undefined : (
      <WhyAnswers
        title="Tap any pin to see what it is."
        answers={pins.map((p, i) => ({
          label: `Pin ${i + 1}: ${p.name}`,
          correct: i === answer,
          because: p.job,
        }))}
      />
    ),
  });

  // Found (or shown): the part works, as a driver works it.
  const found = q.showAnswer;
  React.useEffect(() => {
    const p = pins[answer];
    if (found && p) work(p);
    // On the verdict only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

  const stateOf = (i: number): AnswerState => {
    const on = q.answer === i;
    if (predict) return on ? "picked" : "idle";
    if (q.showAnswer) {
      if (i === answer) return on ? "right" : "missed";
      return on ? "wrong" : "idle";
    }
    if (q.missed.includes(i)) return "ruled";
    if (q.wrongShown && on) return "wrong";
    return on ? "picked" : "idle";
  };
  const pick = (i: number) => {
    if (q.locked || stateOf(i) === "ruled") return;
    feel("tap");
    q.setAnswer(i);
  };

  const ask: SceneAsk | null =
    block.active && !block.settled && q.phase === "answering" && open
      ? {
          text: q.answer !== null ? "Now tap Check below" : "Tap the part",
          point: q.answer !== null ? "down" : "none",
        }
      : null;

  if (failed) {
    // No 3D on this phone: the same parts, by name.
    return (
      <div className="lt-gap flex flex-col">
        <Prompt>{children}</Prompt>
        <div role="group" className="grid gap-2.5">
          {pins.map((p, i) => (
            <AnswerButton
              key={p.id}
              state={stateOf(i)}
              disabled={q.locked || stateOf(i) === "ruled"}
              onClick={() => q.setAnswer(i)}
            >
              {p.name}
            </AnswerButton>
          ))}
        </div>
      </div>
    );
  }

  const cabinPins: CabinPin[] = (open ? pins : []).map((p, i) => {
    const state = stateOf(i);
    const named = q.showAnswer || state === "ruled";
    return {
      part: p,
      label: i + 1,
      state,
      name: named ? `Pin ${i + 1}: ${p.name}` : `Pin ${i + 1}`,
      disabled: q.locked || state === "ruled",
      onClick: () => pick(i),
    };
  });

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children}</Prompt>
      <CabinStage
        label={`The driver's seat of a car, with ${pins.length} numbered pins on its parts.`}
        shot={shot}
        controls={controls}
        warnBrake={warn === "brake" || warnBrake}
        pins={cabinPins}
        taps={q.locked ? [] : pins}
        onTap={(p) => pick(pins.indexOf(p))}
        ask={ask}
        sound={block.sound}
        onReady={() => setReady(true)}
        onFail={() => setFailed(true)}
      />
      {q.showAnswer ? (
        <ol className="lt-small m-0 grid list-none grid-cols-2 gap-x-3 gap-y-0.5 p-0 text-ink-2">
          {pins.map((p, i) => (
            <li
              key={p.id}
              className={i === answer ? "font-semibold text-ink" : ""}
            >
              {i + 1}. {p.name}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
