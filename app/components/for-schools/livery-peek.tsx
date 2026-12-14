/**
 * The livery on `/schools`: a real school's car, in its own paint and roof
 * board, as the board draws it, to turn round by hand. One chip per school
 * on the board picks whose car it is. The 3D is the board's own car
 * (`SponsorCarCanvas`), loaded only once the section is on screen; until
 * then, and with no school to show, the car's still picture or the board's.
 */
import * as React from "react";

import { CourseCover } from "~/components/course/course-cover";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { type BoardCarId } from "~/lib/board/cars";
import {
  liveSchools,
  type Sponsor,
  useCatalog,
} from "~/lib/board/school-catalog";
import { cn } from "~/lib/utils";

import type { CarView } from "../board/sponsor-car-canvas";
import { EXAMPLE_LIVERIES } from "./example-liveries";

const SponsorCarCanvas = React.lazy(
  () => import("~/components/board/sponsor-car-canvas"),
);

/** From the front and a little to one side, as the car menu's pictures. */
const VIEW: CarView = { heading: 128, tilt: 14, dist: 9 };

/** The car a school's paint is shown on: the saloon if it has one. */
function carOf(school: Sponsor): BoardCarId | null {
  const cars = Object.keys(school.livery?.cars ?? {}) as BoardCarId[];
  return cars.includes("saloon") ? "saloon" : (cars[0] ?? null);
}

/** The schools on the board with a painted car to show, then our examples. */
function useShowcase() {
  const list = useCatalog();
  return React.useMemo(() => {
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
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, near]);
  return near;
}

export function LiveryPeek({ className }: { className?: string }) {
  const schools = useShowcase();
  const [pick, setPick] = React.useState(0);
  const school = schools[pick] ?? schools[0] ?? null;
  const car = school ? carOf(school) : null;
  const box = React.useRef<HTMLDivElement>(null);
  const near = useNear(box);

  return (
    <div className={cn("grid gap-4", className)}>
      <div
        ref={box}
        className="relative mx-auto aspect-[4/3] w-[82%] overflow-hidden rounded-3xl border border-line bg-[radial-gradient(ellipse_at_50%_35%,var(--color-paper-2),var(--color-paper-3))] shadow-[0_3px_0_0_var(--color-paper-lip)] sm:aspect-[16/9] lg:w-full"
        data-livery-peek
      >
        {school && car ? (
          <>
            {/* The car's still until the 3D is loaded, never both. */}
            {near ? (
              <div className="absolute inset-0">
                <React.Suspense fallback={<Still src={school.thumbs[car]} />}>
                  <SponsorCarCanvas
                    car={car}
                    wrapUrl={school.livery?.cars[car]?.hi ?? null}
                    base={school.livery?.base ?? school.colors.paint}
                    topBoard={school.topBoard ?? null}
                    view={VIEW}
                    bare
                    spin
                    zoom={false}
                  />
                </React.Suspense>
              </div>
            ) : (
              <Still src={school.thumbs[car]} />
            )}
            <p className="pointer-events-none absolute inset-x-0 bottom-3 m-0 text-center text-[12.5px] text-ink-3">
              {school.school}&apos;s car · drag to look round it
            </p>
          </>
        ) : (
          <CourseCover
            course="board"
            view="banner"
            className="absolute inset-0 size-full"
          />
        )}
      </div>
      {schools.length > 1 ? (
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Whose car"
          value={school?.id ?? ""}
          onValueChange={(id) => {
            const at = schools.findIndex((s) => s.id === id);
            if (at >= 0) setPick(at);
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
                  alt=""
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

function Still({ src }: { src: string | undefined }) {
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      className="absolute inset-0 m-auto h-3/4 w-auto max-w-full object-contain"
      loading="lazy"
    />
  );
}
