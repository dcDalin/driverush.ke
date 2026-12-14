/**
 * `/schools`: the page we send a driving school (owner, 2026-12-14), to
 * partner with us. What a school gets (its own cars on the board, free, the
 * dashboard, its pass at its own price, the set-up done for it), a look at
 * each (a real school's car in 3D, the dashboard over an example class),
 * how we start, the questions schools ask, and one way to talk to us:
 * WhatsApp first, then a call or an email.
 *
 * Public and prerendered, the same for everyone. Like every public page it
 * never states DriveRush's cut, its default or its range (each school's
 * deal is its own conversation), nor how DriveRush is built.
 */
import type * as React from "react";
import { Link } from "react-router";

import { Accordion, AccordionItem } from "~/components/brand/accordion";
import { Icon } from "~/components/brand/icon";
import {
  ArrowRightIcon,
  BellIcon,
  ChartIcon,
  CheckIcon,
  FlameIcon,
  type IconDef,
  LearnerIcon,
  MailIcon,
  PeopleIcon,
  PhoneIcon,
  PinIcon,
  SchoolIcon,
  StarIcon,
  TrophyIcon,
  WalletIcon,
  WhatsappIcon,
} from "~/components/brand/icons";
import { PoweredByGonasi } from "~/components/brand/powered-by-gonasi";
import { DashboardPeek } from "~/components/for-schools/dashboard-peek";
import { LiveryPeek } from "~/components/for-schools/livery-peek";
import { PageHero } from "~/components/page/page-hero";
import { PageSection } from "~/components/page/page-section";
import { Button } from "~/components/ui/button";
import { THEORY_COURSE } from "~/content/theory/course";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { SCHOOLS_PAGE } from "~/lib/page-titles";
import { SIGN_COUNT } from "~/lib/road-signs";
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

export default function Schools() {
  return (
    <main className="flex flex-col pb-16 text-ink">
      <Hero />
      <Already />
      <Earn />
      <Free />
      <Gets />
      <Grows />
      <Livery />
      <Dashboard />
      <Learners />
      <Steps />
      <MadeBy />
      <Questions />
      <Closing />
    </main>
  );
}

// ---- the hero ------------------------------------------------------------------

function TalkButtons() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Button asChild variant="rush" size="xl" className="rounded-full">
        <a href={WHATSAPP} target="_blank" rel="noopener" data-talk="whatsapp">
          <Icon icon={WhatsappIcon} size={20} />
          Talk to us on WhatsApp
        </a>
      </Button>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild variant="quiet">
          <a href={CALL} data-talk="call">
            <Icon icon={PhoneIcon} size={16} />
            {SITE.contact.phoneDisplay}
          </a>
        </Button>
        <Button asChild variant="quiet">
          <a href={EMAIL} data-talk="email">
            <Icon icon={MailIcon} size={16} />
            {SITE.contact.email}
          </a>
        </Button>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <PageHero
      eyebrow="For driving schools in Kenya · From the team behind Gonasi"
      title={
        <>
          Earn from every learner. <em>In your colours.</em>
        </>
      }
      lede="Your learners practise for the NTSA test on DriveRush, in your school's own cars, and pay your monthly pass at your price. The payment splits itself and your share goes straight to your bank. We set it all up, free."
      actions={<TalkButtons />}
    />
  );
}

// ---- the learners are already here ---------------------------------------------------

const ALREADY = [
  {
    icon: LearnerIcon,
    title: "They practise without you",
    line: "Learners drive the Model Town Board on DriveRush every day. A learner with no school drives in the cars of the schools on the board, not yours.",
  },
  {
    icon: TrophyIcon,
    title: "They book where the board says",
    line: "Pass the mock test and the board says \u201cBook lessons with\u201d a school on DriveRush. The moment a learner is ready to book, another school is named.",
  },
  {
    icon: PinIcon,
    title: "They look for a school, and you are missing",
    line: "When a learner pays, \u201cFind my school\u201d lists the schools on DriveRush. A school that is not here does not come up.",
  },
] as const;

function Already() {
  return (
    <PageSection
      id="schools-already"
      title={
        <>
          Your learners are already practising. <em>In whose colours?</em>
        </>
      }
      lede="Every learner who practises on DriveRush meets the schools on it first. Make sure the school they meet is yours."
    >
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3 md:gap-5">
        {ALREADY.map((card) => (
          <Card key={card.title} {...card} />
        ))}
      </ul>
      <p className="m-0 mx-auto mt-8 max-w-xl text-center text-[17px] leading-relaxed font-semibold text-ink">
        Every month you wait, those learners meet another school first.
      </p>
    </PageSection>
  );
}

function Card({
  icon,
  title,
  line,
}: {
  icon: IconDef;
  title: string;
  line: string;
}) {
  return (
    <li className="grid content-start gap-3 rounded-3xl border border-line bg-surface p-6 shadow-[0_2px_0_0_var(--color-paper-lip)]">
      <span
        aria-hidden
        className="grid size-10 place-items-center rounded-full bg-paper-2 text-ink"
      >
        <Icon icon={icon} size={20} />
      </span>
      <strong className="font-display text-[20px] leading-tight font-semibold text-ink">
        {title}
      </strong>
      <span className="text-[15.5px] leading-relaxed text-ink-3">{line}</span>
    </li>
  );
}

// ---- the money ----------------------------------------------------------------------

const EARN = [
  {
    title: "You set the price",
    line: "Any monthly pass from KES 100, with no highest price. Change it whenever you like.",
  },
  {
    title: "The payment splits itself",
    line: "A learner pays by M-PESA or card. At that moment the payment is split: your share goes to your bank account, ours to us. No invoices, no chasing, nothing to withdraw.",
  },
  {
    title: "It comes back every month",
    line: "A pass is one calendar month. Learners who keep practising pay you again, and you see every shilling on your dashboard.",
  },
] as const;

function Earn() {
  return (
    <PageSection
      id="schools-earn"
      title={
        <>
          You teach. <em>Your bank fills up.</em>
        </>
      }
      lede="Your learners already need to practise the board, the signs and the theory. Now they do it with you, and you earn from it."
    >
      <ol className="m-0 grid list-none gap-4 p-0 md:grid-cols-3 md:gap-5">
        {EARN.map((step, i) => (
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
      <p className="m-0 mx-auto mt-8 max-w-xl text-center text-[15px] leading-relaxed text-ink-3">
        DriveRush keeps a share of each pass, agreed with you in writing before
        you start. You do nothing extra: we build the school, the learners pay,
        the money arrives.
      </p>
    </PageSection>
  );
}

// ---- what it costs: nothing -----------------------------------------------------------

const FREE = [
  "Your school set up for you: profile, logo, branches, team",
  "Your cars, roof board and posters made in 3D",
  "Your dashboard, for every branch and every admin",
  "Monthly reports to print or keep",
  "Automatic reminders to your learners",
  "Your payments set up, split and paid to your bank",
  "Your public school page, with your branches on a map",
  "Help on WhatsApp and the phone, whenever you need it",
] as const;

function Free() {
  return (
    <PageSection
      id="schools-free"
      width="narrow"
      title={
        <>
          What it costs your school: <em>nothing.</em>
        </>
      }
      lede="No joining fee, no monthly fee, no contract to pay. We only earn when you earn."
    >
      <div className="mx-auto grid max-w-xl gap-5 rounded-3xl border border-line bg-surface p-6 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-8">
        <p className="m-0 text-[13px] font-semibold tracking-wider text-ink-3 uppercase">
          Handed to you, free
        </p>
        <ul className="m-0 grid list-none gap-3 p-0">
          {FREE.map((item) => (
            <Tick key={item}>{item}</Tick>
          ))}
        </ul>
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
          <span className="text-[15px] font-semibold text-ink">
            You pay DriveRush
          </span>
          <span className="font-display text-[28px] leading-none font-semibold text-success-strong">
            KES 0
          </span>
        </div>
      </div>
    </PageSection>
  );
}

// ---- what a school gets -------------------------------------------------------------

const GETS: readonly { icon: IconDef; title: string; line: string }[] = [
  {
    icon: WalletIcon,
    title: "Extra income, every month",
    line: "Every learner who practises on DriveRush pays your pass, at your price, every month they keep at it. Money you were not making before.",
  },
  {
    icon: StarIcon,
    title: "Your own cars, free",
    line: "We copy your real cars, paint, roof board and name, onto the 3D board. Your learners practise in your colours, and every car says it is yours.",
  },
  {
    icon: ChartIcon,
    title: "See who is ready",
    line: "Who practised this week, who is ready for the test, who is stuck and on what. Before a learner books the test, you know.",
  },
  {
    icon: SchoolIcon,
    title: "We do the set-up",
    line: "Your profile, logo, branches and team, done for you. You take over a school that is ready, with a checklist for what is left.",
  },
  {
    icon: PeopleIcon,
    title: "Every branch, one place",
    line: "Add your branches and your admins. They add learners at any branch; you see the whole school, its money and a monthly report.",
  },
  {
    icon: PhoneIcon,
    title: "People who pick up",
    line: "A help guide for every page of your dashboard, and a real person on WhatsApp or the phone when you want one.",
  },
];

function Gets() {
  return (
    <PageSection
      id="schools-gets"
      title={
        <>
          What your school <em>gets</em>
        </>
      }
      lede="Nothing to join, nothing to install. Your learners open it on their phones."
    >
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {GETS.map((get) => (
          <Card key={get.title} {...get} />
        ))}
      </ul>
    </PageSection>
  );
}

// ---- it keeps working while you teach ----------------------------------------------------

const GROWS = [
  {
    icon: BellIcon,
    title: "Reminders that send themselves",
    line: "Learners are told before their pass ends and nudged back when they stop practising. You are told whose pass is ending. Nobody at your school chases anyone.",
  },
  {
    icon: StarIcon,
    title: "Your brand, every single day",
    line: "Your paint, your roof board and your name are what your learners look at every time they practise, at home, on the bus, the night before the test.",
  },
  {
    icon: FlameIcon,
    title: "Learners who stay with you",
    line: "Streaks bring them back every day and your school's own leaderboard ranks them against each other. They reach test day with you, not with someone else.",
  },
] as const;

function Grows() {
  return (
    <PageSection
      id="schools-grows"
      title={
        <>
          It keeps working <em>while you teach.</em>
        </>
      }
      lede="DriveRush does the follow-up, the reminders and the showing off. You keep teaching."
    >
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3 md:gap-5">
        {GROWS.map((card) => (
          <Card key={card.title} {...card} />
        ))}
      </ul>
    </PageSection>
  );
}

// ---- a look: the livery --------------------------------------------------------------

const LIVERY_PARTS = [
  "Your paint on every car your learners drive",
  "Your roof board, if your cars have one",
  "Your banner and posters in the board's classroom",
  "Your name on the brass plate round the table",
] as const;

function Livery() {
  return (
    <PageSection
      id="schools-livery"
      title={
        <>
          Your cars, <em>on the board.</em>
        </>
      }
      lede="Cars we have made for Kenyan driving schools, as learners see them on the board. Turn one round: yours is made the same way, from photos of your own cars."
    >
      <LiveryPeek className="mx-auto max-w-4xl" />
      <ul className="m-0 mx-auto mt-8 grid max-w-2xl list-none gap-3 p-0 sm:grid-cols-2">
        {LIVERY_PARTS.map((part) => (
          <Tick key={part}>{part}</Tick>
        ))}
      </ul>
      <p className="m-0 mx-auto mt-6 max-w-xl text-center text-[14.5px] leading-relaxed text-ink-3">
        Sponsor the board and your cars also drive for learners who are not with
        a school yet, with your name and a &ldquo;Book lessons&rdquo; button
        where they finish the mock test.
      </p>
    </PageSection>
  );
}

function Tick({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[15.5px] leading-snug text-ink">
      <Icon
        icon={CheckIcon}
        size={18}
        className="mt-0.5 shrink-0 text-success-strong"
      />
      {children}
    </li>
  );
}

// ---- a look: the dashboard ----------------------------------------------------------

function Dashboard() {
  return (
    <PageSection
      id="schools-dashboard"
      title={
        <>
          Know who is ready. <em>Before the examiner does.</em>
        </>
      }
      lede="Your dashboard, live as your learners practise. Every board level, mock test and theory chapter they finish, and the mistakes they keep making."
    >
      <DashboardPeek className="mx-auto max-w-4xl" />
    </PageSection>
  );
}

// ---- what the learners get ------------------------------------------------------------

function Learners() {
  const points = [
    `All ${COURSE_LEVELS.length} Model Town Board levels on a real 3D table, each taught first, then driven`,
    "Mock tests like the NTSA's: break a rule and the board says which one",
    `The whole theory course, ${THEORY_COURSE.chapters.length} chapters of short lessons they play, not read`,
    `All ${SIGN_COUNT} Kenyan road signs, on the chart and in 3D`,
  ];
  return (
    <PageSection
      id="schools-learners"
      width="narrow"
      title={
        <>
          What your learners <em>get</em>
        </>
      }
      lede="Your pass opens all of it for a calendar month. It never renews by itself."
    >
      <ul className="m-0 mx-auto grid max-w-xl list-none gap-3 p-0">
        {points.map((point) => (
          <Tick key={point}>{point}</Tick>
        ))}
      </ul>
    </PageSection>
  );
}

// ---- how we start ---------------------------------------------------------------------

const STEPS = [
  {
    title: "Say hello",
    line: "WhatsApp or call us. We talk about your school, your branches and your deal.",
  },
  {
    title: "We build your school",
    line: "Your profile, logo, branches and team, and your cars on the board. Free.",
  },
  {
    title: "You take over",
    line: "Add your bank, set your price and accept your agreement, from a short checklist.",
  },
  {
    title: "Invite your learners",
    line: "By email, a list or your school's own code. They pay your pass and you watch them get ready.",
  },
] as const;

function Steps() {
  return (
    <PageSection
      id="schools-steps"
      title={
        <>
          Four steps, <em>and we do most of them.</em>
        </>
      }
    >
      <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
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
            <strong className="font-display text-[19px] leading-tight font-semibold text-ink">
              {step.title}
            </strong>
            <span className="text-[15px] leading-relaxed text-ink-3">
              {step.line}
            </span>
          </li>
        ))}
      </ol>
    </PageSection>
  );
}

// ---- who makes it -----------------------------------------------------------------------

function MadeBy() {
  return (
    <PageSection id="schools-made-by" width="narrow">
      <div className="grid justify-items-center gap-4 text-center">
        <PoweredByGonasi utmMedium="schools_page" />
        <p className="m-0 max-w-lg text-[16.5px] leading-relaxed text-ink-2">
          DriveRush is built by the team behind Gonasi, the Kenyan interactive
          learning app. Learning by doing is our whole business, and DriveRush
          brings it to the driving test.
        </p>
      </div>
    </PageSection>
  );
}

// ---- the questions schools ask ---------------------------------------------------------

const QUESTIONS: readonly { q: string; a: React.ReactNode }[] = [
  {
    q: "What does it cost my school?",
    a: "Nothing to join, and your set-up and your cars on the board are free. When a learner buys your pass, DriveRush keeps a share agreed with you in writing, and the rest is yours.",
  },
  {
    q: "What can we charge?",
    a: "Any monthly price from KES 100, with no highest price. You can change it whenever you like on your dashboard.",
  },
  {
    q: "How do we get paid?",
    a: "Learners pay by M-PESA or card through Paystack, the payment company, which pays your share to your bank account by itself, usually two working days later. DriveRush never holds your money.",
  },
  {
    q: "We are not good with computers. Is that a problem?",
    a: "No. We set your school up for you, and every page of the dashboard has a plain guide. If you get stuck, WhatsApp us.",
  },
  {
    q: "We have several branches.",
    a: "Add them all. Your admins work across every branch, and each learner belongs to the branch you pick.",
  },
  {
    q: "Some of our learners already use DriveRush.",
    a: "Good: when they pay your pass, their progress comes with them, and from then on you see it.",
  },
];

function Questions() {
  return (
    <PageSection
      id="schools-questions"
      width="narrow"
      title={
        <>
          What schools <em>ask us</em>
        </>
      }
    >
      <Accordion className="text-left">
        {QUESTIONS.map((item) => (
          <AccordionItem key={item.q} summary={item.q}>
            {item.a}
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
    </PageSection>
  );
}

// ---- talk to us -------------------------------------------------------------------------

function Closing() {
  return (
    <PageSection id="schools-closing-section">
      <div className="grid justify-items-center gap-5 rounded-3xl border border-line bg-surface px-6 py-12 text-center shadow-[0_3px_0_0_var(--color-paper-lip)] md:py-16">
        <h2
          id="schools-closing"
          className="m-0 max-w-[18ch] font-headline text-[clamp(32px,5vw,52px)] leading-[1.05] font-normal tracking-tight text-ink [&_em]:text-rush [&_em]:italic"
        >
          Let&apos;s put your school <em>on the board.</em>
        </h2>
        <p className="m-0 max-w-md text-[16.5px] text-ink-3">
          The schools on DriveRush are the ones learners meet first. Tell us
          your school&apos;s name and where your branches are, and we will do
          the rest.
        </p>
        <TalkButtons />
      </div>
    </PageSection>
  );
}
