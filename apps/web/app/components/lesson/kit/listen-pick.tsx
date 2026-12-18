/**
 * `<ListenPick>`: hear a sign's name, pick its picture. A scored question
 * in the voice of the road-sign trainer: the name plays as the block
 * arrives (the Continue that brought it was the tap that lets a phone
 * play), the big disc plays it again, and the signs wait in a grid.
 *
 *     <ListenPick id="hear-hospital" sign="hospital"
 *       from="parking-place,bus-stop,taxi" skills="service-signs" why="...">
 *       Which sign did you hear?
 *     </ListenPick>
 *
 * A wrong pick is crossed out and says its own name, so the learner hears
 * what they picked; the right one says the name again. With the lesson's
 * sound off, the name is written instead and it is a reading question.
 * The block's voice is its own (`useBlockVoice`): a verdict silences the
 * name before it speaks, and leaving the block hushes it. The tiles fit
 * the screen (`.sign-fit`): three in a row, four two by two.
 */
import "./sign-sound.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { SoundIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { SignImage } from "~/components/brand/sign-image";
import { pickScore } from "~/lib/lesson/score";
import { signPageBySlug } from "~/lib/road-sign-pages";
import { warmVoice } from "~/lib/sounds";

import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { AnswerButton, type AnswerState, Prompt, seededShuffle } from "./parts";
import { signsNamed, useBlockVoice, useSpeaking } from "./sign-voice";
import { useQuestion } from "./use-question";

/** After the verdict's own sound, so the two never talk over each other. */
const AFTER_CUE_MS = 380;

export function ListenPick({
  sign,
  from,
  why,
  children,
}: {
  id: string;
  /** The sign whose name is heard (its page slug). */
  sign: string;
  /** The other signs shown, two or three, comma separated. */
  from: string;
  why?: string;
  skills?: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const target = signPageBySlug(sign);
  const others = signsNamed(from);
  const tiles = React.useMemo(
    () => seededShuffle(target ? [target, ...others] : others, block.id),
    // The slugs say it all; the pages are the same objects every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sign, from, block.id],
  );
  const right = tiles.findIndex((t) => t.slug === sign);
  const name = target?.name ?? "";
  const { sound } = block;

  const q = useQuestion<number>({
    block,
    why,
    choices: tiles.length,
    ready: (a) => a !== null,
    judge: (i) =>
      i === right
        ? { right: true, message: `${name}.` }
        : {
            right: false,
            message: `That one is ${tiles[i]?.name ?? "another sign"}. Listen again.`,
          },
    score: (misses) => pickScore(tiles.length, misses),
    reveal: `It was ${name}.`,
    explore: (
      <WhyAnswers
        answers={tiles.map((t, i) => ({
          label: t.name,
          correct: i === right,
          because: i === right ? undefined : `That is the ${t.name} sign.`,
        }))}
      />
    ),
  });

  const voice = useBlockVoice(block.active);
  const say = React.useCallback(
    () => voice.say(target?.audioSrc),
    [voice, target],
  );
  const speaking = useSpeaking(target?.audioSrc);

  // Every clip ready before it is wanted: the name, and each sign's own
  // for the wrong picks.
  React.useEffect(() => {
    if (!sound) return;
    for (const t of tiles) warmVoice(t.audioSrc);
  }, [sound, tiles]);

  // The name plays as the question arrives, once.
  const played = React.useRef(false);
  const asking = block.active && !block.settled && q.phase === "answering";
  React.useEffect(() => {
    if (!sound || !asking || played.current || block.preview) return;
    played.current = true;
    voice.say(target?.audioSrc, { delay: 450 });
  }, [sound, asking, voice, target, block.preview]);

  // After a verdict: a wrong pick says what it was; right (or shown) says
  // the name again, now with its picture lit. The name still talking is
  // stopped at the verdict, so its sound has the moment to itself.
  const phase = q.phase;
  const answer = q.answer;
  React.useEffect(() => {
    if (!sound || !block.active) return;
    let src: string | undefined;
    if (phase === "wrong" && answer !== null) src = tiles[answer]?.audioSrc;
    else if (phase === "right" || phase === "revealed") src = target?.audioSrc;
    if (!src) return;
    voice.hush();
    voice.say(src, { delay: AFTER_CUE_MS });
  }, [sound, block.active, phase, answer, tiles, target, voice]);

  const ruled = new Set(q.missed);
  const stateOf = (i: number): AnswerState => {
    const isPicked = q.answer === i;
    if (q.wrongShown && isPicked && i !== right) return "wrong";
    if (q.showAnswer && i === right) return isPicked ? "right" : "missed";
    if (isPicked) return "picked";
    return ruled.has(i) && i !== right ? "ruled" : "idle";
  };

  if (!target) return null;
  return (
    <div className="flex flex-col gap-4">
      {children ? <Prompt>{children}</Prompt> : null}
      {sound ? (
        <div className="flex flex-col items-center gap-2 py-1">
          <Button
            type="button"
            variant="rush"
            size="stamp"
            data-speaking={speaking || undefined}
            aria-label="Play the sign's name"
            onClick={say}
            className="sign-disc size-16 [&_svg]:size-7 [@media(min-height:44rem)]:size-20 [@media(min-height:44rem)]:[&_svg]:size-8"
          >
            <Icon icon={SoundIcon} size={32} />
          </Button>
          <p className="m-0 text-[13px] font-semibold text-ink-2">
            {speaking ? "Listen…" : "Tap to hear it again"}
          </p>
        </div>
      ) : (
        <p className="lt-heading m-0 text-center">
          <span className="block text-[13px] font-semibold tracking-wide text-ink-2 uppercase">
            Find the sign
          </span>
          {name}
        </p>
      )}
      <div
        role="group"
        aria-label="Signs"
        data-tiles={tiles.length}
        className="sign-fit"
        style={{ "--sign-room": "24rem" } as React.CSSProperties}
      >
        {tiles.map((t, i) => (
          <AnswerButton
            key={t.slug}
            tile
            state={stateOf(i)}
            disabled={q.locked || !block.active}
            onClick={() => q.setAnswer(i)}
            className="aspect-square justify-center p-2"
          >
            <SignImage
              sign={t}
              label={t.name}
              className={cn(
                "aspect-square w-full rounded-soft",
                q.showAnswer && i === right && "dr-confirm",
              )}
            />
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
