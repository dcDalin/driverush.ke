/**
 * What the lesson scenes are drawn with: the road's colours and the things
 * on it, seen from above. Every vehicle is drawn around 0,0 heading right,
 * so a scene places it with a `translate` and turns it with a `rotate`
 * (`use-tracks.ts` does both).
 */
import type * as React from "react";

export const TAR = "#3a3d44";
export const GRASS = "#7d9a6a";
export const PAVEMENT = "#cdc8bc";
export const KERB = "#a9a497";
export const WHITE = "#f1f1ee";
export const YELLOW = "#f2c230";

type Kind = "you" | "car" | "matatu" | "lorry" | "boda" | "walker";

/** How long each one is, nose to tail (for where a scene stops it). */
export const LENGTH: Record<Kind, number> = {
  you: 34,
  car: 34,
  matatu: 46,
  lorry: 60,
  boda: 20,
  walker: 10,
};

function Glass({ x, w, h }: { x: number; w: number; h: number }) {
  return <rect x={x} y={-h / 2} width={w} height={h} rx="1.5" fill="#1d2b3d" />;
}

export function Vehicle({
  kind,
  colour,
  braking,
}: {
  kind: Kind;
  /** A walker's clothes, or another colour for a car. */
  colour?: string;
  /** Brake lights on. */
  braking?: boolean;
}) {
  if (kind === "walker") {
    // Shoulders and a head, with a pale edge so a person is never lost
    // against the tar.
    return (
      <g stroke="#fff" strokeWidth="1.2" strokeOpacity="0.85">
        <ellipse rx="6.5" ry="10" fill={colour ?? "#e8590c"} />
        <circle r="4.6" fill="#3b2a20" />
      </g>
    );
  }
  if (kind === "boda") {
    return (
      <g>
        <rect x="-10" y="-2.5" width="20" height="5" rx="2.5" fill="#1d1f24" />
        <ellipse cx="-1" rx="5" ry="4.5" fill="#f28c28" />
        <circle cx="1" r="2.8" fill="#f4f4f4" />
      </g>
    );
  }
  if (kind === "lorry") {
    return (
      <g>
        <rect x="-30" y="-10" width="42" height="20" rx="2" fill="#d9dde3" />
        <rect x="14" y="-9" width="16" height="18" rx="3" fill="#e5484d" />
        <Glass x={22} w={5} h={13} />
        {braking ? <BrakeLights x={-30} half={8} /> : null}
      </g>
    );
  }
  if (kind === "matatu") {
    return (
      <g>
        <rect x="-23" y="-10" width="46" height="20" rx="4" fill="#f4f4f1" />
        <rect x="-23" y="-2" width="46" height="4" fill="#f2c230" />
        <Glass x={13} w={6} h={15} />
        {braking ? <BrakeLights x={-23} half={8} /> : null}
      </g>
    );
  }
  const body = colour ?? (kind === "you" ? "#4ea1ff" : "#c9ced6");
  return (
    <g>
      <rect x="-17" y="-9" width="34" height="18" rx="5" fill={body} />
      <Glass x={3} w={7} h={13} />
      <rect
        x="-12"
        y="-6"
        width="5"
        height="12"
        rx="1.5"
        fill="#1d2b3d"
        opacity="0.75"
      />
      {braking ? <BrakeLights x={-17} half={7} /> : null}
    </g>
  );
}

function BrakeLights({ x, half }: { x: number; half: number }) {
  return (
    <g fill="#ff3b30">
      <rect x={x - 0.5} y={-half} width="3" height="4" rx="1" />
      <rect x={x - 0.5} y={half - 4} width="3" height="4" rx="1" />
    </g>
  );
}

/** A zebra crossing over a road that runs left to right. */
export function Zebra({
  x,
  y,
  width,
  height,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  const bars = Math.floor(height / 12);
  const gap = (height - bars * 7) / (bars + 1);
  return (
    <g>
      {Array.from({ length: bars }, (_, i) => (
        <rect
          key={i}
          x={x}
          y={Math.round((y + gap + i * (7 + gap)) * 10) / 10}
          width={width}
          height="7"
          fill={WHITE}
        />
      ))}
    </g>
  );
}

/** A badge over a scene: what just went wrong, in two words. */
export function SceneFlag({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  /** Milliseconds to wait, so it lands as the thing happens. */
  delay?: number;
}) {
  return (
    <span
      className="scene-flag absolute top-3 left-3 rounded-soft bg-danger px-2.5 py-1 text-[14px] font-bold text-danger-foreground"
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </span>
  );
}

/** The frame every scene sits in. */
export function SceneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="scene-frame relative overflow-hidden rounded-soft border border-line">
      {children}
    </div>
  );
}
