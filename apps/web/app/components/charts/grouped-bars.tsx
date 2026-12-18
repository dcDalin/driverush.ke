/**
 * Bars side by side, a group a week or a month (owner, 2026-12-03: figures a
 * school owner reads without being a statistician). The house chart style
 * of the class overview's weekly minutes: plain CSS on a raised card, no
 * chart library, so it costs a cheap phone nothing.
 *
 * - One or two series, each a colour token with a legend (two series).
 * - The newest group is solid; older ones the same hue, lighter. With more
 *   than eight groups every third is named under its bars.
 * - Each group is a button: hover, focus or tap it and the line under the
 *   chart reads it out in words ("Week of 1 Dec: 3 joined, 1 ended"). The
 *   newest group is read out first.
 * - A screen reader gets the same figures as a table.
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

export type BarSeries = {
  key: string;
  label: string;
  /** In the read-out sentence ("3 joined"); the label in lower case if not given. */
  say?: string;
  /** The bar's colour (newest group). */
  bar: string;
  /** The same colour, lighter, for older groups. */
  soft: string;
};

export type BarGroup = {
  key: string;
  /** Under the bars: "1 Dec", "Nov". */
  short: string;
  /** Read out: "Week of 1 Dec", "November 2026". */
  long: string;
  values: Record<string, number>;
};

export function GroupedBars({
  title,
  groups,
  series,
  format = (n) => String(n),
  money = false,
  className,
}: {
  /** What the chart shows, for the table and the screen reader. */
  title: string;
  groups: BarGroup[];
  series: BarSeries[];
  format?: (value: number, series: BarSeries) => string;
  /** The values are shillings: the readout in the money font. */
  money?: boolean;
  className?: string;
}) {
  const [picked, setPicked] = React.useState<string | null>(null);
  const top = Math.max(
    1,
    ...groups.flatMap((g) => series.map((s) => g.values[s.key] ?? 0)),
  );
  const shown = groups.find((g) => g.key === picked) ?? groups.at(-1);
  const labelEvery = groups.length > 8 ? 3 : 1;
  const sayGroup = (g: BarGroup) =>
    `${g.long}: ${series.map((s) => `${format(g.values[s.key] ?? 0, s)} ${s.say ?? s.label.toLowerCase()}`).join(", ")}`;

  return (
    <figure
      className={cn(
        "m-0 flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        className,
      )}
    >
      {series.length > 1 ? (
        <ul
          className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-ink-3"
          aria-hidden
        >
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-sm", s.bar)} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex h-36 items-end gap-1 sm:h-40 sm:gap-2" aria-hidden>
        {groups.map((g, i) => {
          const newest = i === groups.length - 1;
          const active = shown?.key === g.key;
          return (
            <button
              key={g.key}
              type="button"
              tabIndex={-1}
              title={sayGroup(g)}
              onMouseEnter={() => setPicked(g.key)}
              onFocus={() => setPicked(g.key)}
              onClick={() => setPicked(g.key)}
              className={cn(
                "flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 pt-1 outline-none",
                active ? "bg-paper-2" : "hover:bg-paper-2/60",
              )}
            >
              <span className="flex h-full w-full items-end justify-center gap-[2px]">
                {series.map((s) => {
                  const value = g.values[s.key] ?? 0;
                  return (
                    <span
                      key={s.key}
                      className={cn(
                        "max-w-5 min-w-0 flex-1 rounded-t",
                        newest || active ? s.bar : s.soft,
                      )}
                      style={{
                        height:
                          value > 0
                            ? `${Math.max(3, (value / top) * 100)}%`
                            : "2px",
                        opacity: value > 0 ? 1 : 0.5,
                      }}
                    />
                  );
                })}
              </span>
              <span className="w-full text-center text-[10px] whitespace-nowrap text-ink-3 sm:text-[11px]">
                {/* Many groups: every third is named (the newest always), so
                    names never squeeze into "14…". */}
                {(groups.length - 1 - i) % labelEvery === 0
                  ? g.short
                  : "\u00a0"}
              </span>
            </button>
          );
        })}
      </div>
      <figcaption
        className={cn(
          "min-h-5 text-[13px] text-ink-2 tabular-nums",
          money && "font-money",
        )}
        aria-live="polite"
      >
        {shown ? sayGroup(shown) : null}
      </figcaption>
      {/* A wrapper, not the table: a table will not shrink to 1px. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key}>
                <th scope="row">{g.long}</th>
                {series.map((s) => (
                  <td key={s.key}>{format(g.values[s.key] ?? 0, s)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Typical text, unseen, so a waiting line wraps as the real one will. */
const bar = (text: string) => (
  <span className="dr-skeleton rounded-full bg-line box-decoration-clone text-transparent">
    {text}
  </span>
);

/**
 * The chart before its figures stream in (owner, 2026-12-05): the same card,
 * legend, bar area, names under the bars and read-out line, so nothing moves
 * when the bars land. `caption` is a typical read-out ("Week of 30 Nov: 3
 * joined, 1 ended") so the line wraps as the real one does.
 */
export function GroupedBarsSkeleton({
  series,
  groups,
  caption,
  className,
}: {
  series: BarSeries[];
  /** How many groups the chart will have (12 weeks, 6 months). */
  groups: number;
  caption: string;
  className?: string;
}) {
  const labelEvery = groups > 8 ? 3 : 1;
  return (
    <figure
      aria-hidden
      className={cn(
        "m-0 flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        className,
      )}
    >
      {series.length > 1 ? (
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-ink-3">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-sm", s.bar)} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex h-36 items-end gap-1 sm:h-40 sm:gap-2">
        {Array.from({ length: groups }, (_, i) => (
          <span
            key={i}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 px-0.5 pt-1"
          >
            <span className="flex h-full w-full items-end justify-center gap-[2px]">
              {series.map((s, j) => (
                <span
                  key={s.key}
                  className="dr-skeleton max-w-5 min-w-0 flex-1 rounded-t bg-line"
                  // A quiet rise and fall, the same on server and phone.
                  style={{ height: `${30 + ((i * 37 + j * 23) % 50)}%` }}
                />
              ))}
            </span>
            <span className="w-full text-center text-[10px] whitespace-nowrap text-ink-3 sm:text-[11px]">
              {(groups - 1 - i) % labelEvery === 0 ? bar("00 Mon") : " "}
            </span>
          </span>
        ))}
      </div>
      <p className="m-0 min-h-5 text-[13px] text-ink-2 tabular-nums">
        {bar(caption)}
      </p>
    </figure>
  );
}
