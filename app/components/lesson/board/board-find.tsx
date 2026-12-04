/**
 * `<BoardFind feature="give-way-line" among="stop-line crossing" why="...">
 * Where is the give way line? Tap it.</BoardFind>`: find one painted thing
 * on the real 3D table, as the instructor asks at the school's board.
 * Numbered pins stand on the table, one on each thing named (the game's own
 * "find it" pins, `setMarks`); the learner taps the one asked for. A wrong
 * tap says what that pin is.
 *
 * The pins are 44px targets (owner rule), placed each frame where the scene
 * says each stands on the screen (`picks`).
 */
import * as React from "react";

import { direct, pushIn } from "~/lib/board/director";
import { type BoardFeature, featurePin } from "~/lib/board/features";
import { flyTo, picks, setMarks } from "~/lib/board/stage";
import { pickScore } from "~/lib/lesson/score";

import { type AnswerState, Prompt, seededShuffle } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { BoardSlot, boxAround, padBox } from "./board-frame";
import { featuresOf } from "./board-look";
import { useBoardSlot } from "./board-stage-host";

/** The pins of a find: the thing asked for and the others, in a fixed shuffle. */
export function findPins(
  feature: string,
  among: string,
  seed: string,
): BoardFeature[] {
  const answer = featuresOf(feature)[0];
  if (!answer) return [];
  const others = featuresOf(among).filter((f) => f.id !== answer.id);
  return seededShuffle([answer, ...others], seed);
}

export function BoardFind({
  id,
  feature,
  among = "",
  why,
  predict,
  children,
}: {
  id: string;
  feature: string;
  among?: string;
  why?: string;
  predict?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const pins = React.useMemo(
    () => findPins(feature, among, id),
    [feature, among, id],
  );
  const answer = pins.findIndex((f) => f.id === feature);
  const markId = (f: BoardFeature) => `find:${id}:${f.id}`;
  // Asked from the learner's seat; found, the camera pushes in on it.
  const found = () => {
    const at = pins[answer];
    return at ? pushIn(featurePin(at)) : null;
  };
  const { slot, holds } = useBoardSlot(({ painted }) => {
    setMarks(pins.map((f) => ({ id: markId(f), ...featurePin(f) })));
    flyTo(padBox(boxAround(pins.map(featurePin)), 12));
    if (painted) direct(q.showAnswer ? found() : null);
  });

  // The pins follow the table each frame: where the scene drew each mark.
  React.useEffect(() => {
    let frame = 0;
    const place = () => {
      frame = requestAnimationFrame(place);
      const box = slot.current;
      if (!box) return;
      const w = box.clientWidth;
      const h = box.clientHeight;
      for (const button of box.querySelectorAll<HTMLElement>("[data-pin]")) {
        const at = picks.find((p) => p.id === button.dataset.pin);
        const inside = at && at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= 1;
        button.style.visibility = inside ? "visible" : "hidden";
        if (at) {
          button.style.transform = `translate(${(at.x * w - 22).toFixed(1)}px, ${(at.y * h - 38).toFixed(1)}px)`;
        }
      }
    };
    frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [slot]);

  const q = useQuestion<number>({
    block,
    why,
    predict,
    choices: pins.length,
    ready: (a) => a !== null,
    judge: (picked) => ({
      right: predict ? true : picked === answer,
      message:
        picked === answer
          ? `That's the ${pins[answer]?.name.toLowerCase()}.`
          : `That's the ${pins[picked]?.name.toLowerCase() ?? "wrong one"}.`,
    }),
    score: (misses) => pickScore(pins.length, misses),
  });

  React.useEffect(() => {
    if (holds()) direct(q.showAnswer ? found() : null);
    // On the verdict only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.showAnswer, holds]);

  const stateOf = (i: number): AnswerState => {
    const on = q.answer === i;
    if (q.showAnswer) {
      if (i === answer) return on ? "right" : "missed";
      return on ? "wrong" : "idle";
    }
    if (q.missed.includes(i)) return "ruled";
    if (q.wrongShown && on) return "wrong";
    return on ? "picked" : "idle";
  };

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children}</Prompt>
      <BoardSlot
        slotRef={slot}
        label={`The model town board with ${pins.length} numbered pins standing on it.`}
      >
        {pins.map((f, i) => {
          const state = stateOf(i);
          const named = q.showAnswer || state === "ruled";
          return (
            <button
              key={f.id}
              type="button"
              data-pin={markId(f)}
              className="board-pin"
              data-state={state}
              style={{ visibility: "hidden" }}
              disabled={q.locked || state === "ruled"}
              aria-pressed={q.answer === i}
              aria-label={named ? `Pin ${i + 1}: ${f.name}` : `Pin ${i + 1}`}
              onClick={() => q.setAnswer(i)}
            >
              <span>{i + 1}</span>
            </button>
          );
        })}
      </BoardSlot>
      {q.showAnswer ? (
        <ol className="lt-small m-0 grid list-none grid-cols-2 gap-x-3 gap-y-0.5 p-0 text-ink-2">
          {pins.map((f, i) => (
            <li
              key={f.id}
              className={i === answer ? "font-semibold text-ink" : ""}
            >
              {i + 1}. {f.name}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
