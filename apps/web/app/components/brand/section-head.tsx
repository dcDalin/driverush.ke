import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type SectionHeadProps = Omit<React.ComponentProps<"div">, "title"> & {
  /** Section number, e.g. "01", "02·b". A small line over the title. */
  num: string;
  /** Section title; pass <em>…</em> to italicize phrases inline. */
  title: React.ReactNode;
  /** A few words beside the number: small kicker copy. */
  stamp?: React.ReactNode;
  /** Optional standfirst line below the head. */
  lede?: React.ReactNode;
};

/**
 * A numbered section head, the clean way (owner, 2026-12-03): the number
 * and its stamp as a small line, the serif title (its `<em>` italic), and a
 * lede in `text-ink-3`. No rules: room does the separating.
 */
function SectionHead({
  className,
  num,
  title,
  stamp,
  lede,
  ...props
}: SectionHeadProps) {
  return (
    <div
      data-slot="section-head"
      className={cn("mb-8 flex flex-col gap-3", className)}
      {...props}
    >
      <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
        <span aria-hidden>{num}</span>
        {stamp ? (
          <>
            <span aria-hidden> · </span>
            {stamp}
          </>
        ) : null}
      </p>
      <h2 className="m-0 max-w-[22ch] font-headline text-[clamp(30px,4.2vw,44px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:italic">
        {title}
      </h2>
      {lede ? (
        <p className="m-0 max-w-[38rem] text-[17px] leading-relaxed text-pretty text-ink-3">
          {lede}
        </p>
      ) : null}
    </div>
  );
}

export { SectionHead };
