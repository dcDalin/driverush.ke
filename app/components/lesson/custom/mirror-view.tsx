/**
 * `<MirrorView id at="right-blind" skills why>Which mirror shows the boda?</MirrorView>`:
 * your car from above, heading up the left lane (Kenya keeps left), with a
 * boda boda (or a car) somewhere behind or beside it. Tap a mirror to see
 * what it shows (its view as a cone); then say which one shows the boda,
 * or that none does and only a look over your shoulder will.
 *
 * Where it can be (`at`): `behind` (the inside mirror), `right-behind` and
 * `left-behind` (the door mirrors), `right-blind` and `left-blind` (beside
 * your back wheels: no mirror). Which mirror sees it is worked out from
 * the cones (`seenBy`), so the picture and the answer always agree.
 */
import * as React from "react";

import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { pickScore } from "~/lib/lesson/score";

import { AnswerButton, type AnswerState, Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";

export type MirrorSpot =
  "behind" | "right-behind" | "left-behind" | "right-blind" | "left-blind";
export type Mirror = "inside" | "left" | "right";

const W = 300;
const H = 300;
const CAR = { x: 110, y: 120, w: 22, l: 46 };
const MIRRORS: Record<
  Mirror,
  { x: number; y: number; aim: number; half: number }
> = {
  // aim: degrees from straight back, + to the car's right.
  inside: { x: CAR.x, y: CAR.y - 12, aim: 0, half: 11 },
  right: { x: CAR.x + CAR.w / 2 + 3, y: CAR.y - 10, aim: 15, half: 10 },
  left: { x: CAR.x - CAR.w / 2 - 3, y: CAR.y - 10, aim: -15, half: 10 },
};
const SPOTS: Record<MirrorSpot, { x: number; y: number }> = {
  behind: { x: CAR.x, y: 250 },
  "right-behind": { x: 172, y: 262 },
  "left-behind": { x: 78, y: 236 },
  "right-blind": { x: 146, y: 132 },
  "left-blind": { x: 80, y: 130 },
};
const NAME: Record<Mirror, string> = {
  inside: "The inside mirror",
  left: "The left door mirror",
  right: "The right door mirror",
};
const NONE = "None: only a look over my shoulder";

/** The mirror whose view holds a point, if any. */
export function seenBy(point: { x: number; y: number }): Mirror | null {
  for (const name of ["inside", "right", "left"] as const) {
    const m = MIRRORS[name];
    const dx = point.x - m.x;
    const dy = point.y - m.y;
    if (dy <= 0) continue;
    const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
    // The inside mirror looks through the back window, past the car's body.
    if (Math.abs(angle - m.aim) <= m.half) return name;
  }
  return null;
}

const CHOICES: (Mirror | "none")[] = ["inside", "left", "right", "none"];

export function MirrorView({
  at,
  hazard = "boda",
  why,
  children,
}: {
  id: string;
  at: MirrorSpot;
  /** What is there: a boda boda (the usual one) or a car. */
  hazard?: "boda" | "car";
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const spot = SPOTS[at];
  const right = seenBy(spot) ?? "none";
  const rightAt = CHOICES.indexOf(right);
  const [looking, setLooking] = React.useState<Mirror[]>([]);
  const q = useQuestion<number>({
    block,
    why,
    choices: CHOICES.length,
    ready: (a) => a !== null,
    judge: (i) => {
      const pick = CHOICES[i];
      return {
        right: i === rightAt,
        message:
          right === "none"
            ? i === rightAt
              ? "It sits beside your back wheel, where no mirror reaches. That is the blind spot."
              : "Tap that mirror: its view misses the spot beside your back wheel. Only a look over your shoulder covers it."
            : i === rightAt
              ? `${NAME[right as Mirror]} shows it.`
              : pick === "none"
                ? `A mirror does show it: ${NAME[right as Mirror].toLowerCase()}. The blind spot is beside you, not far behind.`
                : `Not that one. ${NAME[right as Mirror]} shows it.`,
      };
    },
    score: (misses) => pickScore(CHOICES.length, misses),
  });
  const shown = q.showAnswer
    ? (["inside", "left", "right"] as Mirror[])
    : looking;

  const stateOf = (i: number): AnswerState => {
    const picked = q.answer === i;
    if (q.showAnswer) {
      if (i === rightAt) return picked ? "right" : "missed";
      return picked ? "wrong" : "idle";
    }
    if (q.missed.includes(i)) return "wrong";
    return picked ? "picked" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-soft border border-line">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block w-full max-w-[340px] bg-[#2f7d3a]"
          role="img"
          aria-label={`Your car from above, heading up the left lane, with a ${hazard === "boda" ? "boda boda" : "car"} behind or beside it. ${shown.length ? `Showing what ${shown.map((m) => NAME[m].toLowerCase()).join(", ")} sees.` : ""}`}
        >
          <rect x="60" y="0" width="160" height={H} fill="#3a3d42" />
          <line
            x1="140"
            x2="140"
            y1="0"
            y2={H}
            stroke="#f4f4ee"
            strokeDasharray="10 10"
            strokeWidth="2"
          />
          {/* what each mirror shows */}
          {shown.map((m) => {
            const mirror = MIRRORS[m];
            const reach = 220;
            const a = ((mirror.aim - mirror.half) * Math.PI) / 180;
            const b = ((mirror.aim + mirror.half) * Math.PI) / 180;
            return (
              <path
                key={m}
                d={`M ${mirror.x} ${mirror.y} L ${mirror.x + reach * Math.sin(a)} ${mirror.y + reach * Math.cos(a)} L ${mirror.x + reach * Math.sin(b)} ${mirror.y + reach * Math.cos(b)} Z`}
                fill={m === "inside" ? "#7fb2ff" : "#ffd166"}
                opacity="0.32"
              />
            );
          })}
          {/* your car, nose up */}
          <rect
            x={CAR.x - CAR.w / 2}
            y={CAR.y - CAR.l / 2}
            width={CAR.w}
            height={CAR.l}
            rx="5"
            fill="#e6b01c"
            stroke="#16181d"
          />
          <rect
            x={CAR.x - CAR.w / 2 + 3}
            y={CAR.y - CAR.l / 2 + 8}
            width={CAR.w - 6}
            height="9"
            rx="2"
            fill="#16181d"
            opacity="0.55"
          />
          {(["left", "right"] as const).map((m) => (
            <rect
              key={m}
              x={MIRRORS[m].x - 2.5}
              y={MIRRORS[m].y - 2}
              width="5"
              height="4"
              rx="1"
              fill="#16181d"
            />
          ))}
          {/* the one to find */}
          <g transform={`translate(${spot.x} ${spot.y})`}>
            {hazard === "boda" ? (
              <>
                <rect
                  x="-3"
                  y="-11"
                  width="6"
                  height="22"
                  rx="3"
                  fill="#16181d"
                />
                <circle cx="0" cy="-2" r="5" fill="#c2410c" />
              </>
            ) : (
              <rect
                x="-10"
                y="-21"
                width="20"
                height="42"
                rx="5"
                fill="#c3c8cf"
                stroke="#16181d"
              />
            )}
          </g>
        </svg>
      </div>
      <ToggleGroup
        type="multiple"
        variant="outline"
        value={looking}
        onValueChange={(v) => setLooking(v as Mirror[])}
        aria-label="Look in a mirror"
        className="w-full"
      >
        {(["left", "inside", "right"] as const).map((m) => (
          <ToggleGroupItem key={m} value={m} className="flex-1">
            {m === "inside"
              ? "Inside mirror"
              : m === "left"
                ? "Left mirror"
                : "Right mirror"}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Prompt>{children}</Prompt>
      <div role="group" className="grid gap-2">
        {CHOICES.map((c, i) => (
          <AnswerButton
            key={c}
            state={stateOf(i)}
            disabled={q.locked || q.missed.includes(i)}
            onClick={() => q.setAnswer(i)}
          >
            {c === "none" ? NONE : NAME[c]}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
