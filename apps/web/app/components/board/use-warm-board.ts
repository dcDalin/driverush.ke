/**
 * On the Board page, once the visitor first taps, types or scrolls and the
 * page is idle (`whenEngaged`): the board's 3D code and Rapier fetched
 * and compiled, and the car the learner will drive in the visiting school's
 * paint fetched into the same caches the table reads (`warm.ts`: never on
 * data saver or a 2G line, never while a drive is live). Start then opens a
 * board with nothing left to wait for.
 */
import {
  BOARD_CARS,
  type BoardCarId,
  resolveCar,
} from "@workspace/board-core/cars";
import * as React from "react";

import { visitSponsor } from "~/lib/board/sponsor-visit";
import { useBoardStore } from "~/lib/board-store";
import { warmBoard, warmFiles, whenEngaged } from "~/lib/three/warm";

export function useWarmBoard(): void {
  const setting = useBoardStore((s) => s.settings.car);
  React.useEffect(() => {
    const stops: (() => void)[] = [];
    const stopWaiting = whenEngaged(() => {
      stops.push(warmBoard());
      // The school the play page will show this visit, and a car it paints.
      const sponsor = visitSponsor();
      const painted = Object.keys(sponsor?.livery?.cars ?? {}).filter(
        (id): id is BoardCarId => BOARD_CARS.some((one) => one.id === id),
      );
      const car = resolveCar(setting, 0, painted);
      const model = (BOARD_CARS.find((one) => one.id === car) ?? BOARD_CARS[0])
        .src;
      const paint = sponsor?.livery?.cars[car];
      stops.push(
        warmFiles(
          [model],
          [paint?.hi, sponsor?.topBoard?.src].filter((url): url is string =>
            Boolean(url),
          ),
        ),
      );
    });
    return () => {
      stopWaiting();
      stops.forEach((stop) => stop());
    };
  }, [setting]);
}
