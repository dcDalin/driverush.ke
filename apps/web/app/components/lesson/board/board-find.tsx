/**
 * `<BoardFind feature="give-way-line" among="stop-line crossing" why="...">
 * Where is the give way line? Tap it.</BoardFind>`: find one painted thing
 * on the real 3D table, as the instructor asks at the school's board.
 * Numbered pins stand on the table, one on each thing named (the game's own
 * "find it" pins, `setMarks`); the learner taps the one asked for.
 *
 * It plays as a theory question does: the pins wait for the table, the
 * frame says "your turn" and glows, every pin nudges together when the
 * learner is idle, 1 to 9 picks a pin, a pin springs when right and shakes
 * when wrong, a wrong one stays crossed out on Try again, and the "Why?"
 * sheet says what every pin was. Found, the camera pushes in on it.
 *
 * The pins are 44px targets (owner rule), placed each frame where the scene
 * says each stands on the screen (`picks`). A phone that cannot draw the
 * board gets the same question as stills of the real table.
 */
import { type BoardFeature, featurePin } from "@workspace/board-core/features";
import * as React from "react";

import { direct, pushIn } from "~/lib/board/director";
import { flyTo, picks, setMarks } from "~/lib/board/stage";
import { boardStill } from "~/lib/lesson/board-stills";
import { pickScore } from "~/lib/lesson/score";

import { useFeel } from "../feel";
import { GatedAnswers } from "../kit/answer-gate";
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
import { boxAround, padBox } from "./board-frame";
import { featuresOf } from "./board-look";
import { BoardScene, useBoardGate } from "./board-scene";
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

/** A feature's note, said short: its first sentence. */
export function noteOf(f: BoardFeature): string {
  return /^.*?[.!?](?=\s|$)/.exec(f.note)?.[0] ?? f.note;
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
  const feel = useFeel();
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
  const { slot, holds, painted, unsupported } = useBoardSlot(({ painted }) => {
    setMarks(pins.map((f) => ({ id: markId(f), ...featurePin(f) })));
    flyTo(padBox(boxAround(pins.map(featurePin)), 12));
    if (painted) direct(q.showAnswer ? found() : null);
  });
  const gate = useBoardGate({
    shown: painted || unsupported,
    settled: block.settled || block.preview,
  });

  // The pins follow the table each frame: where the scene drew each mark.
  // Placed with `translate`, so the answer's own motion (`transform`, from
  // `lesson-play.css`) plays on top.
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
          button.style.translate = `${(at.x * w - 22).toFixed(1)}px ${(at.y * h - 38).toFixed(1)}px`;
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
    ready: (a) => a !== null && gate.open,
    judge: (picked) => {
      const f = pins[picked];
      return {
        right: predict ? true : picked === answer,
        message: f
          ? picked === answer
            ? `That's the ${f.name.toLowerCase()}.`
            : `That's the ${f.name.toLowerCase()}. ${noteOf(f)}`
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
        answers={pins.map((f, i) => ({
          label: `Pin ${i + 1}: ${f.name}`,
          correct: i === answer,
          because: noteOf(f),
        }))}
      />
    ),
  });

  React.useEffect(() => {
    if (holds()) direct(q.showAnswer ? found() : null);
    // On the verdict only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.showAnswer, holds]);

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

  // While the learner decides, the table says it is their turn.
  const ask: SceneAsk | null =
    block.active && !block.settled && q.phase === "answering" && gate.open
      ? {
          text:
            q.answer !== null
              ? "Now tap Check below"
              : unsupported
                ? "Your call: pick below"
                : "Tap the pin",
          point: q.answer !== null || unsupported ? "down" : "none",
        }
      : null;

  if (unsupported) {
    // No 3D on this phone: the same pins, as stills of the real table.
    return (
      <div className="lt-gap flex flex-col">
        <Prompt>{children}</Prompt>
        <GatedAnswers open={gate.open} reason={gate.reason ?? undefined}>
          <div role="group" className="grid grid-cols-2 gap-2.5">
            {pins.map((f, i) => {
              const still = boardStill(f.id);
              return (
                <AnswerButton
                  key={f.id}
                  state={stateOf(i)}
                  disabled={q.locked}
                  onClick={() => q.setAnswer(i)}
                >
                  <span className="flex flex-col gap-1.5">
                    {still ? (
                      <img
                        src={still.src}
                        alt=""
                        className="aspect-[4/3] w-full rounded-[6px] object-cover"
                      />
                    ) : null}
                    <span>
                      {q.showAnswer
                        ? `${i + 1}. ${f.name}`
                        : `Picture ${i + 1}`}
                    </span>
                  </span>
                </AnswerButton>
              );
            })}
          </div>
        </GatedAnswers>
      </div>
    );
  }

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children}</Prompt>
      <BoardScene
        slotRef={slot}
        ask={ask}
        label={`The model town board with ${pins.length} numbered pins standing on it.`}
      >
        {(gate.open ? pins : []).map((f, i) => {
          const state = stateOf(i);
          const named = q.showAnswer || state === "ruled";
          return (
            <button
              key={f.id}
              type="button"
              data-pin={markId(f)}
              data-answer={state}
              className="board-pin"
              style={{ visibility: "hidden" }}
              disabled={q.locked || state === "ruled"}
              aria-pressed={q.answer === i}
              aria-label={named ? `Pin ${i + 1}: ${f.name}` : `Pin ${i + 1}`}
              onClick={() => {
                feel("tap");
                q.setAnswer(i);
              }}
            >
              <span>{i + 1}</span>
            </button>
          );
        })}
      </BoardScene>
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
