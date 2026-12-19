import { Icon } from "@workspace/ui/components/icons/icon";
import { StopIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { useRef } from "react";

import { timeLeft } from "~/lib/class/board-view";
import { useTurnLeft } from "~/lib/class/hooks";
import { useClass, useDriving } from "~/lib/class/store";
import { type Stick, useDriveLoop } from "~/lib/class/use-drive";
import { useMediaQuery } from "~/lib/class/use-media-query";

import { Joystick } from "./joystick";

function DriveLoop({ stick }: { stick: { current: Stick } }) {
  useDriveLoop(stick);
  return null;
}

/**
 * While this person drives: the stick (on touch screens; the arrow keys
 * work anywhere), the time left on the wheel, and handing it back. The
 * drive loop runs only while this is on screen.
 */
export function DrivePad({ className }: { className?: string }) {
  const driving = useDriving();
  const stick = useRef<Stick>({ x: 0, y: 0 });
  const touch = useMediaQuery("(pointer: coarse)");
  const mine = useClass((s) => s.room.control.holder === s.me);
  const send = useClass((s) => s.send);
  const setHostDriving = useClass((s) => s.setHostDriving);
  const left = useTurnLeft();
  if (!driving) return null;
  const late = left !== null && left < 20_000;
  return (
    <>
      <DriveLoop stick={stick} />
      <div
        className={cn(
          "pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-3",
          className,
        )}
      >
        {touch ? (
          <Joystick value={stick} className="pointer-events-auto" />
        ) : (
          <p className="rounded-xl bg-ink/75 px-3 py-2 text-xs text-paper shadow">
            Drive with the arrow keys (or W A S D)
          </p>
        )}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {left !== null ? (
            <span
              className={cn(
                "rounded-full px-3 py-1 text-sm font-bold tabular-nums shadow",
                late
                  ? "animate-pulse bg-rush text-primary-foreground"
                  : "bg-surface/95 text-ink",
              )}
              aria-live={late ? "polite" : "off"}
            >
              {timeLeft(left)}
            </span>
          ) : null}
          <Button
            variant="ink"
            className="rounded-full shadow-lg"
            onClick={() =>
              mine ? send({ type: "control.release" }) : setHostDriving(false)
            }
          >
            <Icon icon={StopIcon} />
            {mine ? "Hand it back" : "Stop driving"}
          </Button>
        </div>
      </div>
    </>
  );
}
