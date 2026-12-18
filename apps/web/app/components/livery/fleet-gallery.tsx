/**
 * A school's cars in one livery (owner, 2026-12-16): every vehicle a learner
 * can drive on the Model Town Board, pictured in the school's paint, then
 * its roof board and the classroom's banner and posters. A car opens in 3D
 * (drag to turn it, or jump to a side, the back, a learner's seat or above);
 * which car is open is in the address (`?car=`), so it can be shared.
 *
 * Used by the school's "Your cars" page and the console (a school's Livery
 * tab). The pictures are taken in the browser by one hidden canvas
 * (`CarStillsHost`, `~/lib/board/car-stills`).
 */
import {
  BOARD_CARS,
  type BoardCarId,
  sizeOf,
} from "@workspace/board-core/cars";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/ui/dialog";
import { Skeleton } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useSearchParams } from "react-router";

import type { CarView } from "~/components/board/sponsor-car-canvas";
import { type StillJob, stillJob, useCarStill } from "~/lib/board/car-stills";
import type { FleetLivery } from "~/lib/board/fleet";

const SponsorCarCanvas = React.lazy(
  () => import("~/components/board/sponsor-car-canvas"),
);
const CarStillStudio = React.lazy(() => import("./car-still-studio"));

/**
 * The hidden canvas that takes the car pictures, once a page is in the
 * browser. A page mounts one (the gallery does it itself).
 */
export function CarStillsHost() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return (
    <React.Suspense fallback={null}>
      <CarStillStudio />
    </React.Suspense>
  );
}

/** True once the element has come near the screen (and stays true). */
function useNearScreen<T extends Element>() {
  const ref = React.useRef<T | null>(null);
  const [near, setNear] = React.useState(false);
  React.useEffect(() => {
    const node = ref.current;
    if (!node || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px" },
    );
    seen.observe(node);
    return () => seen.disconnect();
  }, [near]);
  return [ref, near] as const;
}

/** One car's picture: a skeleton while it is taken, then the car. */
export function CarStillPicture({
  job,
  alt,
  className,
}: {
  job: StillJob;
  alt: string;
  className?: string;
}) {
  const [ref, near] = useNearScreen<HTMLDivElement>();
  const still = useCarStill(near ? job : null);
  return (
    <div
      ref={ref}
      className={cn(
        "relative aspect-[8/5] w-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_70%,var(--color-paper-2),var(--color-paper))]",
        className,
      )}
    >
      {still.state === "ready" ? (
        <img
          src={still.src}
          alt={alt}
          className="absolute inset-0 h-full w-full object-contain"
          draggable={false}
        />
      ) : still.state === "failed" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-ink-3">
          <Icon icon={CarIcon} size={28} />
          <span className="text-[12px]">Open it to see it in 3D</span>
        </div>
      ) : (
        <Skeleton
          aria-label={`Drawing the ${alt}`}
          className="absolute inset-[12%] rounded-[40%]"
        />
      )}
    </div>
  );
}

/** Where the 3D view's camera can jump to, as on the sponsor check. */
const VIEWS: { label: string; view: CarView }[] = [
  { label: "Front", view: { heading: 150, tilt: 14, dist: 6.4 } },
  { label: "Side", view: { heading: -90, tilt: 8, dist: 7 } },
  { label: "Back", view: { heading: -25, tilt: 14, dist: 6.4 } },
  {
    label: "From a learner's seat",
    view: { heading: -60, tilt: 42, dist: 11 },
  },
  { label: "From above", view: { heading: 0, tilt: 89, dist: 9 } },
];

function carLabel(car: BoardCarId) {
  return BOARD_CARS.find((c) => c.id === car)?.label ?? car;
}

function CarViewer({
  livery,
  car,
  onCar,
  onClose,
  name,
}: {
  livery: FleetLivery;
  car: BoardCarId | null;
  onCar: (car: BoardCarId) => void;
  onClose: () => void;
  name: string;
}) {
  const [view, setView] = React.useState(VIEWS[0]!.view);
  const shown = car ?? BOARD_CARS[0].id;
  const at = BOARD_CARS.findIndex((c) => c.id === shown);
  const step = (by: number) => {
    const next = BOARD_CARS[(at + by + BOARD_CARS.length) % BOARD_CARS.length];
    if (next) onCar(next.id);
  };
  // A long vehicle is looked at from further back.
  const carView = {
    ...view,
    dist: view.dist * Math.max(1, sizeOf(shown).length / 4.3),
  };
  const painted = Boolean(livery.cars[shown]);
  return (
    <Dialog open={car !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        titlebarLabel={name}
        className="max-w-4xl max-md:h-[calc(100dvh-2rem)]"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
      >
        <DialogHeader className="flex-row items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <DialogTitle>{carLabel(shown)}</DialogTitle>
            <DialogDescription>
              {painted
                ? "Drag to turn it round. Learners see it from their seat at the table."
                : "This car has no paint of its own in this livery: it is the body colour."}
            </DialogDescription>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Button
              size="icon-sm"
              variant="paper"
              aria-label="The car before"
              onClick={() => step(-1)}
            >
              <Icon icon={ChevronLeftIcon} size={16} />
            </Button>
            <Button
              size="icon-sm"
              variant="paper"
              aria-label="The next car"
              onClick={() => step(1)}
            >
              <Icon icon={ChevronRightIcon} size={16} />
            </Button>
          </div>
        </DialogHeader>
        <DialogBody className="flex min-h-0 flex-1 flex-col gap-3 pt-3 pb-5">
          <div className="flex flex-wrap gap-1.5">
            {VIEWS.map((v) => (
              <Button
                key={v.label}
                size="sm"
                variant={v.view === view ? "ink" : "paper"}
                onClick={() => setView(v.view)}
              >
                {v.label}
              </Button>
            ))}
          </div>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-line max-md:aspect-auto max-md:min-h-0 max-md:flex-1 sm:aspect-[16/9]">
            {car !== null ? (
              <React.Suspense
                fallback={
                  <Skeleton className="absolute inset-0 rounded-none" />
                }
              >
                <SponsorCarCanvas
                  car={shown}
                  wrapUrl={livery.cars[shown]?.hi ?? null}
                  base={livery.base}
                  topBoard={livery.topBoard ?? null}
                  view={carView}
                  spin={view === VIEWS[0]!.view}
                />
              </React.Suspense>
            ) : null}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function Picture({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={cn(
        "block h-auto w-full rounded-xl border border-line bg-paper-2",
        className,
      )}
    />
  );
}

/**
 * Every car in `livery`, then its roof board and classroom. `name` is the
 * school's, for the 3D view's title bar.
 */
export function FleetGallery({
  livery,
  name,
}: {
  livery: FleetLivery;
  name: string;
}) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("car");
  const open = BOARD_CARS.find((c) => c.id === wanted)?.id ?? null;
  const openCar = (car: BoardCarId | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (car) next.set("car", car);
        else next.delete("car");
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const roof = livery.topBoard;
  return (
    <div className="flex flex-col gap-8">
      <CarStillsHost />
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
        {BOARD_CARS.map((c) => {
          const painted = Boolean(livery.cars[c.id]);
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => openCar(c.id)}
                className="group flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-[0_3px_0_0_var(--color-paper-lip)] transition-transform outline-none hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-rush/20"
              >
                <CarStillPicture
                  job={stillJob(livery, c.id)}
                  alt={`${c.label} in ${name}'s livery`}
                />
                <span className="flex items-center justify-between gap-2 border-t border-line-soft px-3 py-2.5">
                  <span className="flex flex-col">
                    <span className="text-[14px] font-semibold text-ink">
                      {c.label}
                    </span>
                    <span className="text-[12px] text-ink-3">
                      {painted ? "In the livery" : "Body colour only"}
                    </span>
                  </span>
                  <span className="text-[12px] font-medium text-ink-3 group-hover:text-ink">
                    3D
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {roof || livery.room ? (
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          {roof ? (
            <figure className="m-0 flex flex-col gap-2">
              <figcaption className="text-[13px] font-semibold text-ink">
                Roof board
                <span className="ml-2 font-normal text-ink-3">
                  {roof.width} by {roof.height} m on the car's roof
                </span>
              </figcaption>
              <Picture
                src={roof.src}
                alt={`${name} roof board`}
                className="max-w-md"
              />
            </figure>
          ) : null}
          {livery.room ? (
            <figure className="m-0 flex flex-col gap-2">
              <figcaption className="text-[13px] font-semibold text-ink">
                In the classroom
                <span className="ml-2 font-normal text-ink-3">
                  The banner and posters on the walls round the table
                </span>
              </figcaption>
              <Picture
                src={livery.room.banner.lo}
                alt={`${name} classroom banner`}
              />
              <div className="grid grid-cols-2 gap-3">
                <Picture
                  src={livery.room.posters.logo}
                  alt={`${name} logo poster`}
                />
                <Picture
                  src={livery.room.posters.lessons}
                  alt={`${name} lessons poster`}
                />
              </div>
            </figure>
          ) : null}
        </div>
      ) : null}

      <CarViewer
        livery={livery}
        car={open}
        onCar={(car) => openCar(car)}
        onClose={() => openCar(null)}
        name={name}
      />
    </div>
  );
}
