/**
 * Last on the home page, after the courses: the driving schools
 * whose colours the board's cars wear, as one quiet row of linked logos.
 * They sponsor the board (owner, 2026-11-24), so the home page names them.
 */
import { cn } from "@workspace/ui/lib/utils";

import { BoardSchools } from "~/components/board/sponsor-credit";
import { liveSchools, useCatalog } from "~/lib/board/school-catalog";

export function HomeSchools() {
  // No school to name (a build with no catalog): no heading over nothing.
  const any = liveSchools(useCatalog()).some((s) => s.logo.full);
  if (!any) return null;
  return (
    <section
      aria-labelledby="home-schools"
      className={cn(
        "mx-auto flex w-full max-w-5xl flex-col items-center px-5 pb-16 text-center sm:px-9",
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
        board, so there are no ads.
      </p>
      {/* Full width on a phone: the centred column would shrink the
          three-across grid to nothing. */}
      <BoardSchools
        place="home"
        onInk={false}
        className="w-full max-w-md justify-center sm:w-auto sm:max-w-none"
      />
    </section>
  );
}
