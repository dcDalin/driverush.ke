import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type MastheadProps = Omit<React.ComponentProps<"header">, "title"> & {
  /** A small line over the title, e.g. "Volume 01 · Edition 02". */
  kicker?: React.ReactNode;
  /** Said with the kicker, e.g. "DriveRush · Brand Programme". */
  stamp?: React.ReactNode;
  /** Said with the kicker, e.g. "Nairobi · 26.04.2026". */
  dateline?: React.ReactNode;
  /** The serif title. Use <em>…</em> for the italic rush phrase. */
  title?: React.ReactNode;
  /** Small lines beside the lede on a wide screen. */
  leftCol?: React.ReactNode;
  centerLede?: React.ReactNode;
  rightCol?: React.ReactNode;
};

/**
 * The top of a marketing page, the clean way (owner, 2026-12-03): centred,
 * one small line (kicker, stamp, dateline), the serif title with its `<em>`
 * italic and in rush, and the lede in `text-ink-3`. No rules, no stamps.
 * A page's own top is usually `PageHero`; this stays for the same shape
 * with the older props.
 *
 * @example
 *   <Masthead
 *     kicker="Volume 01"
 *     title={<>Drive<em>Rush</em> Manual</>}
 *     centerLede="Pages of color, type and craft for an NTSA prep app made here."
 *   />
 */
function Masthead({
  className,
  kicker,
  stamp,
  dateline,
  title,
  leftCol,
  centerLede,
  rightCol,
  ...props
}: MastheadProps) {
  const line = [kicker, stamp, dateline].filter(Boolean);
  const sides = [leftCol, rightCol].filter(Boolean);
  return (
    <header
      data-slot="masthead"
      className={cn(
        "flex flex-col items-center gap-5 pt-8 pb-10 text-center sm:pt-12",
        className,
      )}
      {...props}
    >
      {line.length > 0 && (
        <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
          {line.map((part, i) => (
            <span key={i}>
              {i > 0 ? " · " : null}
              {part}
            </span>
          ))}
        </p>
      )}

      {title && (
        <h1 className="m-0 max-w-[18ch] font-headline text-[clamp(44px,8vw,80px)] leading-[1.02] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic">
          {title}
        </h1>
      )}

      {centerLede && (
        <p className="m-0 max-w-[38rem] text-[clamp(17px,2vw,20px)] leading-relaxed text-pretty text-ink-3 [&_em]:text-ink-2 [&_em]:not-italic">
          {centerLede}
        </p>
      )}

      {sides.length > 0 && (
        <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
          {sides.map((part, i) => (
            <span key={i}>
              {i > 0 ? " · " : null}
              {part}
            </span>
          ))}
        </p>
      )}
    </header>
  );
}

export { Masthead };
