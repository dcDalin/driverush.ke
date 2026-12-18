/**
 * MRR movements a month (unit economics, owner 2026-12-10): what came in
 * stacked above the line (new, back, grown), what went out below it
 * (shrunk, left), and the net beside each month. Plain CSS on a raised card,
 * as `grouped-bars.tsx`: hover, focus or tap a month and the line under the
 * chart reads it out; a screen reader gets the same figures as a table.
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

export type MovementMonth = {
  key: string;
  short: string;
  long: string;
  new: number;
  reactivated: number;
  expansion: number;
  contraction: number;
  churned: number;
};

const UP = [
  { key: "new", label: "New", bar: "bg-kenya-green" },
  { key: "reactivated", label: "Back", bar: "bg-kenya-green/60" },
  { key: "expansion", label: "Grown", bar: "bg-plate-blue" },
] as const;
const DOWN = [
  { key: "contraction", label: "Shrunk", bar: "bg-rush/55" },
  { key: "churned", label: "Left", bar: "bg-rush" },
] as const;

export function MrrMovements({
  months,
  format,
  className,
}: {
  months: MovementMonth[];
  format: (n: number) => string;
  className?: string;
}) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const ups = months.map((m) => m.new + m.reactivated + m.expansion);
  const downs = months.map((m) => m.contraction + m.churned);
  const topUp = Math.max(1, ...ups);
  const topDown = Math.max(1, ...downs);
  // The zero line sits where the ups and downs share the height fairly.
  const upShare = topUp / (topUp + topDown);
  const shown = months.find((m) => m.key === picked) ?? months.at(-1);
  const say = (m: MovementMonth) => {
    const net = m.new + m.reactivated + m.expansion - m.contraction - m.churned;
    return `${m.long}: net ${net >= 0 ? "+" : "−"}${format(Math.abs(net))} (new ${format(m.new)}, back ${format(m.reactivated)}, grown ${format(m.expansion)}, shrunk ${format(m.contraction)}, left ${format(m.churned)})`;
  };
  const labelEvery = months.length > 8 ? 3 : 1;

  return (
    <figure
      className={cn(
        "m-0 flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        className,
      )}
    >
      <ul
        className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-ink-3"
        aria-hidden
      >
        {[...UP, ...DOWN].map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-sm", s.bar)} />
            {s.label}
          </li>
        ))}
      </ul>
      <div className="flex h-44 gap-1 sm:h-52 sm:gap-2" aria-hidden>
        {months.map((m, i) => {
          const active = shown?.key === m.key;
          return (
            <button
              key={m.key}
              type="button"
              tabIndex={-1}
              title={say(m)}
              onMouseEnter={() => setPicked(m.key)}
              onFocus={() => setPicked(m.key)}
              onClick={() => setPicked(m.key)}
              className={cn(
                "flex h-full min-w-0 flex-1 flex-col items-center gap-1 rounded-lg px-0.5 pt-1 outline-none",
                active ? "bg-paper-2" : "hover:bg-paper-2/60",
              )}
            >
              <span className="flex min-h-0 w-full flex-1 flex-col items-center">
                <span
                  className="flex w-full max-w-6 flex-col-reverse gap-[2px]"
                  style={{ height: `${upShare * 100}%` }}
                >
                  {/* Stacked from the line up; the gap above is empty room. */}
                  {UP.map((s) => {
                    const v = m[s.key];
                    return v > 0 ? (
                      <span
                        key={s.key}
                        className={cn("w-full first:rounded-b-none", s.bar)}
                        style={{ height: `${(v / topUp) * 100}%` }}
                      />
                    ) : null;
                  })}
                  <span className="flex-1" />
                </span>
                <span className="h-px w-full bg-ink-3" />
                <span
                  className="flex w-full max-w-6 flex-col gap-[2px]"
                  style={{ height: `${(1 - upShare) * 100}%` }}
                >
                  {DOWN.map((s) => {
                    const v = m[s.key];
                    return v > 0 ? (
                      <span
                        key={s.key}
                        className={cn("w-full last:rounded-b", s.bar)}
                        style={{ height: `${(v / topDown) * 100}%` }}
                      />
                    ) : null;
                  })}
                </span>
              </span>
              <span className="w-full text-center text-[10px] whitespace-nowrap text-ink-3 sm:text-[11px]">
                {(months.length - 1 - i) % labelEvery === 0 ? m.short : " "}
              </span>
            </button>
          );
        })}
      </div>
      <figcaption
        className="min-h-10 font-money text-[13px] text-ink-2 sm:min-h-5"
        aria-live="polite"
      >
        {shown ? say(shown) : null}
      </figcaption>
      <div className="sr-only">
        <table>
          <caption>MRR movements a month</caption>
          <thead>
            <tr>
              <th>Month</th>
              <th>New</th>
              <th>Back</th>
              <th>Grown</th>
              <th>Shrunk</th>
              <th>Left</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.key}>
                <th>{m.long}</th>
                <td>{format(m.new)}</td>
                <td>{format(m.reactivated)}</td>
                <td>{format(m.expansion)}</td>
                <td>{format(m.contraction)}</td>
                <td>{format(m.churned)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
