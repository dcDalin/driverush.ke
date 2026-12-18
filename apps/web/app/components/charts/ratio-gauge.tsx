/**
 * One ratio against its target (unit economics, owner 2026-12-10): a track
 * split into the bleeding, the in-between and the met zones, a tick at the
 * target and a marker at today's value. The zone's colour is never alone:
 * the row beside it says "met", "close" or "bleeding" in words.
 */
import { cn } from "@workspace/ui/lib/utils";

const ZONE = {
  bad: "bg-danger-soft",
  warn: "bg-warning-soft",
  good: "bg-success-soft",
} as const;

export function RatioGauge({
  value,
  target,
  floor,
  low,
  direction,
  tone,
}: {
  value: number | null;
  target: number;
  floor: number;
  /** The lower edge of a band (the ACV rule's 50%). */
  low?: number | null;
  direction: "higher" | "lower";
  tone: "good" | "warn" | "bad" | "none";
}) {
  // The scale runs from 0 to a little past the larger of value and edges.
  const edge = Math.max(target, floor, low ?? 0);
  const max = Math.max(edge * 1.6, (value ?? 0) * 1.1, 0.0001);
  const at = (n: number) => `${Math.min(100, Math.max(0, (n / max) * 100))}%`;
  const zones =
    direction === "higher"
      ? [
          { from: 0, to: floor, z: "bad" as const },
          { from: floor, to: target, z: "warn" as const },
          { from: target, to: max, z: "good" as const },
        ]
      : [
          ...(low != null
            ? [
                { from: 0, to: low, z: "warn" as const },
                { from: low, to: target, z: "good" as const },
              ]
            : [{ from: 0, to: target, z: "good" as const }]),
          { from: target, to: floor, z: "warn" as const },
          { from: floor, to: max, z: "bad" as const },
        ];
  return (
    <span className="relative block h-3 w-full" aria-hidden>
      <span className="absolute inset-0 overflow-hidden rounded-full bg-paper-2">
        {zones.map((z) =>
          z.to > z.from ? (
            <span
              key={`${z.z}-${z.from}`}
              className={cn("absolute inset-y-0", ZONE[z.z])}
              style={{
                left: at(z.from),
                width: `calc(${at(z.to)} - ${at(z.from)})`,
              }}
            />
          ) : null,
        )}
      </span>
      <span
        className="absolute -inset-y-1 w-0.5 rounded-full bg-ink-3"
        style={{ left: at(target) }}
      />
      {value !== null && Number.isFinite(value) ? (
        <span
          className={cn(
            "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface",
            tone === "good"
              ? "bg-success-strong"
              : tone === "warn"
                ? "bg-warning-strong"
                : tone === "bad"
                  ? "bg-danger-strong"
                  : "bg-ink-3",
          )}
          style={{ left: at(value) }}
        />
      ) : null}
    </span>
  );
}
