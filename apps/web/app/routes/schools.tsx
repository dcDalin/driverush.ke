/**
 * `/schools`: the page we send a driving school (owner, 2026-12-14), to
 * partner with us. A landing page in the shape of a numbered list (owner:
 * a listicle, not busy), for busy and often older school admins: dark
 * text on plain backgrounds, big type, one idea per reason, the page's one
 * accent (rush) on the WhatsApp button and the thin underlines. Nothing
 * scrolls sideways at any width.
 *
 * In order: the promise and WhatsApp, eight reasons (earn from every
 * learner, pay nothing, your cars on the real 3D board, see who is ready,
 * we set it up, reminders send themselves, learners stay, learners are
 * already here), four steps to start, questions, WhatsApp again, and the
 * team behind Gonasi.
 *
 * Public and prerendered, the same for everyone. Like every public page it
 * never states DriveRush's cut, its default or its range (each school's
 * deal is its own conversation), nor how DriveRush is built. Motion is
 * CSS only (`schools-page.css`), still under reduced motion; the headline
 * has none, so the largest paint is the first one (Lighthouse's LCP).
 */
import "~/components/for-schools/schools-page.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  MailIcon,
  PhoneIcon,
  WhatsappIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link } from "react-router";

import { Accordion, AccordionItem } from "~/components/brand/accordion";
import { PoweredByGonasi } from "~/components/brand/powered-by-gonasi";
import { DashboardPeek } from "~/components/for-schools/dashboard-peek";
import { LiveryPeek } from "~/components/for-schools/livery-peek";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { SCHOOLS_PAGE } from "~/lib/page-titles";
import { breadcrumbLd, graphLd, pageMeta, SITE } from "~/lib/site";

import type { Route } from "./+types/schools";

const PATH = "/schools";
const { title: TITLE, description: DESCRIPTION } = SCHOOLS_PAGE;

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      ogImage: ogCardPath("board"),
      ogImageAlt: ogCardAlt("board"),
    }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "For driving schools", url: PATH },
      ]),
      {
        "@type": "FAQPage",
        mainEntity: QUESTIONS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ),
  ];
}

/** WhatsApp, opened on our number with the first line already written. */
const WHATSAPP = `https://wa.me/${SITE.contact.phone.replace(/^\+/, "")}?text=${encodeURIComponent(
  "Hello DriveRush, we are a driving school and we would like to partner with you.",
)}`;
const CALL = `tel:${SITE.contact.phone}`;
const EMAIL = `mailto:${SITE.contact.email}?subject=${encodeURIComponent(
  "Partnering with DriveRush",
)}`;

/**
 * A big title: one heavy sans, dark on plain (the people reading are often
 * older: clear contrast, no decoration). The phrase that matters is
 * underlined with a thin line of rush.
 */
const BIG =
  "m-0 font-display font-extrabold tracking-[-0.03em] text-balance break-words text-ink [&_em]:not-italic [&_em]:underline [&_em]:decoration-rush [&_em]:decoration-[0.07em] [&_em]:underline-offset-[0.14em] [&_em]:[text-decoration-skip-ink:none]";

const step = (i: number) => ({ "--i": i }) as React.CSSProperties;

export default function Schools() {
  return (
    <main className="flex flex-col overflow-x-clip pb-16 text-ink">
      <Hero />
      <Reasons />
      <Steps />
      <Questions />
      <Closing />
    </main>
  );
}

// ---- talk to us ---------------------------------------------------------------------

function TalkButtons() {
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <Button asChild variant="rush" size="xl" className="sp-ping">
        <a href={WHATSAPP} target="_blank" rel="noopener" data-talk="whatsapp">
          <Icon icon={WhatsappIcon} size={20} />
          Talk to us on WhatsApp
        </a>
      </Button>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-[16px] font-semibold text-ink">
        <a
          href={CALL}
          data-talk="call"
          className="inline-flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline"
        >
          <Icon icon={PhoneIcon} size={16} />
          {SITE.contact.phoneDisplay}
        </a>
        <a
          href={EMAIL}
          data-talk="email"
          className="inline-flex min-h-11 items-center gap-1.5 break-all underline-offset-4 hover:underline"
        >
          <Icon icon={MailIcon} size={16} />
          {SITE.contact.email}
        </a>
      </div>
    </div>
  );
}

// ---- the promise ------------------------------------------------------------------

function Hero() {
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col items-center px-5 pt-12 pb-6 text-center sm:px-9 sm:pt-20">
      <p
        className="sp-in m-0 text-[14px] font-bold tracking-[0.12em] text-ink-2 uppercase"
        style={step(0)}
      >
        For driving schools in Kenya
      </p>
      <h1
        className={cn(
          BIG,
          // No entrance: the page's largest paint, there at first paint.
          "mt-5 max-w-[13ch] text-[clamp(42px,10vw,96px)] leading-[0.95]",
        )}
      >
        Earn from every learner. <em>We do the work.</em>
      </h1>
      <p
        className="sp-in m-0 mt-7 max-w-[32rem] text-[20px] leading-snug text-pretty text-ink-2 sm:text-[23px]"
        style={step(2)}
      >
        Eight reasons your school should join DriveRush, the NTSA test app your
        learners practise on.
      </p>
      <div className="sp-in mt-9 flex w-full justify-center" style={step(3)}>
        <TalkButtons />
      </div>
    </section>
  );
}

// ---- the reasons ------------------------------------------------------------------

type Reason = {
  title: React.ReactNode;
  line: React.ReactNode;
  /** A picture or a short list under the words, for the reasons that need one. */
  more?: React.ReactNode;
};

const REASONS: readonly Reason[] = [
  {
    title: "You earn from every learner.",
    line: "Learners pay your monthly pass, at your price. Your share goes to your bank by itself, usually in 2 working days.",
    more: (
      <Ticks
        items={[
          "You set the price, from KES 100 a month",
          "Learners pay by M-PESA or card",
          "DriveRush keeps a share you agree to in writing",
        ]}
      />
    ),
  },
  {
    title: "You pay us nothing.",
    line: "No joining fee. No monthly fee. We only earn when you earn.",
    more: <Bill />,
  },
  {
    title: "Your cars are on the Model Town Board.",
    line: "We copy your cars, paint and roof board onto the 3D board, free. Your learners practise in your colours.",
    more: <LiveryPeek className="sp-reveal mt-2" />,
  },
  {
    title: "You see who is ready for the test.",
    line: "Who practised this week, who is ready, and who is stuck, on one page.",
    more: <DashboardPeek className="sp-reveal mt-2" />,
  },
  {
    title: "We set everything up for you.",
    line: "Your profile, logo, branches and team. You only add your bank and your price.",
  },
  {
    title: "Reminders send themselves.",
    line: "Learners are told before their pass ends, and when they stop practising. Nobody at your school chases anyone.",
  },
  {
    title: "Your learners stay with you.",
    line: "Streaks and your school's own leaderboard bring them back every day, all the way to test day.",
  },
  {
    title: "Your learners are already here.",
    line: "If your school is not on DriveRush, they meet another one first.",
    more: (
      <Ticks
        items={[
          "Learners with no school drive the cars of the schools on DriveRush",
          "After the mock test, the board says “Book lessons with” a school on DriveRush",
          "“Find my school” only lists schools on DriveRush",
        ]}
      />
    ),
  },
];

function Reasons() {
  return (
    <section
      aria-label="Eight reasons to join DriveRush"
      className="mx-auto w-full max-w-3xl px-5 sm:px-9"
    >
      <ol className="m-0 list-none p-0">
        {REASONS.map((reason, i) => (
          <li
            key={i}
            className="grid gap-5 border-t border-line py-12 first:border-t-0 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:gap-6 sm:py-16"
          >
            <span
              aria-hidden
              className="sp-reveal grid size-14 place-items-center rounded-full bg-ink font-display text-[26px] font-extrabold text-paper sm:size-[4.5rem] sm:text-[32px]"
            >
              {i + 1}
            </span>
            <div className="grid min-w-0 gap-4">
              <h2
                className={cn(
                  BIG,
                  "sp-reveal text-[clamp(30px,5vw,46px)] leading-[1.05]",
                )}
              >
                {reason.title}
              </h2>
              <p className="sp-reveal m-0 max-w-[36rem] text-[19px] leading-relaxed text-ink-2 sm:text-[21px]">
                {reason.line}
              </p>
              {reason.more}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Ticks({ items }: { items: readonly string[] }) {
  return (
    <ul className="sp-reveal m-0 grid list-none gap-3 p-0">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-start gap-3 text-[18px] leading-snug font-medium text-ink"
        >
          <span
            aria-hidden
            className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink text-paper"
          >
            <Icon icon={CheckIcon} size={14} />
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

const BILL = [
  "Setting up your school",
  "Your cars on the 3D board",
  "Your dashboard",
  "Reminders to your learners",
  "Payments to your bank",
  "Help on WhatsApp",
] as const;

/** What a school pays DriveRush: a bill of noughts. */
function Bill() {
  return (
    <div className="sp-reveal w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-7">
      <p className="m-0 mb-3 text-[13px] font-bold tracking-[0.14em] text-ink-2 uppercase">
        Your bill
      </p>
      <ul className="m-0 grid list-none p-0">
        {BILL.map((item) => (
          <li
            key={item}
            className="flex items-baseline justify-between gap-3 border-b border-dashed border-line py-3 text-[17px] font-medium text-ink"
          >
            <span className="min-w-0">{item}</span>
            <span className="shrink-0 font-money text-[16px]">KES 0</span>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-3 pt-4">
        <span className="text-[19px] font-extrabold">Total</span>
        <span className="font-money text-[32px] leading-none font-bold">
          KES 0
        </span>
      </div>
    </div>
  );
}

// ---- four steps ----------------------------------------------------------------------

const STEPS = [
  { title: "WhatsApp us", who: "You" },
  { title: "We set up your school", who: "Us" },
  { title: "Add your bank and price", who: "You" },
  { title: "Invite your learners", who: "You" },
] as const;

function Steps() {
  return (
    <section
      aria-labelledby="schools-steps-title"
      className="mx-auto w-full max-w-3xl border-t border-line px-5 py-14 sm:px-9 sm:py-20"
    >
      <h2
        id="schools-steps-title"
        className={cn(
          BIG,
          "sp-reveal text-center text-[clamp(32px,5.6vw,52px)] leading-[1.02]",
        )}
      >
        Start <em>this week.</em>
      </h2>
      <ol className="m-0 mt-10 grid list-none gap-3 p-0">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="sp-reveal flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4"
          >
            <span className="font-display text-[26px] leading-none font-extrabold tabular-nums">
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 text-[19px] leading-snug font-bold sm:text-[20px]">
              {s.title}
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-3 py-1 text-[13px] font-bold tracking-[0.08em] uppercase",
                s.who === "Us" ? "bg-ink text-paper" : "bg-paper-2 text-ink",
              )}
            >
              {s.who}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---- questions ---------------------------------------------------------------------------

const QUESTIONS: readonly { q: string; a: string }[] = [
  {
    q: "What does it cost us?",
    a: "Nothing. Set-up, your 3D cars and your dashboard are free. When a learner buys your pass, DriveRush keeps a share you agree to in writing. The rest is yours.",
  },
  {
    q: "What can we charge?",
    a: "Any monthly price from KES 100. You can change it any time.",
  },
  {
    q: "How do we get paid?",
    a: "Learners pay by M-PESA or card through Paystack. Paystack pays your share to your bank by itself, usually in 2 working days. We never hold your money.",
  },
  {
    q: "We are not good with computers.",
    a: "That is fine. We set everything up for you. If you get stuck, WhatsApp us.",
  },
  {
    q: "We have more than one branch.",
    a: "Add them all. One dashboard shows every branch.",
  },
];

function Questions() {
  return (
    <section
      aria-labelledby="schools-questions-title"
      className="mx-auto w-full max-w-3xl border-t border-line px-5 py-14 sm:px-9 sm:py-20"
    >
      <h2
        id="schools-questions-title"
        className={cn(
          BIG,
          "sp-reveal text-center text-[clamp(32px,5.6vw,52px)] leading-[1.02]",
        )}
      >
        Questions <em>schools ask.</em>
      </h2>
      <Accordion className="sp-reveal mt-10 text-left [&_summary]:text-[18px]">
        {QUESTIONS.map((item) => (
          <AccordionItem key={item.q} summary={item.q}>
            <span className="text-[17px] text-ink">{item.a}</span>
          </AccordionItem>
        ))}
      </Accordion>
      <div className="mt-6 flex justify-center">
        <Button asChild variant="quiet">
          <Link to="/help">
            Read the help for schools
            <Icon icon={ArrowRightIcon} size={15} />
          </Link>
        </Button>
      </div>
    </section>
  );
}

// ---- WhatsApp again, and who we are -------------------------------------------------------

function Closing() {
  return (
    <section
      aria-labelledby="schools-closing"
      className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-9"
    >
      <div className="sp-reveal grid justify-items-center gap-6 rounded-[2rem] border border-line bg-surface px-5 py-14 text-center shadow-[0_3px_0_0_var(--color-paper-lip)] sm:px-8 md:py-16">
        <h2
          id="schools-closing"
          className={cn(
            BIG,
            "max-w-[14ch] text-[clamp(34px,6vw,60px)] leading-[1]",
          )}
        >
          Be the school <em>learners meet first.</em>
        </h2>
        <p className="m-0 max-w-md text-[19px] leading-snug font-medium text-ink-2 sm:text-[21px]">
          WhatsApp us your school&apos;s name. We do the rest.
        </p>
        <TalkButtons />
      </div>
      <div className="mt-12 grid justify-items-center gap-3 text-center">
        <PoweredByGonasi utmMedium="schools_page" />
        <p className="m-0 max-w-md text-[17px] leading-snug text-ink-2">
          Built by the team behind{" "}
          <strong className="font-bold text-ink">Gonasi</strong>, the Kenyan
          interactive learning app.
        </p>
      </div>
    </section>
  );
}
