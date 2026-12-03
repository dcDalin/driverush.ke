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
        "mx-auto flex w-full flex-col items-center px-5 pb-16 text-center sm:px-9",
        wide ? "max-w-5xl" : "max-w-4xl",
      )}
    >
      <h2
        id="home-schools"
        className="m-0 font-headline text-[clamp(26px,4vw,34px)] leading-tight font-normal tracking-tight text-ink [&_em]:italic"
      >
        The cars on <em>the board</em>
      </h2>
      <p className="m-0 mt-2 mb-5 max-w-[32rem] text-[15px] leading-relaxed text-ink-3">
        Painted in the colours of Kenyan driving schools. They sponsor the
        board, so it&apos;s free with no ads.
      </p>
      <BoardSchools place="home" onInk={false} className="justify-center" />
    </section>
  );
}
