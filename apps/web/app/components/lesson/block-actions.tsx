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

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import type { BlockResult } from "~/lib/lesson/theory-store";

import { type Feel, useFeel } from "./feel";
import { glideTo } from "./glide";
import { ActionsContext, type Footer } from "./lesson-runtime";
import { said as setWords, whyWith } from "./why";

/** How a block answered before this visit went, in a few words. */
function resultWords(result: BlockResult): string {
  if (result.revealed) return "Answer shown";
  return result.tries <= 1
    ? "Right first time"
    : `Right on try ${result.tries}`;
}

/**
 * The sound of a button, by what it does. Check has none of its own: the
 * verdict that follows it is the sound.
 */
/** The sparks an answer right first time throws: ten, in the house colours. */
const SPARKS = [
  "var(--success)",
  "var(--kenya-gold)",
  "var(--info)",
  "var(--rush)",
] as const;

function Burst() {
  return (
    <span className="lesson-burst" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--a": `${i * 36 + (i % 2 === 0 ? 8 : -6)}deg`,
              "--d": `${i % 3 === 0 ? 34 : i % 3 === 1 ? 26 : 20}px`,
              "--c": SPARKS[i % SPARKS.length],
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

function soundOf(label: string): Feel | null {
  if (label === "Continue" || label === "Finish") return "next";
  if (label === "Try again") return "retry";
  if (label === "Show me") return "show";
  if (label === "Check") return null;
  return "tap";
}

export function BlockActions({
  id,
  active,
  card,
  scored,
  result,
  bar = false,
  lead,
}: {
  id: string;
  active: boolean;
  /** The block sits in a card: the band runs to its edges. */
  card: boolean;
  scored: boolean;
  /** What was saved for the block, if it was answered before this visit. */
  result: BlockResult | undefined;
  /**
   * The bar at the foot of the screen (one step on screen, `StepBar`): the
   * verdict on top, then the buttons in a row, the main one a full pill.
   */
  bar?: boolean;
  /** In the bar, before the buttons: the way back. */
  lead?: React.ReactNode;
}) {
  const actions = React.use(ActionsContext);
  const feel = useFeel();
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
    // The keyboard goes to the verdict's main button (Continue, Try again),
    // unless something else has focus on purpose (a sheet, a field).
    const focused = document.activeElement;
    if (
      !focused ||
      focused === document.body ||
      el.closest("[data-block]")?.contains(focused)
    ) {
      el.querySelector<HTMLButtonElement>("[data-primary]")?.focus({
        preventScroll: true,
      });
    }
    if (bar) return;
    if (el.getBoundingClientRect().bottom <= window.innerHeight - 12) return;
    glideTo(el, "end");
  }, [landed, bar]);

  if (!actions) return null;
  // The bar with nothing to say yet (a reading still arriving): the way
  // back, if there is one.
  if (bar && !footer) {
    return lead ? <div className="flex items-center gap-3">{lead}</div> : null;
  }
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

  // The verdict of the block being played, as it lands: the only time
  // anything celebrates.
  const fresh = mine && Boolean(actions.feedbacks[id]);
  const firstTry = scored && result?.tries === 1 && !result.revealed;
  const banded = said && tone !== "neutral";
  const secondary = mine ? footer.secondary : undefined;
  const why = footer.why;
  const buttons = primary || secondary || (why && said);

  if (bar) {
    const press = (b: { label: string; onClick: () => void }) => {
      const sound = soundOf(b.label);
      if (sound) feel(sound);
      b.onClick();
      // Try again: the step from its top, and the keyboard with it.
      if (b.label === "Try again") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        const section = document.querySelector(
          `[data-block="${CSS.escape(id)}"]`,
        );
        if (section instanceof HTMLElement) {
          section.focus({ preventScroll: true });
        }
      }
    };
    return (
      <div
        ref={strip}
        aria-live={mine ? "polite" : undefined}
        key={`${tone}|${footer.title ?? ""}`}
        className={cn(
          "flex flex-col gap-3",
          banded && (tone === "wrong" ? "dr-shake" : "dr-rise"),
        )}
      >
        {fresh && tone === "right" ? <span className="lesson-sheen" /> : null}
        {said ? (
          <div className="relative flex items-start gap-3">
            {tone === "right" ? (
              <span className="lesson-verdict relative grid size-8 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
                <Icon icon={CheckIcon} size={18} />
                {fresh && firstTry ? <Burst /> : null}
              </span>
            ) : tone === "wrong" ? (
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-danger text-danger-foreground">
                <Icon icon={CloseIcon} size={16} />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              {footer.title ? (
                <p
                  className={cn(
                    "m-0 text-[19px] leading-snug font-bold",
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
                  {setWords(footer.message)}
                </p>
              ) : null}
            </div>
            {why && said ? (
              <Button
                type="button"
                variant="quiet"
                className="shrink-0 self-center"
                onClick={(e) =>
                  actions.openWhy(
                    typeof why === "string" ? whyWith(why) : why,
                    e.currentTarget,
                  )
                }
              >
                Why?
              </Button>
            ) : null}
          </div>
        ) : null}
        {primary || secondary || lead ? (
          <div className="flex items-center gap-3">
            {lead}
            {secondary ? (
              <Button
                type="button"
                variant="paper"
                size="lg"
                className="h-14 shrink-0 rounded-full px-5"
                onClick={() => press(secondary)}
              >
                {secondary.label}
              </Button>
            ) : null}
            {primary ? (
              <Button
                type="button"
                size="xl"
                variant={
                  tone === "right" ? "green" : tone === "wrong" ? "rush" : "ink"
                }
                disabled={primary.disabled}
                data-primary=""
                // Ready to press (an answer picked, a verdict in): a pulse
                // says this is the next thing to do. A new key starts it again.
                key={`${primary.label}-${primary.disabled ? "off" : "on"}`}
                data-nudge={primary.disabled ? undefined : ""}
                onClick={() => press(primary)}
                className="min-w-0 flex-1"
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

  return (
    <div
      ref={strip}
      aria-live={mine ? "polite" : undefined}
      // A new verdict is a new band: it rises or shakes again.
      key={`${tone}|${footer.title ?? ""}`}
      // On a phone, the block being answered keeps its main button in
      // reach: the strip (only buttons, or a short neutral line) rides at
      // the foot of the screen while its block is on it, so a tall scene
      // and its question never push Check under the fold.
      data-pinned={mine && !banded && primary ? "" : undefined}
      className={cn(
        "mt-5 flex scroll-mb-6 flex-col gap-3",
        mine && !banded && primary && (card ? "bg-surface" : "bg-paper"),
        banded && "px-4 py-3.5",
        banded && card && "-mx-4 -mb-5 sm:rounded-b-soft",
        banded && !card && "rounded-soft",
        banded && tone === "right" && "lesson-band-right bg-success-soft",
        banded && tone === "wrong" && "lesson-band-wrong bg-danger-soft",
      )}
    >
      {fresh && tone === "right" ? <span className="lesson-sheen" /> : null}
      {said ? (
        <div className="relative flex items-start gap-2.5">
          {tone === "right" ? (
            <span className="lesson-verdict relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
              <Icon icon={CheckIcon} size={15} />
              {fresh && firstTry ? <Burst /> : null}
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
                {fresh && firstTry && actions.streak >= 3 ? (
                  <span className="lesson-streak ml-2 inline-flex items-center rounded-full bg-success px-2 py-0.5 align-middle text-[12.5px] font-bold text-success-foreground">
                    {actions.streak} in a row
                  </span>
                ) : null}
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
                {setWords(footer.message)}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {buttons ? (
        <div
          // On the right, every block alike (a reading's Continue too), as
          // Gonasi's do: the thumb finds it in the same place each time.
          className="lesson-action flex flex-wrap items-center justify-end gap-x-4 gap-y-2"
        >
          {why && said ? (
            <Button
              type="button"
              variant="quiet"
              onClick={(e) =>
                actions.openWhy(
                  typeof why === "string" ? whyWith(why) : why,
                  e.currentTarget,
                )
              }
            >
              Why?
            </Button>
          ) : null}
          {secondary ? (
            <Button
              type="button"
              variant="paper"
              size="lg"
              onClick={() => {
                const sound = soundOf(secondary.label);
                if (sound) feel(sound);
                secondary.onClick();
              }}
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
              data-primary=""
              onClick={() => {
                const sound = soundOf(primary.label);
                if (sound) feel(sound);
                primary.onClick();
                // Try again: the whole block (its scene, its question) back
                // in view under the bar, and the keyboard with it.
                if (primary.label === "Try again") {
                  const section = strip.current?.closest("[data-block]");
                  glideTo(section, "start");
                  if (section instanceof HTMLElement) {
                    section.focus({ preventScroll: true });
                  }
                }
              }}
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
