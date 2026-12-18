import { cn } from "@workspace/ui/lib/utils";

import type { FocusChart, RegionBox } from "~/lib/image-focus";

const WHOLE_SHEET: RegionBox = { x: 0, y: 0, width: 100, height: 100 };

/**
 * The Pelican sheet as a still picture, framed on one chart or on the whole
 * sheet. The frame takes the chart's own shape, so chart 1 (16:9) and chart 2
 * (nearly square) each fill it with no bands, whichever is chosen.
 */
export function ChartPreview({
  imageSrc,
  imageWidth,
  imageHeight,
  chart,
  className,
  imageClassName,
}: {
  imageSrc: string;
  imageWidth: number;
  imageHeight: number;
  /** The chart to frame; the whole sheet when left out. */
  chart?: FocusChart | null;
  className?: string;
  imageClassName?: string;
}) {
  const frame = chart ?? WHOLE_SHEET;
  const aspect =
    (frame.width * imageWidth) / Math.max(frame.height * imageHeight, 1);
  return (
    <div
      className={cn("relative w-full overflow-hidden bg-white", className)}
      style={{ aspectRatio: aspect }}
    >
      <img
        src={imageSrc}
        alt=""
        width={imageWidth}
        height={imageHeight}
        draggable={false}
        className={cn("absolute max-w-none select-none", imageClassName)}
        style={{
          width: `${(100 / frame.width) * 100}%`,
          height: `${(100 / frame.height) * 100}%`,
          left: `${(-frame.x / frame.width) * 100}%`,
          top: `${(-frame.y / frame.height) * 100}%`,
        }}
      />
    </div>
  );
}
