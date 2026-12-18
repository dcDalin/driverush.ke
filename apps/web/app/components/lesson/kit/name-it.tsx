/**
 * `<NameIt>`: name it, then hear it. A deck of signs, one at a time: the
 * sign alone, a ring counting three seconds ("say it in your head"), then
 * the card turns, the name is written and said, and what the sign tells
 * you sits under it. The learner says whether they knew it; one they
 * missed comes round again once, at the end, as in the trainer.
 *
 *     <NameIt id="services" signs="hospital,bus-stop,taxi,refuelling-services">
 *       Name each sign before it turns.
 *     </NameIt>
 *
 * Not scored (recall, marked by the learner): done when the deck is.
 * The tally at the end lists the signs, each one a tap to hear again.
 */
import "./sign-sound.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { RotateIcon, SoundIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { SignImage } from "~/components/brand/sign-image";
import { warmVoice } from "~/lib/sounds";

import { feel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { Prompt } from "./parts";
import { SignArt } from "./sign-art";
import { signsNamed, useBlockVoice, useSpeaking } from "./sign-voice";

/** How long a sign waits, face up, before it turns by itself. */
export const NAME_IT_MS = 3000;

type DeckState = {
  /** Slugs still to go, the one in hand first. */
  queue: string[];
  knew: string[];
  missed: string[];
  turned: boolean;
};

export function NameIt({
  signs,
  children,
}: {
  id: string;
  /** Three to six signs, comma separated (page slugs). */
  signs: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const deck = React.useMemo(() => signsNamed(signs), [signs]);
  const [state, setState] = React.useState<DeckState>(
    () =>
      (block.savedState as DeckState | undefined) ?? {
        queue: deck.map((s) => s.slug),
        knew: [],
        missed: [],
        turned: false,
      },
  );
  const { active, result, complete, setFooter, save, sound } = block;
  const done = block.settled || state.queue.length === 0;
  const sign = deck.find((s) => s.slug === state.queue[0]);
  const speaking = useSpeaking(sign?.audioSrc);
  const voice = useBlockVoice(active);

  const update = React.useCallback(
    (next: DeckState) => {
      setState(next);
      save(next);
    },
    [save],
  );

  React.useEffect(() => {
    if (sound) for (const s of deck) warmVoice(s.audioSrc);
  }, [sound, deck]);

  const turn = React.useCallback(() => {
    if (!sign) return;
    feel("flip", sound);
    // Said as the card lands; a quick "Knew it" cancels it, so a name is
    // never heard over the next sign.
    if (sound) voice.say(sign.audioSrc, { delay: 220 });
    update({ ...state, turned: true });
  }, [sign, sound, state, update, voice]);

  const rate = React.useCallback(
    (knew: boolean) => {
      if (!sign) return;
      voice.hush();
      feel("tap", sound);
      const [, ...rest] = state.queue;
      // A miss comes round once more, at the end of the deck.
      const again = !knew && !state.missed.includes(sign.slug);
      update({
        queue: again ? [...rest, sign.slug] : rest,
        knew:
          knew && !state.knew.includes(sign.slug)
            ? [...state.knew, sign.slug]
            : state.knew,
        missed: knew
          ? state.missed
          : [...new Set([...state.missed, sign.slug])],
        turned: false,
      });
    },
    [sign, sound, state, update, voice],
  );

  // Face up for three seconds, then it turns by itself.
  const waiting = active && !done && !state.turned && !block.preview;
  React.useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(turn, NAME_IT_MS);
    return () => window.clearTimeout(t);
  }, [waiting, turn, state.queue.length, sign?.slug]);

  const firstTime = deck.length - state.missed.length;

  React.useEffect(() => {
    if (!active || result) return;
    if (done) {
      complete(
        { score: 100, tries: 0, revealed: false },
        {
          tone: "neutral",
          title: `${firstTime} of ${deck.length} at first sight.`,
        },
      );
      return;
    }
    setFooter(
      state.turned
        ? {
            tone: "neutral",
            message: "Did you have it?",
            primary: { label: "Knew it", onClick: () => rate(true) },
            secondary: { label: "Missed it", onClick: () => rate(false) },
          }
        : {
            tone: "neutral",
            message: "Say it in your head.",
            primary: { label: "Turn it", onClick: turn },
          },
    );
  }, [
    active,
    result,
    done,
    state.turned,
    firstTime,
    deck.length,
    complete,
    setFooter,
    rate,
    turn,
  ]);

  if (done || !sign) {
    return (
      <div className="flex flex-col gap-4">
        {children ? <Prompt>{children}</Prompt> : null}
        <p className="m-0 text-[15px] font-semibold text-ink">
          {block.preview
            ? `${deck.length} signs to name.`
            : `You had ${firstTime} of ${deck.length} at first sight.`}{" "}
          {sound ? "Tap any sign to hear it again." : null}
        </p>
        <ul className="m-0 grid list-none grid-cols-3 gap-x-3 gap-y-4 p-0">
          {deck.map((s, i) => {
            const missed = state.missed.includes(s.slug);
            return (
              <li
                key={s.slug}
                className="dr-pop flex flex-col items-center gap-1.5 text-center"
                style={{ "--i": i } as React.CSSProperties}
              >
                <SignArt slug={s.slug} label={s.name} size="md" />
                <span
                  className={cn(
                    "text-[12.5px] leading-tight font-semibold",
                    missed ? "text-danger-strong" : "text-ink",
                  )}
                >
                  {s.name}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const position = deck.length - state.queue.length + 1;
  const comingBack = state.missed.includes(sign.slug);
  return (
    <div className="flex flex-col gap-4">
      {children ? <Prompt>{children}</Prompt> : null}
      <div className="flex items-center justify-between text-[13px] font-semibold text-ink-2">
        <span>
          {comingBack
            ? "One more look"
            : `${Math.min(position, deck.length)} of ${deck.length}`}
        </span>
        <span className="flex gap-1" aria-hidden>
          {deck.map((s) => (
            <span
              key={s.slug}
              className={cn(
                "size-2 rounded-full",
                s.slug === sign.slug
                  ? "bg-state-now"
                  : state.knew.includes(s.slug)
                    ? "bg-success"
                    : state.missed.includes(s.slug)
                      ? "bg-danger"
                      : "bg-line",
              )}
            />
          ))}
        </span>
      </div>
      <div
        className="name-card"
        data-turned={state.turned || undefined}
        aria-live="polite"
      >
        <div className="name-card-inner">
          <div className="name-card-face flex min-h-[min(18rem,44dvh)] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-line bg-tile p-4 lip-tile">
            <div className="relative grid size-[min(12rem,30dvh)] place-items-center">
              {waiting ? (
                <svg
                  key={`${sign.slug}-${state.queue.length}`}
                  aria-hidden
                  viewBox="0 0 36 36"
                  className="absolute inset-0 size-full -rotate-90"
                  style={
                    { "--ring-ms": `${NAME_IT_MS}ms` } as React.CSSProperties
                  }
                >
                  <circle
                    cx="18"
                    cy="18"
                    r="16"
                    pathLength={100}
                    fill="none"
                    strokeWidth="1.6"
                    className="name-ring stroke-state-now"
                  />
                </svg>
              ) : null}
              <SignImage
                sign={sign}
                label={state.turned ? undefined : "The sign to name"}
                className="aspect-square w-[75%] rounded-soft"
              />
            </div>
            <p className="m-0 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
              <Icon icon={RotateIcon} size={14} /> Turns in 3 seconds
            </p>
          </div>
          <div className="name-card-back flex flex-col items-center justify-center gap-2.5 overflow-y-auto overscroll-contain rounded-2xl border-2 border-state-done bg-state-done-soft p-4 text-center">
            <SignImage
              sign={sign}
              className="aspect-square w-[min(6rem,14dvh)] shrink-0 rounded-soft"
            />
            <p className="lt-heading m-0">{sign.name}</p>
            {sign.detail || sign.note ? (
              <p className="lt-text m-0 leading-snug text-ink">
                {sign.detail || sign.note}
              </p>
            ) : null}
            {sound && sign.audioSrc ? (
              <Button
                type="button"
                variant="paper"
                size="sm"
                data-speaking={speaking || undefined}
                onClick={() => voice.say(sign.audioSrc)}
              >
                <Icon icon={SoundIcon} size={14} />
                {speaking ? "Saying it…" : "Hear it again"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
