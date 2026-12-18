/**
 * The top of a page, Brilliant's clean way (owner, 2026-12-03): centred,
 * a small line over a big serif headline whose `<em>` phrase is italic and
 * in rush, a lede, then the page's one main action (and at most one quiet
 * second), then what the page leads with (`children`: the product itself,
 * a picture, a card).
 *
 *     <PageHero
 *       eyebrow="For your NTSA test"
 *       title={<>NTSA test practice. <em>Learn it by doing.</em></>}
 *       lede="Short lessons you play..."
 *       actions={<Button size="lg" variant="rush">Start lesson 1</Button>}
 *     />
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

export function PageHero({
  eyebrow,
  title,
  lede,
  actions,
  children,
  align = "center",
  size = "lg",
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  /** Centred (a landing, a course) or to the left (a reading page). */
  align?: "center" | "start";
  /** `lg` for a landing; `md` for a course or list page. */
  size?: "lg" | "md";
  className?: string;
}) {
  const center = align === "center";
  return (
    <section
      className={cn(
        "mx-auto flex w-full max-w-5xl flex-col px-5 sm:px-9",
        size === "lg" ? "pt-10 pb-12 sm:pt-16 sm:pb-16" : "pt-8 pb-10 sm:pt-12",
        center ? "items-center text-center" : "items-start text-left",
        className,
      )}
    >
      {eyebrow ? (
        <p className="m-0 mb-4 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h1
        className={cn(
          "m-0 max-w-[18ch] font-headline font-normal tracking-tight text-balance text-ink",
          "[&_em]:text-rush [&_em]:italic",
          // The size carries its line height: a font size merged after a
          // separate `leading-*` would drop it (tailwind-merge).
          size === "lg"
            ? "text-[clamp(44px,8vw,80px)]/[1.02]"
            : "text-[clamp(38px,6vw,60px)]/[1.04]",
        )}
      >
        {title}
      </h1>
      {lede ? (
        <p
          className={cn(
            "m-0 mt-5 max-w-[38rem] text-[clamp(17px,2vw,20px)] leading-relaxed text-pretty text-ink-3",
          )}
        >
          {lede}
        </p>
      ) : null}
      {actions ? (
        <div
          className={cn(
            "mt-8 flex flex-wrap items-center gap-3",
            center && "justify-center",
          )}
        >
          {actions}
        </div>
      ) : null}
      {children ? <div className="mt-12 w-full">{children}</div> : null}
    </section>
  );
}
