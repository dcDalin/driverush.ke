import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useRef } from "react";

import { initials } from "~/lib/names";

/** A person's camera, or their initials when it is off. */
export function VideoTile({
  stream,
  name,
  you = false,
  mirrored = true,
  className,
}: {
  stream: MediaStream | null;
  name: string;
  /** The signed-in person's own tile: "(you)" after the name. */
  you?: boolean;
  mirrored?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div
      className={cn(
        "relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-ink text-paper",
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
        <span className="grid size-14 place-items-center rounded-full bg-paper/15 text-lg font-semibold">
          {initials(name)}
        </span>
      )}
      <span className="absolute bottom-2 left-2 rounded-full bg-ink/70 px-2 py-0.5 text-[11px]">
        {you ? `${name} (you)` : name}
      </span>
    </div>
  );
}
