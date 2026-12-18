/**
 * One whole sign from the chart, the one way the site draws a sign's picture
 * (owner, 2026-12-12: "signs don't fit in their box"). The sign is cropped to
 * its measured edges (`road-sign-crops.json`, tight to the artwork) and sits
 * inside a white box with a margin all round, so a rounded or bordered box
 * never cuts a corner off it and a square sign's corners never poke past the
 * box's curve.
 *
 * The margin is a share of the box (12%): at a 48px tile with 12px corners
 * that is 5.8px, past the 4.5px a 12px curve plus its border needs. Give the
 * box its size, corners and border through `className`; never paint
 * `regionSpriteStyle` onto a bordered or rounded box directly.
 *
 * No `clip-path`: its smoothed edge left a grey hairline beside the white
 * bands of a wide sign.
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import { regionSpriteStyle } from "~/lib/image-focus";
import { CHART_SRC, type SignPage } from "~/lib/road-sign-pages";

export function SignImage({
  sign,
  label,
  className,
  style,
}: {
  sign: Pick<SignPage, "crop">;
  /** Accessible name. Leave out when text beside the image already names the sign. */
  label?: string;
  className?: string;
  /** For the box itself, such as an animation's custom properties. */
  style?: React.CSSProperties;
}) {
  return (
    <span
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
      className={cn("relative block overflow-hidden bg-white", className)}
      style={style}
    >
      <span
        className="absolute inset-[12%]"
        style={regionSpriteStyle(sign.crop, CHART_SRC)}
      />
    </span>
  );
}
