/**
 * Last on the home page, after the board and the signs: the driving schools
 * whose colours the board's cars wear, as one quiet row of linked logos.
 * They sponsor the board (owner, 2026-11-24), so the home page names them.
 */
import { BoardSchools } from "~/components/board/sponsor-credit";
import { liveSchools, useCatalog } from "~/lib/board/school-catalog";
import { cn } from "~/lib/utils";

export function HomeSchools({
  wide,
}: {
  /** As wide as the landing page's sections (theory on). */
  wide?: boolean;
} = {}) {
  // No school to name (a build with no catalog): no heading over nothing.
  const any = liveSchools(useCatalog()).some((s) => s.logo.full);
  if (!any) return null;
  return (
    <section
      aria-labelledby="home-schools"
      className={cn(
        "mx-auto w-full px-5 pb-16 sm:px-9",
        wide ? "max-w-6xl" : "max-w-4xl",
      )}
    >
      {" "}
      <h2
        id="home-schools"
        className="m-0 mb-1 font-display text-[clamp(18px,4.4vw,24px)] leading-none font-semibold tracking-tight text-ink"
      >
        The cars on the board
      </h2>
      <p className="m-0 mb-3 text-[14.5px] leading-snug text-ink-2">
        Painted in the colours of Kenyan driving schools. They sponsor the
        board, so it&apos;s free with no ads.
      </p>
      <BoardSchools place="home" onInk={false} />
    </section>
  );
}
