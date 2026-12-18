/**
 * A tile's big number that always fits its tile (owner, 2026-12-15: "KES
 * 12,854.56" spilled out of the console's Finance cards). It is drawn at
 * its usual size (`max`, a CSS length per breakpoint through `--fit-max`)
 * and only gets smaller when the tile is too narrow for it: the font size
 * is the smaller of that and the tile's width (container query units)
 * shared by the number's characters. Worked out in CSS from the text's
 * length, so the server's first paint is already right: nothing is
 * measured, nothing jumps, and a phone, a tablet and a wide screen each
 * get their own size.
 *
 *     <FitNumber className="[--fit-max:26px] sm:[--fit-max:30px]">
 *       <Money>{money(x)}</Money>
 *     </FitNumber>
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

/**
 * A character's width in em, a little over the widest of the two faces a
 * number is set in (IBM Plex Mono is 0.6em; the display face's figures
 * are narrower), so a long number never quite reaches the tile's edge.
 */
const CHAR_EM = 0.62;

/** The text a node draws, for its length: strings and numbers, nested. */
export function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean")
    return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node))
    return textOf(node.props.children);
  return "";
}

/** The font size for `chars` characters: the usual size, or what fits. */
export function fitFontSize(chars: number): string {
  const share = (Math.max(1, chars) * CHAR_EM).toFixed(2);
  return `min(var(--fit-max, 30px), calc(100cqi / ${share}))`;
}

export function FitNumber({
  children,
  className,
}: {
  children: React.ReactNode;
  /** The number's look, with its usual size as `[--fit-max:…]`. */
  className?: string;
}) {
  return (
    <span className="@container block w-full min-w-0">
      <span
        className={cn("block whitespace-nowrap", className)}
        style={{ fontSize: fitFontSize(textOf(children).length) }}
      >
        {children}
      </span>
    </span>
  );
}
