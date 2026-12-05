/**
 * One section of the course map (`routes/learn.tsx`): its frame and its
 * heading, shared with the page's skeleton (`learn-skeleton.tsx`), which
 * draws the board section's heading for real while the progress streams.
 */
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { COURSE_UNITS } from "~/lib/board/paywall";

export const LEARN_SECTION =
  "mx-auto w-full max-w-5xl scroll-mt-20 px-5 pt-12 sm:px-9";

/** The board's section: its heading and line. */
export const BOARD_SECTION = {
  title: "The Model Town Board",
  line: `${COURSE_LEVELS.length} levels in ${COURSE_UNITS.length} units, then the mock test.`,
};

export function SectionHead({
  id,
  title,
  line,
}: {
  id?: string;
  title: string;
  line: string;
}) {
  return (
    <header className="mb-6">
      <h2
        id={id}
        className="m-0 font-headline text-[clamp(32px,4.4vw,44px)] leading-[1.08] font-normal tracking-tight text-ink"
      >
        {title}
      </h2>
      <p className="m-0 mt-1.5 text-[15.5px] text-ink-3">{line}</p>
    </header>
  );
}
