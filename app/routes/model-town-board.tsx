/**
 * `/model-town-board`: the board course. One button starts it or carries on,
 * and every unit and level is listed under it. The game is one tap away, on
 * its own page (`/model-town-board/play`). The guide is folded under the
 * levels: still on this page and in the server's HTML, for the learners who
 * arrive searching for how the board works. The clean look (owner,
 * 2026-12-03): `PageHero` with the course card, then the reading in one
 * column.
 */
import { BoardLevels } from "~/components/board/board-levels";
import { BoardPicture } from "~/components/board/board-picture";
import {
  boardSchoolNames,
  BoardSchools,
} from "~/components/board/sponsor-credit";
import { useBoardPage } from "~/components/board/use-board-page";
import { GuideFold, useHashOpens } from "~/components/brand/guide-fold";
import { MDX } from "~/components/brand/mdx-components";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { PageHero } from "~/components/page/page-hero";
import { BOARD_QUESTIONS } from "~/data/board-questions";
import Body from "~/guides/model-town-board.mdx";
import { COURSE_LEVELS, UNITS } from "~/lib/board/curriculum";
import { freeLine } from "~/lib/board/free-copy";
import {
  BOARD_CHECKED,
  BOARD_PATH,
  BOARD_QUESTIONS_PDF,
} from "~/lib/board-guides";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import {
  BOARD_KEYWORDS,
  breadcrumbLd,
  graphLd,
  guideLd,
  learningResourceLd,
  pageMeta,
  webAppLd,
} from "~/lib/site";

import type { Route } from "./+types/model-town-board";

const PATH = BOARD_PATH;
const CHECKED = BOARD_CHECKED;
const TITLE = "Model Town Board Kenya: free online simulator";
const DESCRIPTION = `Learn the Model Town Board free: ${COURSE_LEVELS.length} levels on a 3D board you drive yourself, from the lanes to the roundabout and parking. No signup.`;
/** What the course teaches, unit by unit, for search engines. */
const TEACHES = UNITS.filter((unit) => unit.id !== "mock").map(
  (unit) => unit.title,
);

/** The question bank stays on the server: the page shows its count. */
export function loader() {
  return { questionCount: BOARD_QUESTIONS.length };
}

export function meta(_: Route.MetaArgs) {
  return [
    ...pageMeta({
      title: TITLE,
      description: DESCRIPTION,
      path: PATH,
      extraKeywords: BOARD_KEYWORDS,
      ogImage: ogCardPath("board"),
      ogImageAlt: ogCardAlt("board"),
    }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Model Town Board", url: PATH },
      ]),
      guideLd({
        title: TITLE,
        description: DESCRIPTION,
        path: PATH,
        published: "2026-11-04",
        checked: CHECKED,
        image: ogCardPath("board"),
        type: "WebPage",
      }),
      webAppLd({
        name: "Model Town Board simulator",
        description:
          "A free 3D Model Town Board simulator for Kenyan learner drivers. You drive a car on the board and are told which rule you broke.",
        path: PATH,
        image: ogCardPath("board"),
      }),
      learningResourceLd({
        name: "Model Town Board course",
        description: `${COURSE_LEVELS.length} levels that teach the Model Town Board, from the parts of the board to parking.`,
        path: PATH,
        teaches: TEACHES,
        lessons: COURSE_LEVELS.length,
        image: ogCardPath("board"),
      }),
    ),
  ];
}

export default function ModelTownBoard({ loaderData }: Route.ComponentProps) {
  useBoardPage();
  useHashOpens();

  return (
    <>
      <SiteNav />
      <main className="min-h-screen pb-16 text-ink">
        <PageHero
          size="md"
          eyebrow="Model Town Board Kenya"
          title={
            <>
              Model Town Board <em>simulator.</em>
            </>
          }
          lede={
            // The lede is a pitch for a first visit: a learner who has
            // started the course is not shown it again (`course-label.css`).
            <span data-first-only="">
              {`${COURSE_LEVELS.length} levels on a 3D board you drive yourself, from the lanes to parking. Every rule from the NTSA handbook. ${freeLine()}`}
            </span>
          }
        >
          <BoardLevels />
        </PageHero>

        <article className="mx-auto w-full max-w-3xl px-5 pt-6 sm:px-9">
          <section aria-labelledby="on-the-board">
            <MDX.h2 id="on-the-board" className="mt-10">
              What is the <em>Model Town Board?</em>
            </MDX.h2>
            <MDX.p>
              The Model Town Board is a table painted as a small town, used in
              the Kenyan driving test. You move a toy car along its roads to a
              place the examiner names, and show that you know which lane to
              use, when to give way and how to park.
            </MDX.p>
            <MDX.p>
              It has a dual carriageway with four lanes each way, a roundabout,
              a three-lane road, a two-way road, a street, and a parking zone.
              Lane 1 is always the lane by the kerb.{" "}
              <MDX.a href={`${BOARD_PATH}/diagram`}>
                See the labelled diagram
              </MDX.a>
              .
            </MDX.p>
            <MDX.p>
              Test yourself with{" "}
              <MDX.a href={`${BOARD_PATH}/questions`}>
                {loaderData.questionCount} questions and answers
              </MDX.a>
              , check{" "}
              <MDX.a href={`${BOARD_PATH}/lane-options`}>
                which lane takes which turn
              </MDX.a>
              , or{" "}
              <a
                href={BOARD_QUESTIONS_PDF}
                download
                className="font-semibold text-rush underline-offset-[3px] hover:underline"
              >
                download the questions as a PDF
              </a>{" "}
              to print.
            </MDX.p>
            <BoardPicture
              part="whole"
              alt="Diagram of the Model Town Board: the dual carriageway, roundabout, three-lane road, two-way road, street and parking zone, numbered to the list below."
            />
          </section>
          <section aria-labelledby="board-schools">
            <MDX.h2 id="board-schools">
              The cars <em>on the board</em>
            </MDX.h2>
            <MDX.p>
              Every learner car on the board wears the real colours of a Kenyan
              driving school, a different one with each new task:{" "}
              {boardSchoolNames()}. They sponsor the board, which keeps it free
              with no ads. Tap a logo to visit a school&apos;s site.
            </MDX.p>
            <BoardSchools place="board_page" onInk={false} className="my-6" />
          </section>
          <GuideFold
            id="guide"
            title="Read the guide"
            hint="How the board works, the lane and route rules, and what you are tested on."
            className="mt-14"
          >
            <Body />
          </GuideFold>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
