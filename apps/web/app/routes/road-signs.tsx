import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { Callout } from "~/components/brand/callout";
import { GuideFold, useHashOpens } from "~/components/brand/guide-fold";
import { ShareButton } from "~/components/brand/share-button";
import { SignCard } from "~/components/brand/sign-card";
import { ClassFold, SignClassList } from "~/components/brand/sign-class-list";
import { SignCredit } from "~/components/brand/sign-credit";
import { SignTrainerList } from "~/components/brand/sign-trainer-list";
import { CourseStart } from "~/components/course/course-start";
import { PageHero } from "~/components/page/page-hero";
import {
  SIGN_CATEGORIES,
  type SignShape,
  type SignTone,
} from "~/data/road-signs-reference";
import { signUpHref } from "~/lib/auth/hrefs";
import { ROAD_SIGNS_IMAGE_SIZE } from "~/lib/image-focus";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { masteredCount } from "~/lib/pelican-progress";
import {
  CHART_SRC,
  isSignConfirmed,
  SIGN_PAGES,
  signHeading,
  signPagePath,
} from "~/lib/road-sign-pages";
import {
  SIGN_3D_COUNT,
  SIGN_COUNT,
  SIGN_GAMES,
  SIGN_IDS,
} from "~/lib/road-signs";
import { SIGN_CLASS_PAGES } from "~/lib/sign-class-pages";
import { absUrl, breadcrumbLd, pageMeta, ROAD_SIGN_KEYWORDS } from "~/lib/site";
import { ROUND_SIZE, trainerHref } from "~/lib/trainer-rounds";
import { useSignProgress } from "~/lib/use-sign-progress";

import type { Route } from "./+types/road-signs";

const PATH = "/road-signs";
/** Classes the trainers don't drill, so the text reference is all there is. */
const REFERENCE_ONLY = SIGN_CATEGORIES.filter((c) =>
  ["signals", "markings"].includes(c.slug),
);

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: "Road signs in Kenya and meanings, with PDF chart",
      description: `${SIGN_COUNT} Kenyan road signs with pictures and meanings, by class, and a free printable PDF chart. Learn them on the Pelican chart or in 3D with a free account.`,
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
  // Until the phone's progress is read (`progress` is null on the server
  // and while the page wakes), a returning learner sees this card's words
  // and numbers as skeletons, not a first visit's (`sign-progress.css`).
  return (
    <div data-signs-start data-ready={progress ? "" : undefined}>
      <CourseStart
        course="signs"
        href={trainerHref(SIGN_GAMES[0]?.to ?? "/road-signs/pelican", {
          go: true,
        })}
        label={
          <span data-signs-label>
            {started ? "Continue the signs" : `Start ${ROUND_SIZE} signs`}
          </span>
        }
        progress={{
          next: started ? "Signs you know" : `Your first ${ROUND_SIZE} signs`,
          done: known,
          total: SIGN_COUNT,
          unit: "Signs",
        }}
      />
    </div>
  );
}

/** A link in the page's own words: ink, on a rush underline. */
const inlineLink =
  "font-semibold text-ink underline decoration-rush decoration-2 underline-offset-4 hover:text-rush";

export default function RoadSigns() {
  useHashOpens();
  return (
    <main className="min-h-screen pb-16 text-ink">
      {/* What this page is, then straight to the trainers. */}
      <PageHero
        size="md"
        eyebrow={<SignCredit />}
        title={
          <>
            Kenya road signs. <em>{`All ${SIGN_COUNT}.`}</em>
          </>
        }
        lede={`The signs on the Pelican chart and what each one means, learnt ${ROUND_SIZE} at a time. Free with an account.`}
      >
        <section
          aria-label="Road-sign trainers"
          className="mx-auto grid w-full max-w-xl gap-4 text-left"
        >
          {/* The page's one button, as on the board's and theory's pages;
              the two trainers are the ways to practise, under it. */}
          <SignsStart />
          <h2 className="m-0 mt-10 text-center font-headline text-[clamp(28px,4vw,40px)] leading-[1.05] font-normal tracking-tight text-ink">
            Two ways to practise
          </h2>
          <SignTrainerList />
          <p className="m-0 mt-4 text-center text-[15px] leading-relaxed text-ink-3">
            Read them by class:{" "}
            {SIGN_CLASS_PAGES.map((page, i) => (
              <span key={page.path}>
                {i > 0 && (i === SIGN_CLASS_PAGES.length - 1 ? " and " : ", ")}
                <Link to={page.path} className={inlineLink}>
                  {page.name.toLowerCase()}
                </Link>
              </span>
            ))}
            . Or{" "}
            <a
              href="/downloads/kenya-road-signs-chart.pdf"
              download
              className={inlineLink}
            >
              download the chart as a PDF
            </a>{" "}
            to print.
          </p>
          {/* The chart is the most forwarded thing on the site: a learner
              sends it to the next person in the queue at NTSA. */}
          <div className="flex justify-center">
            <ShareButton
              surface="road_signs_hero"
              label="Send to a friend"
              payload={{
                kind: "page",
                path: "/road-signs",
                title: `${SIGN_COUNT} Kenyan road signs, with what each one means`,
                text: `Warning, regulatory, information and direction signs on the Pelican chart, and ${SIGN_3D_COUNT} you can spin in 3D. Free with an account.`,
              }}
            />
          </div>
        </section>
      </PageHero>

      {/* Everything below is for looking things up. It is folded, so the
          page is the two trainers until a learner asks for more. */}
      <div
        id="reference"
        className="mx-auto grid w-full max-w-3xl scroll-mt-20 gap-3 px-5 pt-10 sm:px-9"
      >
        {/* The ten-sign check is practice, so it is behind the sign-in
            wall (owner, 2026-12-04: nobody practises signed out): a round
            of the chart, after a free account. */}
        <GuideFold
          title="10-sign quick check"
          hint="Not sure where you stand? Name ten signs before you pick a trainer."
        >
          <div className="mt-4 flex flex-col items-start gap-3">
            <p className="m-0 text-[15.5px] leading-relaxed text-ink-3">
              A round of {ROUND_SIZE} signs on the Pelican chart tells you where
              you stand. It takes a free account, so what you know is kept on
              any phone.
            </p>
            <Button asChild variant="rush" className="rounded-full px-6">
              <Link
                to={signUpHref(
                  trainerHref("/road-signs/pelican", { go: true }),
                )}
              >
                Check 10 signs
              </Link>
            </Button>
          </div>
        </GuideFold>

        <GuideFold
          title="How the signs work"
          hint="Shape and colour tell you most of a sign before you read it."
        >
          <section className="grid gap-5 pt-4">
            <p className="m-0 text-[16px] leading-relaxed text-ink-3">
              You can read most Kenyan road signs before you can read the symbol
              on them. Shape and colour do the first job, and the pattern holds
              across every class.
            </p>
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
            <Callout>
              Read shape and colour first: a red triangle warns, a red ring or
              octagon forbids, a blue circle commands, a rectangle informs. The
              symbol on the sign is just the detail.
            </Callout>
          </section>
        </GuideFold>

        {/* The trainers' signs, then the classes they don't cover yet. */}
        <GuideFold
          id="classes"
          title="The signs, by class"
          hint={`All ${SIGN_COUNT} signs, with what each one means.`}
        >
          <section className="grid gap-5 pt-4">
            <p className="m-0 text-[16px] leading-relaxed text-ink-3">
              Tap a class to open it, or drill just that class on the chart or
              in 3D.
            </p>
            <SignClassList />

            {/* The chart itself: tucked away, open if wanted. */}
            <details className="group/chart overflow-hidden rounded-3xl border border-line bg-surface">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 font-display text-[16px] font-semibold text-ink outline-none hover:bg-paper-2 focus-visible:bg-paper-2 [&::-webkit-details-marker]:hidden">
                The Pelican chart
                <span
                  aria-hidden
                  className="text-[22px] leading-none font-semibold text-rush before:content-['+'] group-open/chart:before:content-['−']"
                />
              </summary>
              <figure className="m-0 p-3 sm:p-5">
                <div className="overflow-hidden rounded-2xl border border-line bg-white p-2 sm:p-4">
                  <img
                    src={CHART_SRC}
                    alt={`Kenyan road signs chart: the ${SIGN_COUNT} warning, regulatory, information and direction signs used on Kenya's roads and in the NTSA test`}
                    width={ROAD_SIGNS_IMAGE_SIZE.width}
                    height={ROAD_SIGNS_IMAGE_SIZE.height}
                    loading="lazy"
                    className="mx-auto block w-full"
                  />
                </div>
                <figcaption className="mt-3 text-center text-[13px] text-ink-3">
                  The Pelican chart · the trainer zooms into one sign at a time
                </figcaption>
              </figure>
            </details>
          </section>
        </GuideFold>

        <GuideFold
          id="more"
          title="Also on the road"
          hint="Traffic signals and road markings."
        >
          <section className="grid gap-5 pt-4">
            <p className="m-0 text-[16px] leading-relaxed text-ink-3">
              Traffic signals and road markings you&apos;ll meet out there. The
              trainers don&apos;t drill these yet.
            </p>
            <div className="grid gap-3">
              {REFERENCE_ONLY.map((cat) => (
                <ClassFold
                  key={cat.slug}
                  summary={
                    <>
                      <SignChip shape={cat.shape} tone={cat.tone} />
                      <span className="min-w-0 flex-1">{cat.title}</span>
                      <span className="text-[13px] font-normal text-ink-3 tabular-nums">
                        {cat.signs.length}
                      </span>
                    </>
                  }
                >
                  <div id={cat.slug} className="scroll-mt-20">
                    <p className="m-0 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                      {cat.shapeLabel}
                    </p>
                    <p className="m-0 mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-2">
                      {cat.summary}
                    </p>
                    <ul className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-2">
                      {cat.signs.map((sign) => (
                        <li
                          key={sign.name}
                          className="rounded-2xl border border-line bg-paper px-4 py-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-display text-[15px] leading-tight font-semibold text-ink">
                              {sign.name}
                            </span>
                            {sign.swahili && (
                              <Badge variant="cream" className="shrink-0">
                                {sign.swahili}
                              </Badge>
                            )}
                          </div>
                          <p className="m-0 mt-1.5 text-[14px] leading-relaxed text-ink-3">
                            {sign.meaning}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </ClassFold>
              ))}
            </div>
          </section>
        </GuideFold>
      </div>
    </main>
  );
}
