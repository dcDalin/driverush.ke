/**
 * The livery on `/schools`: a school's saloon on the real 3D Model Town
 * Board (owner, 2026-12-14: "the 3d car should be on the model town
 * board"), standing on the roundabout as on the board's cover, the camera
 * circling it slowly for ever (`showcase`) so its paint and roof board read
 * from every side. One chip per school picks whose car it is: the schools
 * on the board, then the examples we made (`example-liveries.ts`).
 *
 * The board itself is `board-peek-scene.tsx`, fetched only once the
 * section comes near the screen, so none of the board's code is in the
 * page's first download; until it is drawn, the car's still picture. It
 * takes no touches: the page scrolls over it.
 */
import { type BoardCarId } from "@workspace/board-core/cars";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import {
  liveSchools,
  type Sponsor,
  useCatalog,
} from "~/lib/board/school-catalog";
import { importWithRetry } from "~/lib/import-with-retry";

import { EXAMPLE_LIVERIES } from "./example-liveries";

/** The board and everything it needs, fetched only near the screen. */
const BoardPeekScene = React.lazy(() =>
  importWithRetry(() => import("./board-peek-scene")),
);

/** The car a school's paint is shown on: the saloon if it has one. */
function carOf(school: Sponsor): BoardCarId | null {
  const cars = Object.keys(school.livery?.cars ?? {}) as BoardCarId[];
  return cars.includes("saloon") ? "saloon" : (cars[0] ?? null);
}

/** The schools on the board with a painted car to show, then our examples. */
function useShowcase() {
  const list = useCatalog();
  return React.useMemo(() => {
    // Live schools only: our own preview (below) is not one of them.
    const live = liveSchools(list).filter((s) => carOf(s) && s.logo.full);
    const seen = new Set(live.flatMap((s) => [s.id, s.school]));
    // The examples we made, after the live schools, never twice.
    const examples = EXAMPLE_LIVERIES.filter(
      (s) => !seen.has(s.id) && !seen.has(s.school),
    );
    return [...live, ...examples];
  }, [list]);
}

/** True once the element has come near the screen, and from then on. */
function useNear(ref: React.RefObject<HTMLElement | null>) {
  const [near, setNear] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, near]);
  return near;
}

export function LiveryPeek({ className }: { className?: string }) {
  const schools = useShowcase();
  const [pickedId, setPickedId] = React.useState<string | null>(null);
  const school = schools.find((s) => s.id === pickedId) ?? schools[0] ?? null;
  const box = React.useRef<HTMLDivElement>(null);
  const near = useNear(box);
  const [drawn, setDrawn] = React.useState(false);

  return (
    <div className={cn("grid gap-5", className)}>
      <div
        ref={box}
        className="relative mx-auto aspect-[4/3] w-[86%] overflow-hidden rounded-3xl border border-line bg-[#4f4c47] shadow-[0_3px_0_0_var(--color-paper-lip)] sm:aspect-[16/9] lg:w-full"
        data-livery-peek
      >
        {near && school ? (
          // No touches: the page scrolls over the board.
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            <React.Suspense fallback={null}>
              <BoardPeekScene school={school} onDrawn={() => setDrawn(true)} />
            </React.Suspense>
          </div>
        ) : null}
        {!drawn && school?.thumbs.saloon ? (
          <img
            src={school.thumbs.saloon}
            decoding="async"
            alt=""
            aria-hidden
            width={640}
            height={400}
            className="absolute inset-0 m-auto h-3/5 w-auto max-w-full object-contain"
            loading="lazy"
          />
        ) : null}
        {school ? (
          <p className="pointer-events-none absolute inset-x-0 bottom-0 m-0 bg-gradient-to-t from-black/60 to-transparent px-4 pt-8 pb-3 text-center text-[13px] font-semibold text-white">
            {school.school}&apos;s car on the Model Town Board
          </p>
        ) : null}
      </div>
      {schools.length > 1 ? (
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Whose car"
          value={school?.id ?? ""}
          onValueChange={(id) => {
            if (id) setPickedId(id);
          }}
          className="flex-wrap justify-center"
        >
          {schools.map((s) => (
            <ToggleGroupItem
              key={s.id}
              value={s.id}
              className="gap-2 rounded-full"
            >
              {/* On white, so a dark logo still shows on the ink of "on". */}
              <span className="grid h-7 place-items-center rounded-full bg-white px-1.5">
                <img
                  src={s.logo.full}
                  decoding="async"
                  alt=""
                  width={56}
                  height={20}
                  className="h-5 w-auto max-w-14 object-contain"
                  loading="lazy"
                />
              </span>
              {s.school}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      <p className="m-0 text-center text-[13px] text-ink-3">
        Liveries we have made for Kenyan driving schools, shown as examples.
      </p>
    </div>
  );
}
