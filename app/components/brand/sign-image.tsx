/**
 * One whole sign, cropped from the chart to its measured edges
 * (`road-sign-crops.json`, drawn tight to the artwork), with a margin of white
 * around it. No `clip-path`: its smoothed edge left a grey hairline beside the
 * white bands of a wide sign.
 */
import { regionSpriteStyle } from "~/lib/image-focus";
import { CHART_SRC, type SignPage } from "~/lib/road-sign-pages";
import { cn } from "~/lib/utils";

export function SignImage({
  sign,
  label,
  className,
}: {
  sign: Pick<SignPage, "crop">;
  /** Accessible name. Leave out when text beside the image already names the sign. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
      className={cn("relative block bg-white", className)}
    >
      <span
        className="absolute inset-[6%]"
        style={regionSpriteStyle(sign.crop, CHART_SRC)}
      />
    </span>
  );
}
