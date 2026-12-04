/**
 * `<WorkedExample id title scene? outcome?>` with `<Step at?>` parts: a
 * good driver thinking a situation through, one step at a time, before the
 * learner is asked to. Next shows the next step; the block is done when
 * every step is shown.
 *
 * With `scene` (a street scene, `app/lib/lesson/street/scenes/`), the
 * picture plays to each step's moment (`at`, seconds into the scene as
 * written) and holds there while its words show; `outcome` picks which of
 * the scene's outcomes is played (the story when left out). Without a
 * scene the steps are words alone.
 *
 *     <WorkedExample id="watch" title="Passing a stopped matatu" scene="matatu-stage" outcome="slow">
 *       <Step at={0.6}>I see a matatu stopped at a stage, people round it.</Step>
 *       <Step at={1.5}>Someone could step out from its front, where I cannot see.</Step>
 *       <Step at={3}>So I ease off and cover the brake as I pass.</Step>
 *     </WorkedExample>
 */
import * as React from "react";

import { sceneByName } from "~/lib/lesson/street/scenes";
import { cutAt, type StreetRun, streetRun } from "~/lib/lesson/street/street";
import { streetBucket } from "~/lib/lesson/world/bake-list";
import { loadRuns } from "~/lib/lesson/world/load-runs";
import { cn } from "~/lib/utils";

import { feel } from "../feel";
import { useRevealRef } from "../glide";
import { Step } from "../kit/order";
import { partsOf, Prompt, promptOf } from "../kit/parts";
import { Rich } from "../kit/rich";
import { useBlock } from "../lesson-runtime";
import { StreetStage } from "./street-scene";

/** The scene's run cut at a moment, to play up to it and hold. */
export function runUpTo(run: StreetRun, at: number): StreetRun {
  const end = Math.max(0.05, Math.min(at, run.seconds));
  return {
    ...run,
    seconds: end,
    flag: run.flag && run.flag.at <= end ? run.flag : null,
    tracks: Object.fromEntries(
      Object.entries(run.tracks).map(([id, t]) => [id, cutAt(t, end)]),
    ),
  };
}

export function WorkedExample({
  title,
  scene: sceneName,
  outcome,
  children,
}: {
  id: string;
  title?: string;
  scene?: string;
  outcome?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const steps = partsOf(children, Step);
  const intro = promptOf(children, [Step]);
  const [shown, setShown] = React.useState<number>(
    () => (block.savedState as number | undefined) ?? 1,
  );
  const all = block.settled || block.preview || shown >= steps.length;
  const count = all ? steps.length : shown;
  const { active, result, complete, setFooter, save, sound } = block;

  const next = React.useCallback(() => {
    setShown((n) => {
      const after = Math.min(steps.length, n + 1);
      save(after);
      return after;
    });
    feel("tap", sound);
  }, [steps.length, save, sound]);

  React.useEffect(() => {
    if (!active || result) return;
    if (shown >= steps.length) {
      complete({ score: 100, tries: 0, revealed: false });
      return;
    }
    setFooter({
      tone: "neutral",
      message: `Step ${shown} of ${steps.length}`,
      primary: { label: "Next step", onClick: next },
    });
  }, [active, result, shown, steps.length, complete, setFooter, next]);

  const scene = sceneName ? sceneByName(sceneName) : null;
  // The scene's runs, baked (`npm run scenes:bake`), before anything plays.
  if (sceneName && scene) React.use(loadRuns(streetBucket(sceneName)));
  const run = React.useMemo(
    () =>
      scene && sceneName ? streetRun(sceneName, scene, outcome ?? null) : null,
    [scene, sceneName, outcome],
  );
  const atOf = (i: number) => {
    const at = steps[i]?.props.at;
    return typeof at === "number" ? at : null;
  };
  const current = count - 1;
  // Each new step slides into view above the bar.
  const reveal = useRevealRef<HTMLLIElement>(current);
  const playTo = atOf(current) ?? run?.seconds ?? 0;
  const playFrom = current > 0 ? (atOf(current - 1) ?? 0) : 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[12.5px] font-bold tracking-wide text-ink-2 uppercase">
        Step by step
      </p>
      {title ? (
        <h2 className="lt-text-lg m-0 font-display leading-tight font-semibold text-ink">
          {title}
        </h2>
      ) : null}
      {intro.length > 0 ? <Prompt>{intro}</Prompt> : null}
      {scene && run ? (
        <StreetStage
          scene={scene}
          // Its steps say it: no captions of the scene's own over them.
          teach={false}
          play={{
            run: runUpTo(run, playTo),
            key: `step-${current}`,
            startAt: all && !active ? playTo : playFrom,
            finished: block.preview,
            quiet: current < steps.length - 1,
          }}
        />
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {steps.slice(0, count).map((s, i) => (
          <li
            key={i}
            ref={i === current ? reveal : undefined}
            // Read already: folds to its first lines on a short screen.
            data-past={i < current && !all ? "" : undefined}
            className={cn(
              "lt-step lt-text flex items-start gap-3 rounded-soft border px-3.5 leading-snug",
              i === current && !all
                ? "dr-rise border-ink/30 bg-surface"
                : "border-line bg-paper-2",
            )}
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-bold text-paper">
              {i + 1}
            </span>
            <span className="text-ink">
              <Rich>{s.props.children}</Rich>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
