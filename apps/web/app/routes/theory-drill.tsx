/**
 * `/theory/drill`: theory practised the way the sign chart is (owner,
 * 2026-12-13, from learners' feedback): a question is shown and read
 * aloud, a timer runs while you answer it in your head, the answer is shown
 * and read, and you mark whether you knew it. Misses come back sooner.
 *
 * Behind the wall like the trainers, with their rules: 3 free rounds a day,
 * unlimited with a pass (`~/lib/signs/limits`). The questions are a sample
 * for now (`~/data/theory-drill`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowLeftIcon } from "@workspace/ui/components/icons/icons";
import { Link } from "react-router";

import { PageHero } from "~/components/page/page-hero";
import { DrillPlayer } from "~/components/theory-drill/drill-player";
import { DRILL_QUESTION_COUNT } from "~/data/theory-drill";
import { stagger } from "~/lib/motion";
import type { DayRounds } from "~/lib/signs/limits";
import { useSignRounds } from "~/lib/signs/use-sign-rounds";
import { useDrillStore } from "~/lib/theory-drill-store";

import type { Route } from "./+types/theory-drill";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Theory drill · DriveRush" },
    { name: "robots", content: "noindex, follow" },
  ];
}

/** The day's rounds, saved in the drill's own (synced) store. */
const saveRounds = (rounds: DayRounds) => useDrillStore.setState({ rounds });

const STEPS = [
  {
    title: "Hear the question",
    body: "Each question is shown and read out, the way your instructor asks it in class.",
  },
  {
    title: "Answer before the timer ends",
    body: "Say the answer out loud or in your head. You choose how long the timer runs.",
  },
  {
    title: "Check yourself",
    body: "The answer is shown and read out. Mark whether you knew it, and be strict: half an answer is a miss.",
  },
  {
    title: "Misses come back",
    body: "A question you missed returns later in the round, and sooner next time, until you know it.",
  },
];

export default function TheoryDrillPage() {
  const start = useDrillStore((s) => s.start);
  const rounds = useDrillStore((s) => s.rounds);
  const gate = useSignRounds({
    trainer: "theory-drill",
    rounds,
    save: saveRounds,
    start,
  });

  return (
    <main className="min-h-screen text-ink">
      <div className="mx-auto w-full max-w-3xl px-5 pt-4 pb-20 sm:px-9 sm:pt-6">
        <Link
          to="/theory"
          className="inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-ink-3 outline-none hover:text-ink focus-visible:text-ink"
        >
          <Icon icon={ArrowLeftIcon} size={16} />
          Theory
        </Link>

        <PageHero
          size="md"
          className="px-0 pt-6 pb-8 sm:px-0 sm:pt-8"
          eyebrow="Theory drill"
          title={
            <>
              Theory questions, <em>out loud.</em>
            </>
          }
          lede={`${DRILL_QUESTION_COUNT} questions like the ones driving schools drill. Hear each one, answer before the timer ends, then check yourself.`}
        />

        <div className="dr-rise" style={stagger(1)}>
          <DrillPlayer gate={gate} />
        </div>

        <section aria-labelledby="drill-how" className="mt-12 grid gap-4">
          <h2
            id="drill-how"
            className="m-0 font-headline text-[26px] leading-tight font-normal tracking-tight text-ink"
          >
            How the drill works
          </h2>
          <ol className="m-0 grid list-none gap-3 p-0">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-paper-2 font-mono text-[13px] font-bold text-ink-2">
                  {i + 1}
                </span>
                <div className="grid gap-0.5">
                  <span className="text-[15px] font-semibold text-ink">
                    {step.title}
                  </span>
                  <span className="text-[14.5px] leading-relaxed text-ink-2">
                    {step.body}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
