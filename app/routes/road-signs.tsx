import { Link } from "react-router";

import { Accordion, AccordionItem } from "~/components/brand/accordion";
import { Callout } from "~/components/brand/callout";
import { GuideFold, useHashOpens } from "~/components/brand/guide-fold";
import { SectionHead } from "~/components/brand/section-head";
import { ShareButton } from "~/components/brand/share-button";
import { SignCard } from "~/components/brand/sign-card";
import { SignClassList } from "~/components/brand/sign-class-list";
import { SignCredit } from "~/components/brand/sign-credit";
import { SignTrainerList } from "~/components/brand/sign-trainer-list";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { CourseStart } from "~/components/course/course-start";
import { SignCheck } from "~/components/home/sign-check";
import { Badge } from "~/components/ui/badge";
import {
  SIGN_CATEGORIES,
  type SignShape,
  type SignTone,
} from "~/data/road-signs-reference";
import { stagger } from "~/lib/motion";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { masteredCount } from "~/lib/pelican-progress";
import {
  isSignConfirmed,
  SIGN_PAGES,
  signHeading,
  signPagePath,
} from "~/lib/road-sign-pages";
import { SIGN_COUNT, SIGN_GAMES, SIGN_IDS } from "~/lib/road-signs";
import { SIGN_CLASS_PAGES } from "~/lib/sign-class-pages";
import { absUrl, breadcrumbLd, pageMeta, ROAD_SIGN_KEYWORDS } from "~/lib/site";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { useSignProgress } from "~/lib/use-sign-progress";
import { cn } from "~/lib/utils";

import type { Route } from "./+types/road-signs";

const PATH = "/road-signs";
/** Classes the trainers don't drill, so the text reference is all there is. */
const REFERENCE_ONLY = SIGN_CATEGORIES.filter((c) =>
  ["information", "signals", "markings"].includes(c.slug),
);

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: "Road signs in Kenya and meanings, with PDF chart",
      description: `${SIGN_COUNT} Kenyan road signs with pictures and meanings, by class, and a free printable PDF chart. Learn them on the Pelican chart or in 3D, no signup.`,
      path: PATH,
      ogImage: ogCardPath("road-signs"),
      ogImageAlt: ogCardAlt("road-signs"),
      extraKeywords: ROAD_SIGN_KEYWORDS,
    }),
    // Breadcrumb + ItemList in a single @graph.
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@graph": [
          stripContext(
            breadcrumbLd([
              { name: "Home", url: "/" },
              { name: "Road signs", url: PATH },
            ]),
          ),
          {
            "@type": "ItemList",
            name: "Kenyan road signs and their meanings",
            itemListElement: SIGN_PAGES.filter((sign) =>
              isSignConfirmed(sign),
            ).map((sign, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: signHeading(sign.name!),
              url: absUrl(signPagePath(sign)),
            })),
          },
        ],
      },
    },
  ];
}

function stripContext<T extends { "@context"?: unknown }>(
  obj: T,
): Omit<T, "@context"> {
  const { "@context": _ctx, ...rest } = obj;
  return rest;
}

/* Map the data's shape vocabulary onto the sign-card frame's. */
const SIGN_CARD_SHAPE: Record<SignShape, "square" | "circle" | "triangle"> = {
  triangle: "triangle",
  circle: "circle",
  octagon: "square",
  rectangle: "square",
};

/* Small inline shape chip — the sign-card frame, shrunk to a list marker. */
const CHIP_CLIP: Record<SignShape, string> = {
  triangle: "[clip-path:polygon(50%_0,100%_100%,0_100%)]",
  octagon:
    "[clip-path:polygon(30%_0,70%_0,100%_30%,100%_70%,70%_100%,30%_100%,0_70%,0_30%)]",
  circle: "rounded-full",
  rectangle: "",
};
const CHIP_BG: Record<SignTone, string> = {
  rush: "bg-rush",
  amber: "bg-amber",
  blue: "bg-plate-blue",
  green: "bg-kenya-green",
  ink: "bg-ink",
};

function SignChip({
  shape,
  tone,
  className,
}: {
  shape: SignShape;
  tone: SignTone;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-5 shrink-0 rounded-md border border-line",
        CHIP_CLIP[shape],
        CHIP_BG[tone],
        className,
      )}
    />
  );
}

/**
 * The signs' start card: the signs' picture, one button into the first
 * trainer (the chart, ten signs a round), and how many signs this learner
 * knows. The better of the two trainers counts: they teach the same signs.
 */
function SignsStart() {
  const progress = useSignProgress();
  const known = progress
    ? Math.max(
        masteredCount(progress.pelican, SIGN_IDS),
        masteredCount(progress["3d"], SIGN_IDS),
      )
    : 0;
  const started = progress ? Object.keys(progress.pelican).length > 0 : false;
  return (
    <CourseStart
      course="signs"
      href={trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs/pelican", {
        go: true,
      })}
      label={started ? "Continue the signs" : `Start ${ROUND_SIZE} signs`}
      progress={{
        next: started ? "Signs you know" : `Your first ${ROUND_SIZE} signs`,
        done: known,
        total: SIGN_COUNT,
        unit: "Signs",
      }}
    />
  );
}

export default function RoadSigns() {
  useHashOpens();
  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <div className="mx-auto w-full max-w-4xl px-5 pt-6 pb-24 sm:px-9 sm:pt-10">
          {/* Hero: what this page is, then straight to the trainers. */}
          <header className="grid gap-3 sm:gap-4">
            <SignCredit className="dr-rise" />
            <h1
              style={stagger(1)}
              className="dr-rise m-0 font-display text-[clamp(36px,7vw,76px)] leading-[0.9] font-semibold tracking-tighter"
            >
              Kenya road signs.{" "}
              <span className="text-rush">{`All ${SIGN_COUNT}.`}</span>
            </h1>
            <p
              style={stagger(2)}
              className="dr-rise m-0 max-w-2xl font-serif text-[clamp(16px,2.2vw,22px)] leading-snug text-ink-2"
            >
              The signs on the Pelican chart and what each one means, learnt{" "}
              {ROUND_SIZE} at a time. Free, no signup.
            </p>
          </header>

          <section className="mt-6" aria-label="Road-sign trainers">
            {/* The page's one button, as on the board's and theory's pages;
                the two trainers are the ways to practise, under it. */}
            <SignsStart />
            <h2 className="m-0 mt-6 mb-2 font-display text-[18px] leading-tight font-extrabold tracking-tight text-ink uppercase">
              Two ways to practise
            </h2>
            <SignTrainerList />
            <p className="m-0 mt-4 text-[14.5px] leading-snug text-ink-2">
              Read them by class:{" "}
              {SIGN_CLASS_PAGES.map((page, i) => (
                <span key={page.path}>
                  {i > 0 &&
                    (i === SIGN_CLASS_PAGES.length - 1 ? " and " : ", ")}
                  <Link
                    to={page.path}
                    className="font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4 hover:text-rush"
                  >
                    {page.name.toLowerCase()}
                  </Link>
                </span>
              ))}
              . Or{" "}
              <a
                href="/downloads/kenya-road-signs-chart.pdf"
                download
                className="font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4 hover:text-rush"
              >
                download the chart as a PDF
              </a>{" "}
              to print.
            </p>
            {/* The chart is the most forwarded thing on the site: a learner
                sends it to the next person in the queue at NTSA. */}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <ShareButton
                surface="road_signs_hero"
                label="Send to a friend"
                payload={{
                  kind: "page",
                  path: "/road-signs",
                  title: `${SIGN_COUNT} Kenyan road signs, with what each one means`,
                  text: "The Pelican chart, plus 3D signs you can spin. Free, no signup.",
                }}
              />
            </div>
          </section>

          {/* Everything below is for looking things up. It is folded, so the
              page is the two trainers until a learner asks for more. */}
          <div id="reference" className="mt-10 grid scroll-mt-20 gap-2">
            <GuideFold
              title="10-sign quick check"
              hint="Not sure where you stand? Name ten signs before you pick a trainer."
            >
              <SignCheck className="mt-4" />
            </GuideFold>

            <GuideFold
              title="How the signs work"
              hint="Shape and colour tell you most of a sign before you read it."
            >
              <section className="pt-4">
                <SectionHead
                  num="01"
                  title={
                    <>
                      How the signs <em>work</em>
                    </>
                  }
                  stamp="Shape + colour"
                  lede="You can read most Kenyan road signs before you can read the symbol on them. Shape and colour do the first job, and the pattern holds across every class."
                />
                <div className="grid gap-3.5 sm:grid-cols-3">
                  {SIGN_CATEGORIES.map((cat) => (
                    <SignCard
                      key={cat.slug}
                      shape={SIGN_CARD_SHAPE[cat.shape]}
                      tone={cat.tone}
                      icon={cat.icon}
                      iconSize={44}
                      name={cat.short}
                      classification={cat.shapeShort}
                    />
                  ))}
                </div>
                <Callout className="mt-5">
                  Read shape and colour first: a red triangle warns, a red ring
                  or octagon forbids, a blue circle commands, a rectangle
                  informs. The symbol on the sign is just the detail.
                </Callout>
              </section>
            </GuideFold>

            {/* The trainers' signs, then the classes they don't cover yet. */}
            <GuideFold
              id="classes"
              title="The signs, by class"
              hint={`All ${SIGN_COUNT} signs, with what each one means.`}
            >
              <section className="pt-4">
                <SectionHead
                  num="02"
                  title={
                    <>
                      The signs, <em>by class</em>
                    </>
                  }
                  stamp={`${SIGN_COUNT} signs`}
                  lede="Tap a class to open it, or drill just that class on the chart or in 3D."
                />
                <SignClassList />

                {/* The chart itself: tucked away, open if wanted. */}
                <details className="mt-4 rounded-lg border border-line bg-surface [&[open]>summary]:border-b-2 [&[open]>summary]:border-ink [&[open]>summary]:after:content-['−']">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-sans text-[10.5px] font-medium tracking-wider text-ink-3 uppercase outline-none after:font-display after:text-lg after:leading-none after:font-bold after:text-rush after:content-['+'] focus-visible:text-ink [&::-webkit-details-marker]:hidden">
                    The Pelican chart
                  </summary>
                  <figure className="bg-white p-3 sm:p-5">
                    <img
                      src="/assets/road-signs/road-signs.v2.svg"
                      alt="Kenyan road signs chart: warning, regulatory, mandatory, information, traffic-light and road-marking signs used on Kenya's roads and in the NTSA test"
                      width={1920}
                      height={1080}
                      loading="lazy"
                      className="mx-auto block w-full"
                    />
                    <figcaption className="mt-3 border-t border-line pt-3 font-sans text-[10px] font-medium tracking-wider text-ink-3 uppercase">
                      The Pelican chart · the trainer zooms into one sign at a
                      time
                    </figcaption>
                  </figure>
                </details>
              </section>
            </GuideFold>

            <GuideFold
              id="more"
              title="Also on the road"
              hint="Information signs, signals and road markings."
            >
              <section className="pt-4">
                <SectionHead
                  num="03"
                  title={
                    <>
                      Also on the <em>road</em>
                    </>
                  }
                  stamp="Not in the trainers yet"
                  lede="Information signs, signals and road markings you'll meet out there. The trainers don't drill these yet."
                />
                <Accordion>
                  {REFERENCE_ONLY.map((cat) => (
                    <AccordionItem
                      key={cat.slug}
                      summary={
                        <span className="flex flex-1 items-center gap-2.5">
                          <SignChip shape={cat.shape} tone={cat.tone} />
                          <span>{cat.title}</span>
                          <span className="ml-auto font-mono text-[10px] font-normal tracking-wider normal-case opacity-70">
                            {cat.signs.length}
                          </span>
                        </span>
                      }
                    >
                      <div id={cat.slug} className="scroll-mt-20 font-sans">
                        <p className="font-sans text-[10.5px] font-medium tracking-wider text-ink-3 uppercase">
                          {cat.shapeLabel}
                        </p>
                        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-ink-2">
                          {cat.summary}
                        </p>
                        <ul className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-2">
                          {cat.signs.map((sign) => (
                            <li
                              key={sign.name}
                              className="rounded-lg border border-line bg-paper-3 px-3.5 py-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-display text-[12.5px] leading-tight font-bold tracking-[0.02em] text-ink uppercase">
                                  {sign.name}
                                </span>
                                {sign.swahili && (
                                  <Badge variant="cream" className="shrink-0">
                                    {sign.swahili}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
                                {sign.meaning}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </AccordionItem>
                  ))}
                </Accordion>
              </section>
            </GuideFold>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
