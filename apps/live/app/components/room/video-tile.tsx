import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useRef } from "react";

import { initials } from "~/lib/names";

/** A person's camera, or their initials when it is off. */
export function VideoTile({
  stream,
  name,
  you = false,
  mirrored = true,
  bare = false,
  className,
}: {
  stream: MediaStream | null;
  name: string;
  /** The signed-in person's own tile: "(you)" after the name. */
  you?: boolean;
  mirrored?: boolean;
  /** No name on the picture: the name is said beside it. */
  bare?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div
      className={cn(
        "@container relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-game text-white",
        className,
      )}
    >
      {stream && stream.getVideoTracks().length > 0 ? (
        <video
          ref={ref}
          autoPlay
          muted
          playsInline
          className={cn("size-full object-cover", mirrored && "-scale-x-100")}
        />
      ) : (
        // The initials grow with the tile, so a small tile never has its
        // name written over them.
        <span className="grid size-[22cqw] place-items-center rounded-full bg-white/15 text-[8cqw] font-semibold @min-[200px]:-translate-y-[8%]">
          {initials(name)}
        </span>
      )}
      {bare ? null : (
        <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-black/60 px-2 py-0.5 text-xs @max-[160px]:hidden">
          {you ? `${name} (you)` : name}
        </span>
      )}
    </div>
  );
}
