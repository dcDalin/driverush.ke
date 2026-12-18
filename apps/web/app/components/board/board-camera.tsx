/**
 * The view's buttons: zoom in, zoom out, and back to the usual view. The
 * learner's own hold on the camera (drag to slide, pinch or scroll to zoom,
 * double tap to see the whole table) is drei's `CameraControls` in the
 * table (`table/view.tsx`). The camera never turns, so "up" stays away from
 * you whichever side you stand at.
 *
 * During a drive a slide or a zoom is a look round the table: the view goes
 * back to the car as soon as the stick is pushed. Only how close it closes
 * in is the learner's to keep (see `endLook`), and the third button gives
 * that back to the drive too.
 *
 * They ask through `board/stage.ts`'s `cam`, which the scene reads every
 * frame, so moving the view never re-renders React.
 */

import { Icon } from "@workspace/ui/components/icons/icon";
import {
  FocusIcon,
  type IconDef,
  MinusIcon,
  PlusIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";

import { fitTable, followCar, zoomBy } from "~/lib/board/stage";

/**
 * Zoom in, zoom out, and back to the usual view: in a drive the usual view
 * follows the car, off it the whole table. Shared by the buttons beside the
 * table and the game's More menu.
 */
export function zoomActions(driving: boolean): {
  label: string;
  icon: IconDef;
  run: () => void;
}[] {
  return [
    { label: "Zoom in", icon: PlusIcon, run: () => zoomBy(0.7) },
    { label: "Zoom out", icon: MinusIcon, run: () => zoomBy(1.4) },
    driving
      ? { label: "Follow the car", icon: FocusIcon, run: () => followCar() }
      : {
          label: "Show the whole table",
          icon: FocusIcon,
          run: () => fitTable(),
        },
  ];
}

/**
 * Zoom in, zoom out, and back to the usual view. On their own so the drive
 * can stand them in its column of controls, where nothing can land on them.
 */
export function BoardZoomButtons({
  driving = false,
  className,
}: {
  driving?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {zoomActions(driving).map((action) => (
        <Button
          key={action.label}
          variant="paper"
          size="icon"
          aria-label={action.label}
          onClick={action.run}
        >
          <Icon icon={action.icon} size={20} />
        </Button>
      ))}
    </div>
  );
}

/**
 * The zoom buttons beside the table. The learner's hands on the view
 * (slide, pinch, wheel, double tap) and its keys are the table's own now
 * (drei `CameraControls` and `KeyboardControls`, in the canvas), so this
 * only draws the buttons.
 */
export function BoardCameraPad({
  driving = false,
  buttons = true,
  buttonsClassName,
}: {
  /** The learner is driving: the focus button goes back to the car. */
  driving?: boolean;
  /** Draw the zoom buttons here. Off when they stand somewhere else. */
  buttons?: boolean;
  /** Where the zoom buttons sit. */
  buttonsClassName?: string;
}) {
  if (!buttons) return null;
  return (
    <BoardZoomButtons
      driving={driving}
      className={cn(
        "absolute right-3 z-20 sm:right-6",
        buttonsClassName ?? "top-[36%] -translate-y-1/2",
      )}
    />
  );
}
