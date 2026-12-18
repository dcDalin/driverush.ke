/**
 * `<FocusQuiz>`: recall on a picture, on the road-sign trainer's stage
 * (`image-focus-stage.tsx`). One place at a time is framed, everything
 * else blurred and dimmed; the learner thinks of its name, taps Show it to
 * see, and goes on to the next. Not scored: done once every place has been
 * seen.
 *
 *     <FocusQuiz id="dash-lights" image="/assets/road-signs/road-signs.v2.svg">
 *       Name each sign before you show it.
 *       <Region x={7.1} y={2.5} w={6.7} h={12.8} label="Bend left" />
 *     </FocusQuiz>
 *
 * `x`, `y`, `w` and `h` are percentages of the picture (the trainer's
 * `/tools/image-coords` measures them); a region's children, if any, are
 * shown under its label once revealed.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { ImageFocusStage } from "~/components/brand/image-focus-stage";

import { feel } from "../feel";
import { useRevealRef } from "../glide";
import { useBlock } from "../lesson-runtime";
import { Region } from "./pair";
import { partsOf, Prompt, promptOf } from "./parts";

type FocusState = { at: number; shown: number[] };

export function FocusQuiz({
  image,
  alt,
  ratio = "16/9",
  children,
}: {
  id: string;
  image: string;
  /** What the picture shows, for a screen reader. */
  alt?: string;
  /** The picture's width/height ("16/9", "4/3"). */
  ratio?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const regions = partsOf(children, Region);
  const prompt = promptOf(children, [Region]);
  const [state, setState] = React.useState<FocusState>(
    () => (block.savedState as FocusState | undefined) ?? { at: 0, shown: [] },
  );
  const done = block.settled || state.shown.length >= regions.length;
  const region = regions[state.at];
  const open = state.shown.includes(state.at);
  const { active, result, complete, setFooter, save, sound } = block;

  const update = React.useCallback(
    (next: FocusState) => {
      setState(next);
      save(next);
    },
    [save],
  );

  const show = React.useCallback(() => {
    feel("flip", sound);
    update({ ...state, shown: [...new Set([...state.shown, state.at])] });
  }, [sound, state, update]);
  const next = React.useCallback(() => {
    feel("tap", sound);
    update({ ...state, at: Math.min(regions.length - 1, state.at + 1) });
  }, [regions.length, sound, state, update]);

  React.useEffect(() => {
    if (!active || result) return;
    if (done) {
      complete({ score: 100, tries: 0, revealed: false });
      return;
    }
    setFooter({
      tone: "neutral",
      message: open
        ? `${state.shown.length} of ${regions.length} seen`
        : "Name it in your head first.",
      primary: open
        ? { label: "Next", onClick: next }
        : { label: "Show it", onClick: show },
    });
  }, [
    active,
    result,
    done,
    open,
    state.shown.length,
    regions.length,
    complete,
    setFooter,
    next,
    show,
  ]);

  const labelRef = useRevealRef<HTMLDivElement>(open ? state.at : -1);
  const box = (r: (typeof regions)[number]) => ({
    id: String(r.props.label),
    name: r.props.label,
    category: "other" as const,
    index: 0,
    x: Number(r.props.x),
    y: Number(r.props.y),
    width: Number(r.props.w),
    height: Number(r.props.h),
  });
  // Played: the place in hand. Finished: the whole picture, every name
  // listed under it.
  const framed = !done || (active && !block.settled);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <div role="img" aria-label={alt ?? "A picture with places to name"}>
        <ImageFocusStage
          imageSrc={image}
          region={region ? box(region) : null}
          focused={framed && Boolean(region)}
          blurIntensity={6}
          dimIntensity={6}
          animationDuration={600}
          aspectClassName={cn(
            ratio === "4/3"
              ? "aspect-[4/3]"
              : ratio === "1/1"
                ? "aspect-square"
                : ratio === "3/2"
                  ? "aspect-[3/2]"
                  : "aspect-video",
          )}
          className="bg-paper-2"
        />
      </div>
      <div className="flex items-center justify-center gap-1.5" role="group">
        {regions.map((r, i) => {
          const seen = done || state.shown.includes(i);
          const here = framed && i === state.at;
          return (
            <Button
              key={i}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Place ${i + 1}${seen ? `: ${r.props.label}` : ""}`}
              aria-current={here ? "step" : undefined}
              // A place already seen can be looked at again.
              disabled={!active || (!seen && i !== state.at)}
              onClick={() => update({ ...state, at: i })}
              className="size-7 disabled:opacity-100"
            >
              <span
                className={cn(
                  "block size-2.5 rounded-full transition-all",
                  seen ? "bg-state-done" : "bg-state-todo",
                  here &&
                    "size-3.5 ring-2 ring-state-now ring-offset-2 ring-offset-surface",
                )}
              />
            </Button>
          );
        })}
      </div>
      {framed && region ? (
        open ? (
          <div
            ref={labelRef}
            key={state.at}
            className="dr-rise flex flex-col gap-1 rounded-soft border-2 border-success-line bg-tile-right px-4 py-3 text-center"
          >
            <span className="lt-prompt font-bold text-success-strong">
              {region.props.label}
            </span>
            {region.props.children ? (
              <span className="lt-small text-ink">{region.props.children}</span>
            ) : null}
          </div>
        ) : (
          <p className="lt-tile m-0 rounded-soft border-2 border-dashed border-line px-4 py-3 text-center font-semibold text-ink-2">
            What is in the frame?
          </p>
        )
      ) : (
        <ol className="lt-small m-0 grid list-none grid-cols-2 gap-1.5 p-0">
          {regions.map((r, i) => (
            <li
              key={i}
              className="rounded-sm bg-state-done-soft px-2 py-1 font-semibold text-success-strong"
            >
              {i + 1}. {r.props.label}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
