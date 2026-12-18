import { fullBoardSvg } from "@workspace/board-core/full-board";
import {
  ALL_RULES,
  allOn,
  type RuleSet,
  rulesSaid,
} from "@workspace/board-core/rules";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

/**
 * The real board, top down, from the board's own drawing (the same one the
 * main site's board course prints and pictures), made once: it never
 * changes. It fits the frame whole: the class sees every road.
 */
const BOARD = fullBoardSvg();

/**
 * The board of a class, top down: the Model Town Board from the shared
 * board (`@workspace/board-core`), until the 3D table itself moves into a
 * package (docs/live/monorepo.md, step 5) and the class shares it. Says
 * which rules are off when the host has switched any off.
 */
export function BoardStage({
  className,
  caption = "Sample board",
  rules = ALL_RULES,
  children,
}: {
  className?: string;
  caption?: string;
  rules?: RuleSet;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl bg-[#cfe3b8] dark:bg-[#2c3b26]",
        className,
      )}
    >
      <div
        className="absolute inset-0 [&>svg]:size-full"
        role="img"
        aria-label="The Model Town Board: roads, a roundabout and parking, seen from above"
        // The board's own drawing: made by our code, never from input.
        dangerouslySetInnerHTML={{ __html: BOARD }}
      />
      <span className="absolute top-3 left-3 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-medium text-paper">
        {caption}
      </span>
      {allOn(rules) ? null : (
        <span className="absolute top-10 left-3 rounded-full bg-amber px-2.5 py-1 text-[11px] font-medium text-ink">
          {rulesSaid(rules)}
        </span>
      )}
      {children}
    </div>
  );
}
