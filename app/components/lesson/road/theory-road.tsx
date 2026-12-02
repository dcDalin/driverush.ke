/**
 * The theory course as a road, in the Model Town Board's own paint: black
 * tar with yellow edges and a broken white centre line, on the board's
 * green, winding down the page from stop to stop. Each chapter starts
 * under a green gantry sign; each lesson is a stop beside the road; each
 * chapter ends at its road test, on a chequered band, where its plate is
 * earned.
 *
 * The car is the board's own saloon in the colour of the driving school on
 * the board this visit (`livery-car.tsx`). It is parked at the learner's
 * stop. When they come back having finished something, it drives to the
 * next stop (`use-car-drive.ts`), the page following it, and the stop it
 * reaches opens. Crossing into a new chapter throws confetti.
 *
 * How it is used follows what level maps in games do (Duolingo's path
 * above all; sources in `docs/lessons.md`):
 * - tapping a stop opens a small card with its name and one button, rather
 *   than starting it at once;
 * - the page opens at the learner's car, and a "My car" button brings them
 *   back when they scroll away;
 * - one chip says which chapter is on screen;
 * - only the stop to play and the car move; a done stop is green, with its
 *   stars, and can be played again.
 *
 * The drawing is SVG; the stops, signs and labels are HTML over it (real
 * buttons, real text), placed in the road's units (`theory-road.css`).
 * `compact` draws only the learner's chapter (home).
 */
import "./theory-road.css";

import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
} from "~/components/brand/icons";
import type { IsoName } from "~/components/lesson/custom/iso-sprites.gen";
import {
  CameraProvider,
  canDraw3d,
  Fallback2d,
  picturesOf,
  Stand,
  Thing,
  useCamera,
} from "~/components/lesson/custom/iso-stage";
import { GRASS, GroundDefs, TAR } from "~/components/lesson/custom/street-art";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import { LottieMoment } from "~/components/lesson/lottie-moment";
import type { RoadMark } from "~/components/lesson/scene3d/road-3d";
import { Button } from "~/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { roadTestId, type TheoryChapter } from "~/content/theory/course";
import { useVisitSponsor } from "~/lib/board/sponsor-visit";
import type { Stop } from "~/lib/lesson/course-progress";
import { camera } from "~/lib/lesson/iso";
import { layoutRoad, poseAtStop, ROAD } from "~/lib/lesson/road";
import { roadScenery } from "~/lib/lesson/road-scenery";
import {
  FREE_CHAPTERS,
  lessonFree,
  useLessonWall,
} from "~/lib/lesson/theory-paywall";
import { useTheoryStore } from "~/lib/lesson/theory-store";
import { playSfx } from "~/lib/sounds";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

import { ChapterPlate } from "../chapter-plate";
import { CAR, LiveryCar } from "./livery-car";
import { SchoolBillboard } from "./school-billboard";
import { PAGE_IN_MS, useCarDrive } from "./use-car-drive";

const Road3D = React.lazy(() => import("~/components/lesson/scene3d/road-3d"));

const stopId = (stop: Stop) =>
  stop.kind === "lesson" ? stop.lesson.id : roadTestId(stop.chapter);

const pct = (value: number, of: number) => `${(value / of) * 100}%`;

/** The road is seen from in front, 35 degrees up (`iso.ts`). */
const CAM = camera(0);
/** How tall a gantry stands, on the flat's own units. */
const GANTRY = 44;
/** A gantry's sign sits this far up the page from its feet (the flat's units). */
const GANTRY_LIFT = (GANTRY * CAM.rise) / CAM.d;

export function TheoryRoad({
  chapters,
  stops,
  ready,
  compact = false,
  follow = false,
}: {
  chapters: readonly TheoryChapter[];
  stops: readonly Stop[];
  /** The learner's progress has been read (the car may drive). */
  ready: boolean;
  /** Only the chapter the learner is in. */
  compact?: boolean;
  /** The page scrolls with the car as it drives. */
  follow?: boolean;
}) {
  const next = stops.find((s) => s.state === "next");
  const here = next?.chapter.id ?? chapters.at(-1)?.id;
  const drawn = React.useMemo(
    () => (compact ? stops.filter((s) => s.chapter.id === here) : [...stops]),
    [compact, stops, here],
  );
  const road = React.useMemo(() => {
    const starts = drawn.flatMap((s, i) =>
      i === 0 || drawn[i - 1]!.chapter.id !== s.chapter.id ? [i] : [],
    );
    return layoutRoad(drawn.length, starts);
  }, [drawn]);
  const ids = drawn.map(stopId);
  const nextAt = drawn.findIndex((s) => s.state === "next");
  const target = nextAt === -1 ? drawn.length - 1 : nextAt;

  const sponsor = useVisitSponsor();
  const sound = useTheoryStore((s) => s.sound);
  const carRef = React.useRef<SVGGElement>(null);
  const [car3d, setCar3d] = React.useState(false);
  const [want3d, setWant3d] = React.useState(false);
  const frameRef = React.useRef<HTMLDivElement>(null);
  // The 3D (three.js, the surfaces, the models) is asked for only once the
  // road comes near the screen: on a phone it starts under the cards.
  React.useEffect(() => {
    if (!canDraw3d()) return;
    const el = frameRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setWant3d(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setWant3d(true);
        observer.disconnect();
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [party, setParty] = React.useState(0);
  const scenery = React.useMemo(
    () => roadScenery(road, compact),
    [road, compact],
  );
  // What is painted on the road at each stop, and each chapter's gantry,
  // for the road's 3D picture (the drawing paints the same).
  const marks = React.useMemo<RoadMark[]>(
    () =>
      road.stops.map((stop, i) =>
        drawn[i]?.kind === "road_test"
          ? {
              kind: "chequers",
              x: stop.x - ROAD.roadWidth / 2 + 2.5,
              y: stop.y + CAR.length / 2 + 6,
              w: ROAD.roadWidth - 5,
            }
          : {
              kind: "stop-line",
              x: stop.x + 1.5,
              y: stop.y + CAR.length / 2 + 6,
              w: ROAD.roadWidth / 2 - 5,
            },
      ),
    [road, drawn],
  );
  const gates = React.useMemo(
    () =>
      road.stops.flatMap((stop) =>
        stop.gateY === undefined ? [] : [{ x: stop.x, y: stop.gateY }],
      ),
    [road],
  );
  const drive = useCarDrive({
    road,
    ids,
    order: stops.map(stopId),
    chapters: drawn.map((s) => s.chapter.id),
    target,
    ready,
    follow,
    carRef,
    frameRef,
    onDepart: () => {
      if (sound) playSfx("whoosh");
    },
    onArrive: (crossed) => {
      if (sound) playSfx(crossed ? "complete" : "reveal");
      if (crossed) setParty((n) => n + 1);
    },
  });
  React.useEffect(() => {
    if (!party) return;
    const timer = window.setTimeout(() => setParty(0), 3200);
    return () => window.clearTimeout(timer);
  }, [party]);

  // The page opens at the learner's car (unless the car is about to drive
  // there, which the page follows by itself).
  const stopRefs = React.useRef<(HTMLLIElement | null)[]>([]);
  const driving = React.useRef(false);
  React.useEffect(() => {
    driving.current = drive.driving;
  }, [drive.driving]);
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (!follow || !ready || opened.current) return;
    opened.current = true;
    // A learner already scrolling or tapping keeps the page where it is.
    let touched = false;
    const touch = () => {
      touched = true;
    };
    const events = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
    for (const e of events) {
      window.addEventListener(e, touch, { passive: true, once: true });
    }
    const timer = window.setTimeout(() => {
      for (const e of events) window.removeEventListener(e, touch);
      const el = stopRefs.current[target];
      if (!el || driving.current || touched) return;
      const box = el.getBoundingClientRect();
      if (box.top < 96 || box.bottom > window.innerHeight - 96) {
        el.scrollIntoView({ block: "center", behavior: "auto" });
      }
      // Not while the page is still coming in (`PAGE_IN_MS`).
    }, PAGE_IN_MS);
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, touch);
    };
  }, [follow, ready, target]);

  // Scrolled away from the car: which way it is, for the button back; and
  // the chapter on screen, for the chip.
  const [away, setAway] = React.useState<"above" | "below" | null>(null);
  const [onScreen, setOnScreen] = React.useState<number | null>(null);
  // Where the button back to the car sits: in the middle, or to one side
  // when a stop is under the middle (it would cover the stop's pad).
  const [backAt, setBackAt] = React.useState<"middle" | "left" | "right">(
    "middle",
  );
  const chipWidth = React.useRef(240);
  React.useEffect(() => {
    if (!follow) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = stopRefs.current[target];
      const box = el?.getBoundingClientRect();
      const stops = stopRefs.current
        .map((s) => s?.getBoundingClientRect())
        .filter((b): b is DOMRect => !!b);
      const covers = (l: number, t: number, r: number, b: number) =>
        stops.some(
          (s) => s.left < r && s.right > l && s.top < b && s.bottom > t,
        );
      // The button's band: above the tab bar on a phone, 2rem up on a big
      // screen (as `.road-back` places it); about 8rem wide.
      const wide = window.innerWidth >= 1024;
      const backBottom = window.innerHeight - (wide ? 32 : 92);
      const backTop = backBottom - 44;
      const mid = window.innerWidth / 2;
      setBackAt(
        !covers(mid - 70, backTop, mid + 70, backBottom)
          ? "middle"
          : !covers(
                window.innerWidth - 160,
                backTop,
                window.innerWidth,
                backBottom,
              )
            ? "right"
            : "left",
      );
      setAway(
        !box
          ? null
          : box.bottom < 90
            ? "above"
            : box.top > window.innerHeight - 90
              ? "below"
              : null,
      );
      const area = frameRef.current?.getBoundingClientRect();
      if (!area || area.height === 0) return;
      // The road unit under a third of the way down the screen.
      const y =
        ((window.innerHeight * 0.33 - area.top) / area.height) * road.height;
      let chapter: number | null = null;
      // A chapter's own sign on screen says which chapter it is: the chip
      // steps aside (it would sit on the sign).
      const top = ((88 - area.top) / area.height) * road.height;
      const bottom =
        ((window.innerHeight - area.top) / area.height) * road.height;
      let signShowing = false;
      road.stops.forEach((stop, i) => {
        if (stop.gateY === undefined) return;
        if (stop.gateY + 40 < y) chapter = i;
        if (stop.gateY > top - 30 && stop.gateY < bottom) signShowing = true;
      });
      // The chip rides at the top left: it steps aside while a stop (and
      // the car parked at one) is under it.
      const left = area.left + 12;
      const underChip = covers(left, 84, left + chipWidth.current, 128);
      setOnScreen(y > road.height || signShowing || underChip ? null : chapter);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [follow, target, road]);

  if (drawn.length === 0) return null;
  const parked = poseAtStop(road, target);
  const chip = onScreen === null ? undefined : drawn[onScreen]?.chapter;
  const chipDone = chip
    ? drawn.filter(
        (s) =>
          s.chapter.id === chip.id && s.kind === "lesson" && s.state === "done",
      ).length
    : 0;
  const half = ROAD.roadWidth / 2;

  return (
    <div
      ref={frameRef}
      className={cn(
        "theory-road relative mx-auto w-full max-w-[30rem]",
        !compact &&
          "road-scene overflow-clip rounded-[22px] border border-line",
      )}
      style={{ aspectRatio: `${ROAD.width} / ${road.height * CAM.d}` }}
    >
      {party ? (
        <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
          <LottieMoment
            key={party}
            name="chapter"
            className="aspect-square w-[min(100vw,30rem)]"
          />
        </div>
      ) : null}

      <svg
        aria-hidden
        viewBox={`0 0 ${ROAD.width} ${(road.height * CAM.d).toFixed(2)}`}
        className={cn(
          "absolute inset-0 h-full w-full overflow-visible transition-opacity duration-500",
          compact && "theory-road-art",
          car3d && "opacity-0",
        )}
      >
        <GroundDefs />
        <CameraProvider>
          <g transform={CAM.ground}>
            {compact ? null : (
              <rect width={ROAD.width} height={road.height} fill={GRASS} />
            )}

            {/* The board's road: a darker verge, the yellow edges, the
                tar and its broken white centre line. */}
            <g fill="none" strokeLinecap="butt" strokeLinejoin="round">
              {/* its shadow on the board: the road is a raised strip */}
              <path
                d={road.path}
                strokeWidth={ROAD.roadWidth + 26}
                stroke="#0b3d17"
                opacity={0.45}
                transform="translate(3 9)"
              />
              <path
                d={road.path}
                strokeWidth={ROAD.roadWidth + 26}
                stroke="#9d6847"
              />
              {/* the near edge of the tar, in shade */}
              <path
                d={road.path}
                strokeWidth={ROAD.roadWidth}
                stroke="#9a7410"
                transform="translate(0 4)"
              />
              <path
                d={road.path}
                strokeWidth={ROAD.roadWidth}
                stroke="#e6b01c"
              />
              <path
                d={road.path}
                strokeWidth={ROAD.roadWidth - 6}
                stroke={TAR}
              />
              <path
                d={road.path}
                strokeWidth={2.2}
                strokeDasharray="13 13"
                stroke="#f4f4ee"
              />
            </g>

            {/* At each stop: a stop line in the car's lane; a chequered
                band right across the road at a road test. */}
            {road.stops.map((stop, i) =>
              drawn[i]?.kind === "road_test" ? (
                <Chequers
                  key={i}
                  x={stop.x - half + 2.5}
                  y={stop.y + CAR.length / 2 + 6}
                  width={ROAD.roadWidth - 5}
                />
              ) : (
                <rect
                  key={i}
                  x={stop.x + 1.5}
                  y={stop.y + CAR.length / 2 + 6}
                  width={half - 5}
                  height={3.5}
                  fill="#f4f4ee"
                />
              ),
            )}

            {/* What stands on the board, far to near: trees, bushes, a
                lamp and a house at each stop, each chapter's gantry, the
                road works at the end (`road-scenery.ts`). */}
            {scenery.map((thing, i) => (
              <Thing
                key={i}
                name={thing.name as IsoName}
                x={thing.x}
                y={thing.y}
                heading={thing.heading}
                size={thing.size}
              />
            ))}
            {road.stops.map((stop, i) =>
              stop.gateY === undefined ? null : (
                <Gantry key={i} x={stop.x} y={stop.gateY} />
              ),
            )}

            {/* The car: this picture of it until its 3D one is up. */}
            <g
              ref={carRef}
              transform={`translate(${parked.x.toFixed(2)} ${parked.y.toFixed(2)})`}
              style={{ opacity: car3d ? 0 : 1 }}
            >
              <LiveryCar sponsor={sponsor} pose={parked} />
            </g>
          </g>
        </CameraProvider>
      </svg>

      {/* The road in 3D, laid over its drawing (`scene3d/road-3d.tsx`). */}
      {want3d ? (
        <Fallback2d onFail={() => setCar3d(false)}>
          <React.Suspense fallback={null}>
            <Road3D
              frameRef={frameRef}
              carRef={carRef}
              road={road}
              scenery={scenery}
              marks={marks}
              gates={gates}
              sponsor={sponsor}
              compact={compact}
              onLive={setCar3d}
            />
          </React.Suspense>
        </Fallback2d>
      ) : null}

      {/* Each chapter's sign. */}
      {road.stops.map((stop, i) => {
        const chapter = drawn[i]?.chapter;
        if (stop.gateY === undefined || !chapter) return null;
        return (
          <h2
            key={chapter.id}
            id={`road-${chapter.id}`}
            className="road-gantry m-0 flex flex-col items-center rounded-[5px] border-2 border-white/80 bg-kenya-green px-3 py-1.5 text-center text-kenya-green-foreground shadow-sm"
            style={{
              left: pct(stop.x, ROAD.width),
              top: pct(stop.gateY - GANTRY_LIFT, road.height),
            }}
          >
            <span className="text-[10.5px] leading-tight font-semibold tracking-[0.14em] uppercase opacity-85">
              Chapter {chapter.n}
            </span>
            <span className="text-[15px] leading-tight font-bold">
              {chapter.title}
            </span>
          </h2>
        );
      })}

      {/* Where the course skips chapters not written yet, the road says
          so, so "Chapter 1" then "Chapter 6" is not a mystery. */}
      {road.stops.map((stop, i) => {
        const chapter = drawn[i]?.chapter;
        if (stop.gateY === undefined || !chapter || i === 0) return null;
        const before = drawn[i - 1]?.chapter.n ?? chapter.n - 1;
        if (chapter.n <= before + 1) return null;
        return (
          <p
            key={`gap-${chapter.id}`}
            className="road-end m-0 rounded-[6px] bg-surface/95 px-2.5 py-1 text-center text-[12px] font-semibold text-ink-2 shadow-xs"
            style={{
              left: pct(ROAD.width / 2, ROAD.width),
              top: pct(
                stop.gateY - ROAD.step * 0.42 - GANTRY_LIFT,
                road.height,
              ),
            }}
          >
            {chapter.n - before === 2
              ? `Chapter ${before + 1} is on the way`
              : `Chapters ${before + 1} to ${chapter.n - 1} are on the way`}
          </p>
        );
      })}

      {/* The school's billboard, once a chapter: beside the chapter's sign,
          on the side the road leaves empty (stops and labels are below). */}
      {sponsor
        ? road.stops.map((stop, i) =>
            stop.gateY === undefined ? null : (
              <SchoolBillboard
                key={i}
                sponsor={sponsor}
                style={{
                  left: pct(stop.side === "left" ? 290 : 70, ROAD.width),
                  top: pct(stop.gateY - GANTRY_LIFT, road.height),
                }}
              />
            ),
          )
        : null}

      {compact ? null : (
        <p
          className="road-end m-0 rounded-[6px] bg-surface/95 px-2.5 py-1 text-center text-[12px] font-semibold text-ink-2 shadow-xs"
          style={{
            left: pct(road.stops.at(-1)!.x, ROAD.width),
            top: pct(road.height - 40, road.height),
          }}
        >
          More chapters are on the way
        </p>
      )}

      {/* Which chapter is on screen, once its own sign has gone by. */}
      {follow && chip ? (
        <p
          key={chip.id}
          ref={(el) => {
            if (el) chipWidth.current = el.offsetWidth;
          }}
          className="road-chip dr-rise m-0 flex items-center gap-2 rounded-full bg-ink/90 py-1.5 pr-3.5 pl-1.5 text-[13px] font-semibold text-paper shadow-md backdrop-blur"
        >
          <span className="grid size-6 place-items-center rounded-full bg-kenya-green text-[12px] font-bold text-kenya-green-foreground">
            {chip.n}
          </span>
          {chip.title}
          <span className="text-paper/65">
            {chipDone}/{chip.lessons.length}
          </span>
        </p>
      ) : null}

      {/* Scrolled away from the car: one tap back to it. */}
      {follow && away ? (
        <Button
          type="button"
          variant="ink"
          onClick={() =>
            stopRefs.current[target]?.scrollIntoView({
              block: "center",
              behavior: "smooth",
            })
          }
          data-at={backAt}
          className="road-back dr-pop fixed z-30 h-10 rounded-full pr-4 pl-3 text-[14px] shadow-lg"
        >
          <Icon
            icon={away === "above" ? ChevronUpIcon : ChevronDownIcon}
            size={18}
          />
          My car
        </Button>
      ) : null}

      <ol className="m-0 list-none p-0">
        {drawn.map((stop, i) => {
          const at = road.stops[i]!;
          return (
            <li
              key={ids[i]}
              ref={(el) => {
                stopRefs.current[i] = el;
              }}
              className="road-stop"
              data-side={at.side}
              data-kind={stop.kind}
              style={{
                left: pct(at.x, ROAD.width),
                top: pct(at.y, road.height),
              }}
            >
              <StopNode
                stop={stop}
                n={
                  drawn
                    .slice(0, i + 1)
                    .filter(
                      (s) =>
                        s.kind === "lesson" && s.chapter.id === stop.chapter.id,
                    ).length
                }
                arrived={drive.arrived === i}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A title whose hyphenated words ("4-second") never break at the hyphen. */
function keepWhole(text: string): React.ReactNode {
  const parts = text.split(/(\S+-\S+)/);
  return parts.length === 1
    ? text
    : parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      );
}

function StopNode({
  stop,
  n,
  arrived,
}: {
  stop: Stop;
  /** The lesson's number in its chapter. */
  n: number;
  /** The car has just reached it. */
  arrived: boolean;
}) {
  const free =
    stop.kind === "lesson"
      ? lessonFree(stop.chapter, stop.lesson)
      : stop.chapter.n <= FREE_CHAPTERS;
  const walled = useLessonWall(free);
  // The stop to play shows as soon as the road opens, even while the car is
  // still on its way there.
  const next = stop.state === "next";
  const done = stop.state === "done";
  const title = stop.kind === "lesson" ? stop.lesson.title : "Road test";

  const warm =
    stop.kind === "lesson"
      ? () => warmLessonWhole(stop.lesson.file)
      : undefined;

  // A stop opens a small card, with its one button; the stop the car has
  // just pulled up at opens by itself.
  const [open, setOpen] = React.useState(false);
  // Opened by the car arriving, not by a tap: the card keeps the focus off
  // its button, so the page is not scrolled to it.
  const byArrival = React.useRef(false);
  React.useEffect(() => {
    if (!arrived) return;
    byArrival.current = true;
    setOpen(true);
  }, [arrived]);
  // A card left open while the page scrolls would sit over other stops:
  // a scroll by the learner closes it, and leaves the focus where it is
  // (handing it back to the stop would scroll the page back to it).
  const byScroll = React.useRef(false);
  React.useEffect(() => {
    if (!open) return;
    const startY = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - startY) > 40) {
        byScroll.current = true;
        setOpen(false);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open]);
  const playing = stop.kind === "lesson" && stop.inProgress;
  const cta =
    stop.kind === "road_test"
      ? done
        ? "Take it again"
        : "Take the road test"
      : done
        ? "Play it again"
        : playing
          ? "Continue"
          : "Start";
  const status =
    stop.kind === "road_test"
      ? done
        ? `Passed${stop.best !== null ? `, best ${stop.best}%` : ""}. The plate is yours.`
        : `10 questions from the chapter. 8 right first time earns the plate${stop.best !== null ? ` (best so far ${stop.best}%)` : ""}.`
      : walled
        ? "This lesson needs a pass."
        : done
          ? "Done. Play it again to earn more stars."
          : playing
            ? "You are part of the way through."
            : next
              ? "Up next: about 5 minutes."
              : "About 5 minutes. You can take it early.";

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            // The lesson's own chunk is asked for as the finger lands.
            onPointerEnter={warm}
            onFocus={warm}
            onTouchStart={warm}
            aria-label={`${title}${done ? ", done" : ""}${walled ? ", needs a pass" : ""}`}
            aria-current={next ? "step" : undefined}
            data-state={done ? "done" : next ? "next" : "todo"}
            className={cn(
              "relative grid h-auto shrink-0 place-items-center p-0 outline-none hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white",
              arrived && "road-arrived",
              stop.kind === "road_test"
                ? "rounded-[10px]!"
                : cn(
                    "road-pad h-11 w-14 rounded-[50%]! text-[18px] font-bold",
                    done &&
                      "bg-kenya-green text-kenya-green-foreground hover:bg-kenya-green",
                    next &&
                      "h-12 w-16 bg-rush text-primary-foreground hover:bg-rush",
                    !done && !next && "bg-surface text-ink-2 hover:bg-surface",
                  ),
            )}
          >
            {stop.kind === "road_test" ? (
              <ChapterPlate
                n={stop.chapter.n}
                dim={!done}
                className={cn(
                  // Earned, it is the yellow plate the result showed.
                  !done && "bg-surface",
                  next && "road-next border-solid border-rush text-ink",
                )}
              />
            ) : walled ? (
              <Icon icon={LockIcon} size={22} />
            ) : done ? (
              <Icon icon={CheckIcon} size={26} />
            ) : next ? (
              <Icon icon={PlayIcon} size={26} />
            ) : (
              n
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          sideOffset={10}
          collisionPadding={12}
          onOpenAutoFocus={(event) => {
            if (byArrival.current) event.preventDefault();
            byArrival.current = false;
          }}
          onCloseAutoFocus={(event) => {
            if (byScroll.current) event.preventDefault();
            byScroll.current = false;
          }}
          className="flex w-[min(19rem,calc(100vw-2rem))] flex-col gap-2.5 rounded-soft p-4"
        >
          <p className="m-0 text-[12px] font-bold tracking-wide text-ink-2 uppercase">
            Chapter {stop.chapter.n}
            {stop.kind === "lesson" ? ` · Lesson ${n}` : " · Road test"}
          </p>
          <p className="m-0 font-display text-[21px] leading-tight font-semibold text-ink">
            {stop.kind === "lesson"
              ? keepWhole(title)
              : `Road test: ${stop.chapter.title}`}
          </p>
          {stop.kind === "lesson" && stop.stars > 0 ? (
            <span
              className="flex gap-1 text-kenya-gold"
              aria-label={`${stop.stars} of 3 stars`}
            >
              {[1, 2, 3].map((k) => (
                <Icon
                  key={k}
                  icon={StarIcon}
                  size={18}
                  className={k <= stop.stars ? "" : "opacity-25"}
                />
              ))}
            </span>
          ) : null}
          <p className="m-0 text-[14.5px] leading-snug text-ink-2">{status}</p>
          <Button
            asChild
            size="lg"
            variant={done ? "paper" : "rush"}
            className="mt-1 w-full"
          >
            <Link prefetch={linkPrefetch()} to={stop.href}>
              {done ? null : <Icon icon={PlayIcon} size={18} />}
              {cta}
            </Link>
          </Button>
        </PopoverContent>
      </Popover>
      {/* The label is part of the stop: a tap on it opens the same card.
          The stop's button already says all of this to a screen reader. */}
      {}
      <span
        aria-hidden
        onClick={() => setOpen(true)}
        onPointerEnter={warm}
        onTouchStart={warm}
        className="road-label flex min-w-0 cursor-pointer flex-col gap-1 rounded-[10px] border border-line bg-surface/95 px-2.5 py-1.5 shadow-xs"
      >
        {next ? (
          <span className="dr-pop w-fit rounded-[5px] bg-ink px-2 py-0.5 text-[10.5px] font-bold tracking-[0.12em] text-paper uppercase [[data-side=right]_&]:self-end">
            {stop.kind === "lesson" && stop.inProgress ? "Continue" : "Start"}
          </span>
        ) : null}
        <span
          className={cn(
            "text-[14px] leading-tight font-semibold",
            done || next ? "text-ink" : "text-ink-2",
          )}
        >
          {keepWhole(title)}
        </span>
        {stop.kind === "lesson" && stop.stars > 0 ? (
          <span
            className="flex gap-0.5 text-kenya-gold [[data-side=right]_&]:justify-end"
            aria-label={`${stop.stars} of 3 stars`}
          >
            {[1, 2, 3].map((k) => (
              <Icon
                key={k}
                icon={StarIcon}
                size={12}
                className={k <= stop.stars ? "" : "opacity-25"}
              />
            ))}
          </span>
        ) : stop.kind === "road_test" ? (
          <span className="text-[12px] leading-tight text-ink-3">
            {done
              ? `Passed${stop.best !== null ? `, best ${stop.best}%` : ""}`
              : stop.best !== null
                ? `Best ${stop.best}% so far`
                : "80% passes"}
          </span>
        ) : null}
      </span>
    </>
  );
}

/** A chapter's gantry: two posts and a beam over the road, standing up. */
function Gantry({ x, y }: { x: number; y: number }) {
  const cam = useCamera();
  const span = ROAD.roadWidth + 26;
  const tall = GANTRY * cam.rise;
  return (
    <Stand x={x} y={y}>
      <g className="fill-[#8b9098] dark:fill-[#6c717a]">
        {[-1, 1].map((side) => (
          <g key={side}>
            <ellipse
              cx={side * (span / 2) + 3}
              cy={0.5}
              rx={6}
              ry={2.4}
              fill="#050608"
              opacity={0.28}
            />
            <rect
              x={side * (span / 2) - 2.5}
              y={-tall}
              width={5}
              height={tall}
              rx={1.5}
            />
          </g>
        ))}
        <rect
          x={-span / 2 - 3}
          y={-tall - 2}
          width={span + 6}
          height={6}
          rx={2}
        />
      </g>
    </Stand>
  );
}

/** A chequered band across the road: a road test's line. */
function Chequers({ x, y, width }: { x: number; y: number; width: number }) {
  const size = 4.2;
  const cols = Math.floor(width / size);
  const pad = (width - cols * size) / 2;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={size * 2}
        fill="#f4f4f4"
        opacity={0.95}
      />
      {Array.from({ length: cols * 2 }, (_, k) => {
        const col = k % cols;
        const row = Math.floor(k / cols);
        return (col + row) % 2 === 0 ? (
          <rect
            key={k}
            x={x + pad + col * size}
            y={y + row * size}
            width={size}
            height={size}
            fill="#1b1d22"
          />
        ) : null;
      })}
    </g>
  );
}

/**
 * A tree or two beside the road, the same every time for a place: little
 * models (Kenney's, CC0), as on a model town's table.
 */

/** Every picture the road stands up, for saving offline with the course. */
export const ROAD_PICTURES = (() => {
  const all = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return picturesOf(0, {
    you: all,
    "saloon-white": all,
    lamp: [0],
    cone: undefined,
    barrier: [90],
    bush: undefined,
    planter: undefined,
    "house-a": [0, 180],
    "house-b": [0, 180],
    "house-c": [0, 180],
    shop: [0, 180],
    "tree-oak": undefined,
    "tree-round": undefined,
    "tree-palm": undefined,
    "tree-large": undefined,
    "tree-small": undefined,
  });
})();
