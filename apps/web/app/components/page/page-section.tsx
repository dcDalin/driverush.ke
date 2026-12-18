/**
 * A section of a page, Brilliant's clean way (owner, 2026-12-03): lots of
 * room, a centred serif title (its `<em>` italic), a short lede, then the
 * content in a centred column. `width` picks the column: `narrow` for
 * reading, `wide` for a grid of cards.
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

export function PageSection({
  id,
  title,
  lede,
  children,
  width = "wide",
  align = "center",
  className,
}: {
  id?: string;
  title?: React.ReactNode;
  lede?: React.ReactNode;
  children?: React.ReactNode;
  width?: "narrow" | "wide";
  align?: "center" | "start";
  className?: string;
}) {
  return (
    <section
      id={id}
      // Named by its title, so it is a region a screen reader (and a test)
      // can find by name.
      aria-labelledby={id && title ? `${id}-title` : undefined}
      className={cn(
        "mx-auto w-full px-5 py-14 sm:px-9 sm:py-20",
        width === "narrow" ? "max-w-3xl" : "max-w-5xl",
        className,
      )}
    >
      {title ? (
        <div
          className={cn(
            "mb-10 flex flex-col gap-3",
            align === "center" ? "items-center text-center" : "items-start",
          )}
        >
          <h2
            id={id ? `${id}-title` : undefined}
            className="m-0 max-w-[22ch] font-headline text-[clamp(32px,4.6vw,48px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:italic"
          >
            {title}
          </h2>
          {lede ? (
            <p className="m-0 max-w-[36rem] text-[17px] leading-relaxed text-pretty text-ink-3">
              {lede}
            </p>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
