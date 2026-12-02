/**
 * Home on a first visit, with theory on: a landing page with one thing to
 * do, and that thing is the product.
 *
 * The page opens on the first question of the first lesson, playable where
 * you land (`HOME_DEMO`): pick an answer and the road plays it out, as
 * every lesson does. One button goes on from there ("Start lesson 1",
 * then "Keep going" once answered, which carries the answer into the
 * lesson so nothing is asked twice). No account is asked for: that comes
 * later, as a way to keep progress.
 *
 * Under it, in this order and nothing else: the three courses as one
 * family of tiles (other ways in, not three more buttons), how a lesson
 * works, what it is built on, and the button again.
 *
 * The pattern is Duolingo's and Brilliant's (one action, the product
 * before the pitch, sign-up after the first lesson); the research is
 * summed up in `docs/home.md`.
 */
import * as React from "react";
import { Link } from "react-router";

import { useCourseStart } from "~/components/board/use-course-start";
import { Icon } from "~/components/brand/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  PlayIcon,
} from "~/components/brand/icons";
import { JunctionRoad } from "~/components/lesson/custom/junction-road";
import { Button } from "~/components/ui/button";
import { lessonPath, theoryLessons } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { passesOn } from "~/lib/board/use-paywall";
import { HOME_DEMO, seedHomeDemo } from "~/lib/lesson/home-demo";
import { loadLesson } from "~/lib/lesson/lesson-modules";
import type { LessonModule } from "~/lib/lesson/lesson-types";
import { SIGN_COUNT, SIGN_GAMES } from "~/lib/road-signs";
import { BUZZ, buzz } from "~/lib/sounds";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

import { CourseTile } from "./course-tile";

/** Lesson 1: where the page's one button goes. */
function useFirstLesson() {
  const first = theoryLessons()[0];
  return {
    href: first ? lessonPath(first.chapter, first.lesson) : "/theory",
    file: first?.lesson.file ?? null,
    title: first?.lesson.title ?? "Lesson 1",
  };
}

/** "Free" while every lesson is, "Free to start" once passes are on sale. */
function freeWord() {
  return passesOn() ? "Free to start" : "Free";
}

export function HomeLanding() {
  const lesson = useFirstLesson();
  const [choice, setChoice] = React.useState<number | null>(null);
  const opened = React.useRef(0);
  const loaded = React.useRef<LessonModule | null>(null);

  React.useEffect(() => {
    opened.current = performance.now();
  }, []);

  // The lesson's own chunk, fetched while the visitor reads: the button
  // then opens it at once, and the answer given here can be handed to it.
  React.useEffect(() => {
    if (!lesson.file) return;
    let live = true;
    void loadLesson(lesson.file)
      .then((mod) => {
        if (live) loaded.current = mod;
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [lesson.file]);

  const answer = (i: number) => {
    if (choice !== null) return;
    setChoice(i);
    // On a phone what happened, and the button on from it, land under the
    // fold: bring them up once they are drawn. The road stays in view.
    requestAnimationFrame(() => {
      document
        .getElementById("home-next")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    const picked = HOME_DEMO.options[i];
    if (!picked) return;
    buzz(picked.outcome === "stop" ? BUZZ.right : BUZZ.miss);
    analytics.homeDemoAnswered({
      choice: picked.outcome,
      ms: Math.round(performance.now() - opened.current),
    });
  };

  /** The page's one button, wherever it is pressed. */
  const start = (surface: "hero" | "closing" | "sticky") => {
    const answered = choice !== null;
    if (choice !== null) {
      if (loaded.current) {
        seedHomeDemo(loaded.current.blocks, choice);
      } else if (lesson.file) {
        // Pressed before the lesson's chunk arrived (a quick tap, a slow
        // phone): the lesson page waits for the same chunk before its
        // player starts, so the answer is handed over as it lands rather
        // than dropped.
        const picked = choice;
        void loadLesson(lesson.file)
          .then((mod) => seedHomeDemo(mod.blocks, picked))
          .catch(() => {});
      }
    }
    analytics.homeCtaClicked({
      cta: answered ? "keep_going" : "start_lesson",
      surface,
      answered,
    });
  };

  return (
    <>
      <Hero
        lesson={lesson}
        choice={choice}
        onAnswer={answer}
        onStart={() => start("hero")}
      />
      <Courses lessonHref={lesson.href} />
      <HowItWorks />
      <BuiltOn />
      <Closing
        href={lesson.href}
        answered={choice !== null}
        onStart={() => start("closing")}
      />
      <StickyStart
        href={lesson.href}
        answered={choice !== null}
        onStart={() => start("sticky")}
      />
    </>
  );
}

// ---- the hero: the first question, playable ------------------------------------

function Hero({
  lesson,
  choice,
  onAnswer,
  onStart,
}: {
  lesson: { href: string; title: string };
  choice: number | null;
  onAnswer: (i: number) => void;
  onStart: () => void;
}) {
  const show = useSignInSheet((s) => s.show);
  const picked = choice === null ? null : HOME_DEMO.options[choice];
  const right = picked?.outcome === "stop";

  return (
    <section
      id="try-now"
      aria-labelledby="home-title"
      className="mx-auto grid w-full max-w-6xl gap-x-12 gap-y-5 px-5 pt-5 pb-10 sm:px-9 md:grid-cols-[minmax(0,1fr)_minmax(0,440px)] md:items-center md:pt-12 md:pb-16"
    >
      <div className="grid gap-3 md:gap-5">
        <p className="m-0 font-sans text-[10.5px] font-semibold tracking-wider text-ink-3 uppercase md:text-[11.5px]">
          For your NTSA test · {freeWord()} · No account needed
        </p>
        {/* Everything in the hero is there from the first frame: no entry
            animation holds the headline, the question or its road back
            (they are what the page is judged by while it loads). */}
        <h1
          id="home-title"
          className="m-0 font-display text-[clamp(30px,8.4vw,64px)] leading-[0.95] font-semibold tracking-tighter text-ink"
        >
          Pass your driving test.{" "}
          <span className="text-rush">Learn it by doing.</span>
        </h1>
        <p className="m-0 max-w-[34rem] text-[16px] leading-snug text-ink-2 md:text-[19px]">
          Short lessons you play, not read: a real Kenyan road, one decision at
          a time. Try the first one<span className="md:hidden">:</span>
          <span className="hidden md:inline">, right here.</span>
        </p>
        {/* From `md` up the button sits with the words; on a phone it is
            under the question, where the thumb is. */}
        <div className="hidden md:block">
          <StartButton
            href={lesson.href}
            answered={choice !== null}
            onStart={onStart}
          />
          <p className="m-0 mt-3 text-[14px] text-ink-3">
            Lesson 1: {lesson.title} · about {HOME_DEMO.minutes} minutes
          </p>
          <Button
            type="button"
            variant="quiet"
            className="mt-2 px-0"
            onClick={() => {
              analytics.homeCtaClicked({
                cta: "sign_in",
                surface: "hero",
                answered: choice !== null,
              });
              show("account");
            }}
          >
            I already have an account
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:rounded-soft md:border md:border-ink/20 md:bg-surface md:p-4">
        <JunctionRoad
          sign="stop"
          outcome={picked?.outcome ?? null}
          runKey={`home-${choice ?? "idle"}`}
          boda
        />
        <p className="m-0 text-[17px] leading-snug font-semibold text-ink md:text-[18px]">
          {HOME_DEMO.prompt}
        </p>
        <div role="group" aria-label="Your answer" className="grid gap-2.5">
          {HOME_DEMO.options.map((option, i) => {
            const mine = choice === i;
            return (
              <Button
                key={option.outcome}
                type="button"
                variant="paper"
                aria-pressed={mine}
                disabled={choice !== null}
                onClick={() => onAnswer(i)}
                className={cn(
                  "h-auto min-h-13 w-full justify-start gap-3 border-2 px-4 py-3 text-left text-[16px] leading-snug font-semibold whitespace-normal disabled:opacity-100",
                  mine &&
                    (right
                      ? "border-success-line bg-success-soft text-success-strong"
                      : "border-danger-line bg-danger-soft text-danger-strong"),
                  choice !== null && !mine && "text-ink-3",
                )}
              >
                <span className="min-w-0 flex-1">{option.label}</span>
                {mine ? (
                  <Icon icon={right ? CheckIcon : CloseIcon} size={18} />
                ) : null}
              </Button>
            );
          })}
        </div>
        {/* What happened, in the lesson's own words. Said to a screen
            reader as it appears. */}
        <div aria-live="polite">
          {picked ? (
            <p
              className={cn(
                "dr-rise m-0 rounded-soft border px-3.5 py-3 text-[15px] leading-snug text-ink",
                right
                  ? "border-success-line bg-success-soft"
                  : "border-danger-line bg-danger-soft",
              )}
            >
              <strong className="font-bold">{picked.title}</strong>{" "}
              {picked.because}
            </p>
          ) : null}
        </div>
        <div id="home-next" className="grid scroll-mb-24 gap-2 md:hidden">
          <StartButton
            href={lesson.href}
            answered={choice !== null}
            onStart={onStart}
          />
          <p className="m-0 text-center text-[13.5px] text-ink-3">
            Lesson 1: {lesson.title} · about {HOME_DEMO.minutes} minutes
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * On a phone, the page's one button again, above the tab bar, once the
 * hero's own has scrolled away: wherever a visitor has read to, starting
 * is one tap. From `md` up the top bar's button does this.
 */
function StickyStart({
  href,
  answered,
  onStart,
}: {
  href: string;
  answered: boolean;
  onStart: () => void;
}) {
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    const hero = document.getElementById("home-next");
    const closing = document.getElementById("home-closing");
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<Element, IntersectionObserverEntry>();
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) seen.set(entry.target, entry);
      const top = seen.get(hero);
      // Gone off the top (not still to come), and the closing button is
      // not on screen saying the same thing.
      const past = Boolean(
        top && !top.isIntersecting && top.boundingClientRect.top < 0,
      );
      const end = closing ? seen.get(closing)?.isIntersecting : false;
      setShown(past && !end);
    });
    io.observe(hero);
    if (closing) io.observe(closing);
    return () => io.disconnect();
  }, []);
  return (
    <div
      aria-hidden={!shown}
      className={cn(
        "fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-surface/95 px-5 py-2.5 backdrop-blur-sm transition-[opacity,transform] duration-200 md:hidden",
        shown
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-2 opacity-0",
      )}
    >
      <StartButton
        href={href}
        answered={answered}
        onStart={onStart}
        tabIndex={shown ? undefined : -1}
      />
    </div>
  );
}

function StartButton({
  href,
  answered,
  onStart,
  className,
  tabIndex,
}: {
  href: string;
  answered: boolean;
  onStart: () => void;
  className?: string;
  tabIndex?: number;
}) {
  return (
    <Button
      asChild
      variant="rush"
      size="lg"
      className={cn("w-full md:w-auto md:min-w-64", className)}
    >
      <Link
        prefetch={linkPrefetch()}
        to={href}
        onClick={onStart}
        tabIndex={tabIndex}
      >
        <Icon icon={answered ? ArrowRightIcon : PlayIcon} size={18} />
        {answered ? "Keep going" : "Start lesson 1"}
      </Link>
    </Button>
  );
}

// ---- the three courses ---------------------------------------------------------

function SectionTitle({
  id,
  title,
  line,
}: {
  id: string;
  title: string;
  line?: string;
}) {
  return (
    <header className="mb-4 grid gap-1.5 md:mb-6">
      <h2
        id={id}
        className="m-0 font-display text-[clamp(22px,5.4vw,34px)] leading-none font-semibold tracking-tight text-ink"
      >
        {title}
      </h2>
      {line ? (
        <p className="m-0 max-w-[40rem] text-[15px] leading-snug text-ink-2 md:text-[16.5px]">
          {line}
        </p>
      ) : null}
    </header>
  );
}

function Courses({ lessonHref }: { lessonHref: string }) {
  const board = useCourseStart();
  const signsHref = trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs", {
    go: true,
  });
  return (
    <section
      aria-labelledby="home-courses"
      className="mx-auto w-full max-w-6xl px-5 pb-12 sm:px-9 md:pb-16"
    >
      <SectionTitle
        id="home-courses"
        title="Three courses. One test."
        line="Everything the NTSA test asks, each learnt the way it is tested. Start with any of them."
      />
      <div className="grid gap-3 md:grid-cols-3 md:gap-4">
        <CourseTile
          course="theory"
          title="Driving theory"
          line="The rules of the road, as situations you decide in."
          action="Start lesson 1"
          href={lessonHref}
          surface="first_visit"
        />
        <CourseTile
          course="board"
          title="Model Town Board"
          line={`Drive the examiner's board: lanes, the roundabout, routes and parking. ${COURSE_LEVELS.length} levels.`}
          action={board.label}
          href={board.href}
          surface="first_visit"
        />
        <CourseTile
          course="signs"
          title="Road signs"
          line={`All ${SIGN_COUNT} Kenyan road signs, learnt ${ROUND_SIZE} at a time.`}
          action={`Start ${ROUND_SIZE} signs`}
          href={signsHref}
          surface="first_visit"
        />
      </div>
    </section>
  );
}

// ---- how a lesson works ----------------------------------------------------------

const STEPS = [
  {
    title: "You decide",
    line: "Every lesson opens on a real situation and asks what you would do. No reading first.",
  },
  {
    title: "The road shows you",
    line: "Right or wrong, you watch what happens next, and why the rule is the rule.",
  },
  {
    title: "It stays",
    line: "What you miss comes back in Review until you get it right without thinking.",
  },
] as const;

function HowItWorks() {
  return (
    <section
      aria-labelledby="home-how"
      className="border-y border-line bg-paper-2"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-9 md:py-14">
        <SectionTitle id="home-how" title="How a lesson works" />
        <ol className="m-0 grid list-none gap-5 p-0 md:grid-cols-3 md:gap-8">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-3.5 md:flex-col md:gap-3">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-display text-[16px] font-semibold text-paper"
              >
                {i + 1}
              </span>
              <span className="grid gap-1">
                <strong className="font-display text-[19px] leading-tight font-semibold text-ink">
                  {step.title}
                </strong>
                <span className="text-[15px] leading-snug text-ink-2">
                  {step.line}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ---- what it is built on ------------------------------------------------------------

function BuiltOn() {
  const facts = [
    {
      figure: "NTSA",
      line: "Built on the NTSA Learner Driver Handbook. Every lesson says which page.",
    },
    {
      figure: String(SIGN_COUNT),
      line: "Kenyan road signs, each with its meaning and a way to remember it.",
    },
    {
      figure: String(COURSE_LEVELS.length),
      line: "Levels on the Model Town Board, from your first lane to the mock test.",
    },
  ];
  return (
    <section
      aria-labelledby="home-built"
      className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-9 md:py-14"
    >
      <h2 id="home-built" className="sr-only">
        What DriveRush is built on
      </h2>
      <ul className="m-0 grid list-none gap-6 p-0 md:grid-cols-3 md:gap-8">
        {facts.map((fact) => (
          <li key={fact.figure} className="grid gap-1.5">
            <span className="font-display text-[clamp(34px,9vw,52px)] leading-none font-semibold tracking-tighter text-ink">
              {fact.figure}
            </span>
            <span className="max-w-[22rem] text-[15px] leading-snug text-ink-2">
              {fact.line}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- the button again ----------------------------------------------------------------

function Closing({
  href,
  answered,
  onStart,
}: {
  href: string;
  answered: boolean;
  onStart: () => void;
}) {
  return (
    <section
      aria-labelledby="home-closing"
      className="mx-auto w-full max-w-6xl px-5 pb-12 sm:px-9 md:pb-16"
    >
      <div className="grid justify-items-start gap-4 rounded-soft bg-ink px-5 py-8 text-paper md:grid-cols-[1fr_auto] md:items-center md:px-10 md:py-10">
        <div className="grid gap-1.5">
          <h2
            id="home-closing"
            className="m-0 font-display text-[clamp(24px,6vw,38px)] leading-none font-semibold tracking-tight"
          >
            Your first lesson takes {HOME_DEMO.minutes} minutes.
          </h2>
          <p className="m-0 text-[15.5px] leading-snug opacity-80">
            {freeWord()}. No account needed to start.
          </p>
        </div>
        <StartButton href={href} answered={answered} onStart={onStart} />
      </div>
    </section>
  );
}
