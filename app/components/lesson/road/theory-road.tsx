/**
 * The theory course as a road, seen from above like the Model Town Board:
 * asphalt with Kenya's yellow edge lines and a broken white centre line,
 * winding down the page from stop to stop. Each chapter starts under a
 * green gantry sign; each lesson is a stop beside the road; each chapter
 * ends at its road test, on a chequered band, where its plate is earned.
 *
 * A car in a driving school's livery (the school on the board this visit)
 * is parked at the learner's stop. When they come back having finished
 * something, it drives to the next stop (`use-car-drive.ts`), the page
 * following it, and the stop it reaches opens. Crossing into a new chapter
 * throws confetti.
 *
 * The drawing is SVG; the stops, signs and labels are HTML over it (real
 * links, real text), placed in the road's units (`theory-road.css`).
 * `compact` draws only the learner's chapter (home).
 */
import "./theory-road.css";

import * as React from "react";
import { Link } from "react-router";

import { CelebrationConfetti } from "~/components/brand/celebration-confetti";
import { Icon } from "~/components/brand/icon";
import {
  CheckIcon,
  LockIcon,
  PlayIcon,
  StarIcon,
} from "~/components/brand/icons";
import { warmLessonWhole } from "~/components/lesson/lazy-blocks";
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
import { HORIZON, Horizon, NearHill } from "./horizon";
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
    // The whole course has its horizon; a single chapter (home) does not.
    return layoutRoad(drawn.length, starts, compact ? 0 : HORIZON);
  }, [drawn, compact]);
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

  if (drawn.length === 0) return null;
  const parked = poseAtStop(road, target);
  const half = ROAD.roadWidth / 2;

  return (
    <div
      ref={frameRef}
      className={cn(
        "theory-road relative mx-auto w-full max-w-[30rem]",
        !compact &&
          "road-scene overflow-hidden rounded-[22px] border border-line",
      )}
      style={{ aspectRatio: `${ROAD.width} / ${road.height}` }}
    >
      {party ? (
        <CelebrationConfetti
          key={party}
          className="pointer-events-none fixed inset-0 z-40"
          bursts={3}
        />
      ) : null}

      <svg
        aria-hidden
        viewBox={`0 0 ${ROAD.width} ${road.height}`}
        className={cn(
          "absolute inset-0 h-full w-full",
          compact && "theory-road-art",
        )}
      >
        {compact ? null : <Horizon />}
        {/* Trees by the road, from above: where there is room. */}
        {road.stops.map((stop, i) => (
          <Trees
            key={i}
            x={stop.side === "left" ? 34 : 326}
            y={stop.y - 70}
            seed={i}
          />
        ))}

        {/* Verge, shoulder, asphalt, yellow edge lines, white centre line. */}
        <g fill="none" strokeLinecap="butt" strokeLinejoin="round">
          <path
            d={road.path}
            strokeWidth={ROAD.roadWidth + 46}
            className="stroke-kenya-green/10"
          />
          <path
            d={road.path}
            strokeWidth={ROAD.roadWidth + 9}
            className="stroke-[#c8ccd2] dark:stroke-[#1c1f25]"
          />
          <path d={road.path} strokeWidth={ROAD.roadWidth} stroke="#f4c20d" />
          <path
            d={road.path}
            strokeWidth={ROAD.roadWidth - 5}
            className="stroke-[#3a3d45] dark:stroke-[#2b2e36]"
          />
          <path
            d={road.path}
            strokeWidth={2}
            strokeDasharray="13 13"
            stroke="#f4f4f4"
            opacity={0.92}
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
              fill="#f4f4f4"
              opacity={0.92}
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
          <>
            <NearHill />
            <RoadWorks x={road.stops.at(-1)!.x} y={road.height - 62} />
          </>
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

      <ol className="m-0 list-none p-0">
        {drawn.map((stop, i) => {
          const at = road.stops[i]!;
          return (
            <li
              key={ids[i]}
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

  return (
    <>
      <Link
        prefetch={linkPrefetch()}
        to={stop.href}
        // The route's code comes with `prefetch`; the lesson's own chunk
        // is asked for here, as the finger lands.
        onPointerEnter={warm}
        onFocus={warm}
        onTouchStart={warm}
        aria-label={`${title}${done ? ", done" : ""}${walled ? ", needs a pass" : ""}`}
        aria-current={next ? "step" : undefined}
        data-state={done ? "done" : next ? "next" : "todo"}
        className={cn(
          "relative grid shrink-0 place-items-center outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rush",
          arrived && "road-arrived",
          stop.kind === "road_test"
            ? "rounded-[10px]"
            : cn(
                "road-pad size-14 rounded-full text-[17px] font-bold",
                done && "bg-kenya-green text-kenya-green-foreground",
                next && "size-16 bg-rush text-primary-foreground",
                !done && !next && "bg-surface text-ink-3",
              ),
        )}
      >
        {stop.kind === "road_test" ? (
          <ChapterPlate
            n={stop.chapter.n}
            dim={!done}
            className={cn(
              next && "road-next border-solid border-rush text-ink",
            )}
          />
        ) : walled ? (
          <Icon icon={LockIcon} size={20} />
        ) : done ? (
          <Icon icon={CheckIcon} size={24} />
        ) : next ? (
          <Icon icon={PlayIcon} size={24} />
        ) : (
          n
        )}
      </Link>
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

/** A few tree canopies seen from above, the same every time for a place. */
function Trees({ x, y, seed }: { x: number; y: number; seed: number }) {
  // Whole-number hashing, so the server and the phone place them alike.
  const r = (k: number) => {
    let h = Math.imul(seed * 31 + k + 1, 2654435761) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  return (
    <g>
      {[0, 1, 2].map((k) => {
        const cx = Math.round(x + (r(k) - 0.5) * 34);
        const cy = Math.round(y + (r(k + 5) - 0.5) * 120);
        const size = Math.round(9 + r(k + 9) * 8);
        return (
          <g key={k}>
            <circle cx={cx + 2} cy={cy + 3} r={size} className="fill-ink/8" />
            <circle cx={cx} cy={cy} r={size} className="fill-kenya-green/35" />
            <circle
              cx={cx - size * 0.25}
              cy={cy - size * 0.25}
              r={size * 0.55}
              className="fill-kenya-green/30"
            />
          </g>
        );
      })}
    </g>
  );
}
