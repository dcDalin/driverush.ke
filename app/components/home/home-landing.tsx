/**
 * Home on a first visit: a landing page that leads with the Model Town
 * Board, because the board is what learners and driving schools value and
 * pay for most (owner, 2026-12-03: the board first, then the road signs,
 * 3D and chart, then theory).
 *
 * One thing to do, and it is the product: the board's picture and one
 * button, "Start level 1", straight into the game. No account is asked
 * for; that comes later, as a way to keep progress.
 *
 * Under it, in this order and nothing else: how the board course works,
 * the road signs (both trainers, each a tap from a first sign), theory
 * with its first question playable (theory on), what is free and what the
 * pass opens (passes on), and the button again. The schools on the board
 * follow (`home.tsx`).
 *
 * The pattern is Duolingo's and Brilliant's (one action, the product
 * before the pitch, sign-up after the first win); see `docs/home.md`.
 */
import * as React from "react";
import { Link } from "react-router";

import { SponsorCredit } from "~/components/board/sponsor-credit";
import { useCourseStart } from "~/components/board/use-course-start";
import { Icon } from "~/components/brand/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  PlayIcon,
} from "~/components/brand/icons";
import { SignTrainerList } from "~/components/brand/sign-trainer-list";
import { CourseStart } from "~/components/course/course-start";
import { JunctionRoad } from "~/components/lesson/custom/junction-road";
import { PageHero } from "~/components/page/page-hero";
import { PageSection } from "~/components/page/page-section";
import { Button } from "~/components/ui/button";
import { lessonPath, theoryLessons } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { freeLabel } from "~/lib/board/free-copy";
import { FREE_LEVELS } from "~/lib/board/paywall";
import { posterSchool } from "~/lib/board/poster";
import { passesOn } from "~/lib/board/use-paywall";
import { HOME_DEMO, seedHomeDemo } from "~/lib/lesson/home-demo";
import { loadLesson } from "~/lib/lesson/lesson-modules";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { FREE_CHAPTERS } from "~/lib/lesson/theory-paywall";
import { SIGN_COUNT } from "~/lib/road-signs";
import { BUZZ, buzz } from "~/lib/sounds";
import { ROUND_SIZE } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

type Surface = "hero" | "closing" | "sticky";

export function HomeLanding() {
  // A first visit: level 1. Read here (not hard-wired) so the address is
  // the one every other Start on the site uses.
  const board = useCourseStart();
  const start = (surface: Surface) =>
    analytics.homeCtaClicked({ cta: "start_board", surface, answered: false });

  return (
    <>
      <Hero href={board.href} onStart={() => start("hero")} />
      <HowItWorks />
      <Signs />
      {theoryOn() ? <Theory /> : null}
      {passesOn() ? <Price /> : null}
      <Closing href={board.href} onStart={() => start("closing")} />
      <StickyStart href={board.href} onStart={() => start("sticky")} />
    </>
  );
}

// ---- the hero: the board, one button -----------------------------------------

function Hero({ href, onStart }: { href: string; onStart: () => void }) {
  const show = useSignInSheet((s) => s.show);
  return (
    <PageHero
      eyebrow={<>For your NTSA test · {freeLabel()} · No account needed</>}
      title={
        <span id="home-title">
          Pass the Model Town Board. <em>Drive it yourself.</em>
        </span>
      }
      lede="The board from your driving school, on your phone. Break a rule and you're told which one."
    >
      {/* `#try-now`: where older links to the home page's first step land. */}
      <div
        id="try-now"
        className="grid scroll-mt-24 justify-items-center gap-3"
      >
        <div id="home-next" className="w-full scroll-mb-24">
          <CourseStart
            course="board"
            href={href}
            label="Start level 1"
            onStart={onStart}
            // Shallow on a wide screen, so the button stays above the fold.
            pictureClassName="aspect-[2/1] sm:aspect-[3/1] lg:aspect-[7/2]"
          >
            <p className="m-0 text-center text-[13.5px] text-ink-3">
              Level 1 is your first drive. {COURSE_LEVELS.length} levels to the
              mock test.
            </p>
            {/* Whose car is in the picture: the school on the board today. */}
            <SponsorCredit
              sponsor={posterSchool()}
              lead="Car by"
              place="course"
              className="justify-center text-ink-3"
            />
          </CourseStart>
        </div>
        <Button
          type="button"
          variant="quiet"
          onClick={() => {
            analytics.homeCtaClicked({
              cta: "sign_in",
              surface: "hero",
              answered: false,
            });
            show("account");
          }}
        >
          I already have an account
        </Button>
      </div>
    </PageHero>
  );
}

/**
 * On a phone, the page's one button again, above the tab bar, once the
 * hero's own has scrolled away: wherever a visitor has read to, starting
 * is one tap. From `md` up the top bar's button does this.
 */
function StickyStart({ href, onStart }: { href: string; onStart: () => void }) {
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
        onStart={onStart}
        tabIndex={shown ? undefined : -1}
      />
    </div>
  );
}

function StartButton({
  href,
  onStart,
  tabIndex,
}: {
  href: string;
  onStart: () => void;
  tabIndex?: number;
}) {
  return (
    <Button
      asChild
      variant="rush"
      size="lg"
      className="w-full rounded-full sm:w-auto sm:min-w-72"
    >
      <Link
        prefetch={linkPrefetch()}
        to={href}
        onClick={onStart}
        tabIndex={tabIndex}
      >
        <Icon icon={PlayIcon} size={18} />
        Start level 1
      </Link>
    </Button>
  );
}

// ---- how the board course works ------------------------------------------------

const STEPS = [
  {
    title: "Drive the task",
    line: "The tasks an examiner sets, on the board you are tested on: which lane, which way round, where to park.",
  },
  {
    title: "Hear the rule you broke",
    line: "Take a wrong lane or skip a give-way and you're told which rule, right there, so the mistake is not made twice.",
  },
  {
    title: "Sit the mock test",
    line: "Five mixed tasks at the end of the course, so test day at the board holds no surprises.",
  },
] as const;

function HowItWorks() {
  return (
    <PageSection
      id="home-how"
      title={
        <>
          How the board <em>works</em>
        </>
      }
    >
      <ol className="m-0 grid list-none gap-4 p-0 md:grid-cols-3 md:gap-5">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className="grid content-start gap-3 rounded-3xl border border-line bg-surface p-6 shadow-[0_2px_0_0_var(--color-paper-lip)]"
          >
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-full bg-paper-2 font-headline text-[22px] text-ink"
            >
              {i + 1}
            </span>
            <strong className="font-display text-[20px] leading-tight font-semibold text-ink">
              {step.title}
            </strong>
            <span className="text-[15.5px] leading-relaxed text-ink-3">
              {step.line}
            </span>
          </li>
        ))}
      </ol>
    </PageSection>
  );
}

// ---- second: the road signs -------------------------------------------------------

function Signs() {
  return (
    <PageSection
      id="home-signs"
      width="narrow"
      title={
        <>
          Then the signs. <em>All {SIGN_COUNT} of them.</em>
        </>
      }
      lede={`Kenyan road signs, two ways: spin each one in 3D, or name it on the Pelican chart. Free, ${ROUND_SIZE} at a time.`}
    >
      <SignTrainerList className="mx-auto max-w-xl text-left" />
    </PageSection>
  );
}

// ---- third: theory, its first question playable --------------------------------------

/** Lesson 1: where theory's way in goes. */
function useFirstLesson() {
  const first = theoryLessons()[0];
  return {
    href: first ? lessonPath(first.chapter, first.lesson) : "/theory",
    file: first?.lesson.file ?? null,
    title: first?.lesson.title ?? "Lesson 1",
  };
}

/**
 * Theory's first question, answered where it is shown: pick and the road
 * plays it out, as every lesson does. "Keep going" hands the answer to the
 * lesson, which opens at its second block. Third on the page, so its
 * button is a quiet one: the board keeps the page's one rush button.
 */
function Theory() {
  const lesson = useFirstLesson();
  const [choice, setChoice] = React.useState<number | null>(null);
  const shown = React.useRef(0);
  const picked = choice === null ? null : HOME_DEMO.options[choice];
  const right = picked?.outcome === "stop";

  React.useEffect(() => {
    shown.current = performance.now();
  }, []);

  const answer = (i: number) => {
    if (choice !== null) return;
    setChoice(i);
    const option = HOME_DEMO.options[i];
    if (!option) return;
    buzz(option.outcome === "stop" ? BUZZ.right : BUZZ.miss);
    analytics.homeDemoAnswered({
      choice: option.outcome,
      ms: Math.round(performance.now() - shown.current),
    });
  };

  const go = () => {
    analytics.homeCtaClicked({
      cta: choice === null ? "start_lesson" : "keep_going",
      surface: "theory",
      answered: choice !== null,
    });
    // The lesson page waits for the same chunk before its player starts,
    // so the answer is handed over as it lands rather than dropped.
    if (choice !== null && lesson.file) {
      const pick = choice;
      void loadLesson(lesson.file)
        .then((mod) => seedHomeDemo(mod.blocks, pick))
        .catch(() => {});
    }
  };

  return (
    <PageSection
      id="home-theory"
      width="narrow"
      title={
        <>
          And the theory, <em>one decision at a time.</em>
        </>
      }
      lede="Short lessons you play, not read: a real Kenyan road and what you would do on it. Try the first question here."
    >
      <section
        aria-label="Try the first theory question"
        className="mx-auto grid w-full max-w-xl gap-4 rounded-3xl border border-line bg-surface p-4 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5"
      >
        <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
          Lesson 1 · {lesson.title}
        </p>
        <JunctionRoad
          sign="stop"
          outcome={picked?.outcome ?? null}
          runKey={`home-${choice ?? "idle"}`}
          boda
        />
        <p className="m-0 text-[19px] leading-snug font-semibold text-ink">
          {HOME_DEMO.prompt}
        </p>
        <div role="group" aria-label="Your answer" className="grid gap-3">
          {HOME_DEMO.options.map((option, i) => {
            const mine = choice === i;
            return (
              <Button
                key={option.outcome}
                type="button"
                variant="paper"
                aria-pressed={mine}
                disabled={choice !== null}
                onClick={() => answer(i)}
                className={cn(
                  "h-auto min-h-14 w-full justify-start gap-3 border-2 bg-tile px-4 py-3 text-left text-[16.5px] leading-snug font-semibold whitespace-normal lip-tile hover:bg-tile-hover disabled:opacity-100",
                  mine &&
                    (right
                      ? "border-success-line bg-tile-right text-success-strong lip-tile-right"
                      : "border-danger-line bg-tile-wrong text-danger-strong lip-tile-wrong"),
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
                "dr-rise m-0 rounded-2xl border px-4 py-3 text-[15.5px] leading-snug text-ink",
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
        <Button asChild variant="paper" size="lg" className="rounded-full">
          <Link prefetch={linkPrefetch()} to={lesson.href} onClick={go}>
            {picked ? "Keep going" : "Start lesson 1"}
            <Icon icon={ArrowRightIcon} size={16} />
          </Link>
        </Button>
        <p className="m-0 text-center text-[13.5px] text-ink-3">
          About {HOME_DEMO.minutes} minutes
          {picked ? " · the lesson goes on from your answer" : ""}
        </p>
      </section>
    </PageSection>
  );
}

// ---- what is free, and what the pass opens --------------------------------------------

function Price() {
  const free = [
    `Levels 1 to ${FREE_LEVELS} of the board`,
    "One mock test",
    `All ${SIGN_COUNT} road signs, in 3D and on the chart`,
    ...(theoryOn() ? [`Theory chapters 1 to ${FREE_CHAPTERS}`] : []),
  ];
  const full = [
    `All ${COURSE_LEVELS.length} levels of the board`,
    "Every mock test",
    ...(theoryOn() ? ["Every theory lesson"] : []),
  ];
  return (
    <PageSection
      id="home-price"
      title={
        <>
          Free to start. <em>Pay when you&apos;re ready.</em>
        </>
      }
      lede="Drive the first levels before anyone asks you for anything. One pass opens the rest of the course for 60 days, paid once by M-Pesa or card."
    >
      <div className="mx-auto grid max-w-3xl gap-4 text-left md:grid-cols-2 md:gap-5">
        <PriceCard title="Free" line="No account needed" items={free} />
        <PriceCard
          title="The full course"
          line="A 60-day pass, on your own or through your driving school"
          items={full}
          strong
        />
      </div>
      <div className="mt-6 flex justify-center">
        <Button asChild variant="quiet">
          <Link
            to="/pass"
            onClick={() =>
              analytics.passOfferClicked({ surface: "home", signed_in: false })
            }
          >
            See what a pass costs
            <Icon icon={ArrowRightIcon} size={15} />
          </Link>
        </Button>
      </div>
    </PageSection>
  );
}

function PriceCard({
  title,
  line,
  items,
  strong,
}: {
  title: string;
  line: string;
  items: readonly string[];
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid content-start gap-4 rounded-3xl border bg-surface p-6 shadow-[0_3px_0_0_var(--color-paper-lip)]",
        strong ? "border-rush/60" : "border-line",
      )}
    >
      <div className="grid gap-1">
        <strong className="font-display text-[22px] leading-tight font-bold text-ink">
          {title}
        </strong>
        <span className="text-[14.5px] text-ink-3">{line}</span>
      </div>
      <ul className="m-0 grid list-none gap-2.5 p-0">
        {items.map((item) => (
          <li
            key={item}
            className="flex items-start gap-2.5 text-[15.5px] leading-snug text-ink"
          >
            <Icon
              icon={CheckIcon}
              size={16}
              className="mt-0.5 shrink-0 text-success-strong"
            />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- the button again ----------------------------------------------------------------

function Closing({ href, onStart }: { href: string; onStart: () => void }) {
  return (
    <PageSection id="home-closing-section">
      <div className="grid justify-items-center gap-5 rounded-3xl border border-line bg-surface px-6 py-12 text-center shadow-[0_3px_0_0_var(--color-paper-lip)] md:py-16">
        <h2
          id="home-closing"
          className="m-0 max-w-[18ch] font-headline text-[clamp(32px,5vw,52px)] leading-[1.05] font-normal tracking-tight text-ink [&_em]:text-rush [&_em]:italic"
        >
          Your first drive is <em>one tap away.</em>
        </h2>
        <p className="m-0 text-[16.5px] text-ink-3">
          {freeLabel()}. No account needed to start.
        </p>
        <StartButton href={href} onStart={onStart} />
      </div>
    </PageSection>
  );
}
