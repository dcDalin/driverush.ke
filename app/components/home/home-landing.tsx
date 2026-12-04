/**
 * Home on a first visit: a landing page that leads with the Model Town
 * Board, because the board is what learners and driving schools value and
 * pay for most (owner, 2026-12-03: the board first, then the road signs,
 * 3D and chart, then theory).
 *
 * One thing to do: the board's picture and one button, "Start free",
 * which creates the account first (owner, 2026-12-04: accounts are
 * required; nobody plays signed out), then goes straight to level 1.
 *
 * Under it, in this order and nothing else: how the board course works,
 * the road signs (both trainers), theory's first question as a picture of
 * what a lesson asks (theory on), what is free and what the pass opens
 * (`PassCompare`), and the button again. The schools on the board follow
 * (`home.tsx`). A signed-in learner never sees this page: `/` sends them
 * to `/home` before it paints (`home.tsx`). See `docs/home.md`.
 */
import * as React from "react";
import { Link } from "react-router";

import { SponsorCredit } from "~/components/board/sponsor-credit";
import { useCourseStart } from "~/components/board/use-course-start";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, PlayIcon } from "~/components/brand/icons";
import { SignTrainerList } from "~/components/brand/sign-trainer-list";
import { CourseStart } from "~/components/course/course-start";
import { JunctionRoad } from "~/components/lesson/custom/junction-road";
import { PageHero } from "~/components/page/page-hero";
import { PageSection } from "~/components/page/page-section";
import { PassCompare } from "~/components/pass/compare";
import { Button } from "~/components/ui/button";
import { lessonPath, theoryLessons } from "~/content/theory/course";
import { analytics } from "~/lib/analytics";
import { signInHref, signUpHref } from "~/lib/auth/hrefs";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { freeLabel } from "~/lib/board/free-copy";
import { posterSchool } from "~/lib/board/poster";
import { paywallOn } from "~/lib/board/use-paywall";
import { HOME_DEMO } from "~/lib/lesson/home-demo";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { SIGN_COUNT } from "~/lib/road-signs";
import { ROUND_SIZE } from "~/lib/trainer-rounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

type Surface = "hero" | "closing" | "sticky";

export function HomeLanding() {
  // Level 1, after the account is made: read here (not hard-wired) so the
  // address is the one every other Start on the site uses.
  const board = useCourseStart();
  const href = signUpHref(board.href);
  const start = (surface: Surface) =>
    analytics.homeCtaClicked({ cta: "start_board", surface, answered: false });

  return (
    <>
      <Hero href={href} onStart={() => start("hero")} />
      <HowItWorks />
      <Signs />
      {theoryOn() ? <Theory /> : null}
      {paywallOn() ? <Price /> : null}
      <Closing href={href} onStart={() => start("closing")} />
      <StickyStart href={href} onStart={() => start("sticky")} />
    </>
  );
}

// ---- the hero: the board, one button -----------------------------------------

function Hero({ href, onStart }: { href: string; onStart: () => void }) {
  return (
    <PageHero
      eyebrow={<>For your NTSA test · {freeLabel()} · Free account</>}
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
            label="Start free"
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
        <Button asChild variant="quiet">
          <Link
            to={signInHref("/home")}
            onClick={() =>
              analytics.homeCtaClicked({
                cta: "sign_in",
                surface: "hero",
                answered: false,
              })
            }
          >
            I already have an account
          </Link>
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
        "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-surface/95 px-5 py-2.5 backdrop-blur-sm transition-[opacity,transform] duration-200 md:hidden",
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
        Start free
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
 * What a theory lesson asks, shown, not played (owner, 2026-12-04: nobody
 * plays signed out): the road, the first question and its answers, and a
 * button that makes the account and opens lesson 1. Third on the page, so
 * its button is a quiet one: the board keeps the page's one rush button.
 */
function Theory() {
  const lesson = useFirstLesson();
  return (
    <PageSection
      id="home-theory"
      width="narrow"
      title={
        <>
          And the theory, <em>one decision at a time.</em>
        </>
      }
      lede="Short lessons you play, not read: a real Kenyan road and what you would do on it."
    >
      <section
        aria-label="The first theory question"
        className="mx-auto grid w-full max-w-xl gap-4 rounded-3xl border border-line bg-surface p-4 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5"
      >
        <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
          Lesson 1 · {lesson.title}
        </p>
        <JunctionRoad sign="stop" outcome={null} runKey="home-idle" boda />
        <p className="m-0 text-[19px] leading-snug font-semibold text-ink">
          {HOME_DEMO.prompt}
        </p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {HOME_DEMO.options.map((option) => (
            <li
              key={option.outcome}
              className="rounded-2xl border-2 border-line bg-tile px-4 py-3 text-[16px] leading-snug font-semibold text-ink-2"
            >
              {option.label}
            </li>
          ))}
        </ul>
        <Button asChild variant="paper" size="lg" className="rounded-full">
          <Link
            to={signUpHref(lesson.href)}
            onClick={() =>
              analytics.homeCtaClicked({
                cta: "start_lesson",
                surface: "theory",
                answered: false,
              })
            }
          >
            Answer it in lesson 1
            <Icon icon={ArrowRightIcon} size={16} />
          </Link>
        </Button>
        <p className="m-0 text-center text-[13.5px] text-ink-3">
          About {HOME_DEMO.minutes} minutes · a free account first
        </p>
      </section>
    </PageSection>
  );
}

// ---- what is free, and what the pass opens --------------------------------------------

function Price() {
  return (
    <PageSection
      id="home-price"
      title={
        <>
          Free to start. <em>Pay when you&apos;re ready.</em>
        </>
      }
      lede="Drive the first units before anyone asks you for anything. One pass opens the rest of the course, paid once by M-Pesa or card."
    >
      <PassCompare className="mx-auto max-w-3xl" />
      <div className="mt-6 flex justify-center">
        <Button asChild variant="quiet">
          <Link
            to={signUpHref("/pass")}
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
          {freeLabel()}. A free account, then you&apos;re driving.
        </p>
        <StartButton href={href} onStart={onStart} />
      </div>
    </PageSection>
  );
}
