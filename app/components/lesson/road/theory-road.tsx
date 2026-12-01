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
import {
  GRASS,
  GroundDefs,
  Prop,
  TAR,
} from "~/components/lesson/custom/street-art";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
import { LottieMoment } from "~/components/lesson/lottie-moment";
import { Button } from "~/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { roadTestId, type TheoryChapter } from "~/content/theory/course";
import { useVisitSponsor } from "~/lib/board/sponsor-visit";
import type { Stop } from "~/lib/lesson/course-progress";
import { layoutRoad, poseAtStop, ROAD } from "~/lib/lesson/road";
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
import { useCarDrive } from "./use-car-drive";

const stopId = (stop: Stop) =>
  stop.kind === "lesson" ? stop.lesson.id : roadTestId(stop.chapter);

const pct = (value: number, of: number) => `${(value / of) * 100}%`;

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
  const frameRef = React.useRef<HTMLDivElement>(null);
  const [party, setParty] = React.useState(0);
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
    const timer = window.setTimeout(() => {
      const el = stopRefs.current[target];
      if (!el || driving.current) return;
      const box = el.getBoundingClientRect();
      if (box.top < 96 || box.bottom > window.innerHeight - 96) {
        el.scrollIntoView({ block: "center", behavior: "auto" });
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [follow, ready, target]);

  // Scrolled away from the car: which way it is, for the button back; and
  // the chapter on screen, for the chip.
  const [away, setAway] = React.useState<"above" | "below" | null>(null);
  const [onScreen, setOnScreen] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!follow) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = stopRefs.current[target];
      const box = el?.getBoundingClientRect();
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
      road.stops.forEach((stop, i) => {
        if (stop.gateY !== undefined && stop.gateY + 40 < y) chapter = i;
      });
      setOnScreen(y > road.height ? null : chapter);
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
      style={{ aspectRatio: `${ROAD.width} / ${road.height}` }}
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
        viewBox={`0 0 ${ROAD.width} ${road.height}`}
        className={cn(
          "absolute inset-0 h-full w-full",
          compact && "theory-road-art",
        )}
      >
        <GroundDefs />
        {compact ? null : (
          <rect width={ROAD.width} height={road.height} fill={GRASS} />
        )}
        {/* Trees by the road, from above: where there is room. */}
        {road.stops.map((stop, i) => (
          <Trees
            key={i}
            x={stop.side === "left" ? 34 : 326}
            y={stop.y - 70}
            seed={i}
          />
        ))}

        {/* The board's road: a darker verge, the yellow edges, the tar and
            its broken white centre line. */}
        <g fill="none" strokeLinecap="butt" strokeLinejoin="round">
          <path
            d={road.path}
            strokeWidth={ROAD.roadWidth + 22}
            stroke="#126b27"
          />
          <path d={road.path} strokeWidth={ROAD.roadWidth} stroke="#e6b01c" />
          <path d={road.path} strokeWidth={ROAD.roadWidth - 5} stroke={TAR} />
          <path
            d={road.path}
            strokeWidth={2.2}
            strokeDasharray="13 13"
            stroke="#f4f4ee"
          />
        </g>

        {/* At each stop: a stop line in the car's lane; a chequered band
            right across the road at a road test. */}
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

        {/* Each chapter's gantry: posts and a beam over the road. */}
        {road.stops.map((stop, i) =>
          stop.gateY === undefined ? null : (
            <g key={i} className="fill-[#8b9098] dark:fill-[#5c6169]">
              <rect
                x={stop.x - half - 13}
                y={stop.gateY - 16}
                width={5}
                height={32}
                rx={1.5}
              />
              <rect
                x={stop.x + half + 8}
                y={stop.gateY - 16}
                width={5}
                height={32}
                rx={1.5}
              />
              <rect
                x={stop.x - half - 13}
                y={stop.gateY - 3}
                width={ROAD.roadWidth + 26}
                height={6}
                rx={2}
              />
            </g>
          ),
        )}

        {/* The road comes over the near hill, and ends at a barrier while
            the chapters after it are written. */}
        {compact ? null : (
          <RoadWorks x={road.stops.at(-1)!.x} y={road.height - 62} />
        )}

        {/* The car. */}
        <g
          ref={carRef}
          className={cn(
            !drive.driving && drive.arrived !== null && "road-car-parked",
          )}
          transform={`translate(${parked.x.toFixed(2)} ${parked.y.toFixed(2)}) rotate(${parked.angle.toFixed(2)})`}
        >
          <LiveryCar sponsor={sponsor} />
          {/* Its indicators, blinked once on arrival. */}
          <g className="road-car-lights" fill="#ffb020">
            <rect
              x={-CAR.width / 2 - 0.5}
              y={CAR.length / 2 - 6}
              width={3}
              height={3}
              rx={1}
            />
            <rect
              x={CAR.width / 2 - 2.5}
              y={CAR.length / 2 - 6}
              width={3}
              height={3}
              rx={1}
            />
            <rect
              x={-CAR.width / 2 - 0.5}
              y={-CAR.length / 2 + 3}
              width={3}
              height={3}
              rx={1}
            />
            <rect
              x={CAR.width / 2 - 2.5}
              y={-CAR.length / 2 + 3}
              width={3}
              height={3}
              rx={1}
            />
          </g>
        </g>
      </svg>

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
              top: pct(stop.gateY, road.height),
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
                  top: pct(stop.gateY - 20, road.height),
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
            top: pct(road.height - 30, road.height),
          }}
        >
          More chapters are on the way
        </p>
      )}

      {/* Which chapter is on screen, once its own sign has gone by. */}
      {follow && chip ? (
        <p
          key={chip.id}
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
          className="road-back dr-pop fixed right-4 z-30 h-12 rounded-full pr-5 pl-4 shadow-lg"
        >
          <Icon
            icon={away === "above" ? ChevronUpIcon : ChevronDownIcon}
            size={20}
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
                waiting={drive.driving}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StopNode({
  stop,
  n,
  arrived,
  waiting,
}: {
  stop: Stop;
  /** The lesson's number in its chapter. */
  n: number;
  /** The car has just reached it. */
  arrived: boolean;
  /** The car is on its way: the next stop opens when it gets there. */
  waiting: boolean;
}) {
  const free =
    stop.kind === "lesson"
      ? lessonFree(stop.chapter, stop.lesson)
      : stop.chapter.n <= FREE_CHAPTERS;
  const walled = useLessonWall(free);
  const next = stop.state === "next" && !waiting;
  const done = stop.state === "done";
  const title = stop.kind === "lesson" ? stop.lesson.title : "Road test";

  const warm =
    stop.kind === "lesson"
      ? () => warmLessonWhole(stop.lesson.file)
      : undefined;

  // A stop opens a small card, with its one button; the stop the car has
  // just pulled up at opens by itself.
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (arrived) setOpen(true);
  }, [arrived]);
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
                    "road-pad size-14 rounded-full! text-[18px] font-bold",
                    done &&
                      "bg-kenya-green text-kenya-green-foreground hover:bg-kenya-green",
                    next &&
                      "size-16 bg-rush text-primary-foreground hover:bg-rush",
                    !done && !next && "bg-surface text-ink-2 hover:bg-surface",
                  ),
            )}
          >
            {stop.kind === "road_test" ? (
              <ChapterPlate
                n={stop.chapter.n}
                dim={!done}
                className={cn(
                  "bg-surface",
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
          className="flex w-[min(19rem,calc(100vw-2rem))] flex-col gap-2.5 rounded-soft p-4"
        >
          <p className="m-0 text-[12px] font-bold tracking-wide text-ink-2 uppercase">
            Chapter {stop.chapter.n}
            {stop.kind === "lesson" ? ` · Lesson ${n}` : " · Road test"}
          </p>
          <p className="m-0 font-display text-[21px] leading-tight font-semibold text-ink">
            {stop.kind === "lesson"
              ? title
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
      <span className="road-label flex min-w-0 flex-col gap-1 rounded-[10px] border border-line bg-surface/95 px-2.5 py-1.5 shadow-xs">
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
          {title}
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

/** A red and white barrier across the road: it is still being built. */
function RoadWorks({ x, y }: { x: number; y: number }) {
  const w = ROAD.roadWidth + 10;
  const stripes = 7;
  return (
    <g transform={`translate(${x - w / 2} ${y})`}>
      <rect x={3} y={6} width={3} height={12} rx={1} fill="#6b7078" />
      <rect x={w - 6} y={6} width={3} height={12} rx={1} fill="#6b7078" />
      <rect width={w} height={9} rx={2} fill="#fff" />
      {Array.from({ length: stripes }, (_, k) => (
        <path
          key={k}
          d={`M ${(k * w) / stripes + 2} 9 l 5 -9 h ${w / stripes / 2} l -5 9 z`}
          fill="#e5243b"
        />
      ))}
      <rect width={w} height={9} rx={2} fill="none" stroke="#00000022" />
    </g>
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
const TREES = ["tree-oak", "tree-round", "tree-palm"] as const;

function Trees({ x, y, seed }: { x: number; y: number; seed: number }) {
  // Whole-number hashing, so the server and the phone place them alike.
  const r = (k: number) => {
    let h = Math.imul(seed * 31 + k + 1, 2654435761) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  return (
    <g>
      {[0, 1].map((k) => {
        const cx = Math.round(x + (r(k) - 0.5) * 22);
        const cy = Math.round(y + k * 78 + (r(k + 5) - 0.5) * 30);
        const name = TREES[Math.floor(r(k + 9) * TREES.length) % TREES.length];
        return (
          <g key={k} transform={`translate(${cx} ${cy})`}>
            <Prop name={name ?? "tree-oak"} size={0.85 + r(k + 3) * 0.25} />
          </g>
        );
      })}
    </g>
  );
}
