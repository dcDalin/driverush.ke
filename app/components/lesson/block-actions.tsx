/**
 * The strip under a block: its buttons and how the answer went. Gonasi's
 * way of playing a lesson: there is no bar fixed to the bottom of the
 * screen. The active block carries its one main button (Check, Go, Try
 * again, Continue) at its own foot, sliding in a moment after the block;
 * the feedback is a tinted band there too (it rises for a right answer and
 * shakes for a wrong one), with "Why?" beside the button. Once a block is
 * answered and passed, the band stays under it, without the buttons.
 */
import "./lesson-play.css";

import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import type { BlockResult } from "~/lib/lesson/theory-store";
import { cn } from "~/lib/utils";

import { ActionsContext, type Footer } from "./lesson-runtime";

/** How a block answered before this visit went, in a few words. */
function resultWords(result: BlockResult): string {
  if (result.revealed) return "Answer shown";
  return result.tries <= 1
    ? "Right first time"
    : `Right on try ${result.tries}`;
}

export function BlockActions({
  id,
  active,
  card,
  scored,
  result,
}: {
  id: string;
  active: boolean;
  /** The block sits in a card: the band runs to its edges. */
  card: boolean;
  scored: boolean;
  /** What was saved for the block, if it was answered before this visit. */
  result: BlockResult | undefined;
}) {
  const actions = React.use(ActionsContext);
  const strip = React.useRef<HTMLDivElement>(null);
  const mine = active && actions?.activeId === id;
  const footer: Footer | null = mine
    ? (actions?.shown ?? null)
    : (actions?.feedbacks[id] ?? null);
  const tone = footer?.tone ?? "neutral";
  const said = Boolean(footer?.title ?? footer?.message);
  const primary = mine ? footer?.primary : undefined;

  // A verdict, or the Continue of a block just finished, that lands below
  // the screen is brought into view, so the learner never has to hunt for
  // it. Only one that lands now: what a
  // block already shows as it arrives (a hint, say) is the player's scroll
  // to place.
  const answered = primary?.label === "Continue" || primary?.label === "Finish";
  const landed =
    mine && (answered || (said && tone !== "neutral"))
      ? `${tone}|${primary?.label ?? ""}`
      : "";
  const before = React.useRef(landed);
  React.useEffect(() => {
    if (before.current === landed) return;
    before.current = landed;
    const el = strip.current;
    if (!landed || !el) return;
    if (el.getBoundingClientRect().bottom <= window.innerHeight - 12) return;
    el.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "end",
    });
  }, [landed]);

  if (!actions) return null;
  // Passed on an earlier visit: one quiet line saying how it went.
  if (!mine && !footer) {
    if (!scored || !result) return null;
    return (
      <p className="m-0 mt-4 flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-2">
        <Icon icon={CheckIcon} size={15} />
        {resultWords(result)}
      </p>
    );
  }
  if (!footer) return null;

  const banded = said && tone !== "neutral";
  const secondary = mine ? footer.secondary : undefined;
  const why = footer.why;
  const buttons = primary || secondary || (why && said);

  return (
    <div
      ref={strip}
      aria-live={mine ? "polite" : undefined}
      // A new verdict is a new band: it rises or shakes again.
      key={`${tone}|${footer.title ?? ""}`}
      className={cn(
        "mt-5 flex scroll-mb-6 flex-col gap-3",
        banded && "px-4 py-3.5",
        banded && card && "-mx-4 -mb-5 sm:rounded-b-soft",
        banded && !card && "rounded-soft",
        banded && tone === "right" && "lesson-band-right bg-success-soft",
        banded && tone === "wrong" && "lesson-band-wrong bg-danger-soft",
      )}
    >
      {said ? (
        <div className="flex items-start gap-2.5">
          {tone === "right" ? (
            <span className="lesson-verdict mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
              <Icon icon={CheckIcon} size={15} />
            </span>
          ) : tone === "wrong" ? (
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-danger text-danger-foreground">
              <Icon icon={CloseIcon} size={14} />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            {footer.title ? (
              <p
                className={cn(
                  "m-0 text-[17px] leading-snug font-bold",
                  tone === "right" && "text-success-strong",
                  tone === "wrong" && "text-danger-strong",
                  tone === "neutral" && "text-ink",
                )}
              >
                {footer.title}
              </p>
            ) : null}
            {footer.message ? (
              <p
                className={cn(
                  "m-0 text-[15.5px] leading-snug",
                  footer.title && "mt-0.5",
                  tone === "right" && "text-success-strong",
                  tone === "wrong" && "text-danger-strong",
                  tone === "neutral" && "text-ink-2",
                )}
              >
                {footer.message}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {buttons ? (
        <div
          className={cn(
            "lesson-action flex flex-wrap items-center gap-x-4 gap-y-2",
            // A reading's Continue sits under the words; a question's
            // buttons sit to the right, as Gonasi's do.
            card || said ? "justify-end" : "justify-start",
          )}
        >
          {why && said ? (
            <Button
              type="button"
              variant="quiet"
              onClick={() => actions.openWhy(why)}
            >
              Why?
            </Button>
          ) : null}
          {secondary ? (
            <Button
              type="button"
              variant="paper"
              size="lg"
              onClick={secondary.onClick}
              className="px-5"
            >
              {secondary.label}
            </Button>
          ) : null}
          {primary ? (
            <Button
              type="button"
              size="lg"
              variant={
                tone === "right" ? "green" : tone === "wrong" ? "rush" : "ink"
              }
              disabled={primary.disabled}
              onClick={primary.onClick}
              className="min-w-36"
            >
              {primary.label}
              {answered ? (
                <span className="lesson-nudge inline-flex">
                  <Icon icon={ArrowRightIcon} size={18} />
                </span>
              ) : null}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
