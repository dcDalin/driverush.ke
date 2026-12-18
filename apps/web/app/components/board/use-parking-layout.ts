import {
  onParkingLayout,
  type ParkingLayout,
  parkingLayout,
} from "@workspace/board-core/parking-layouts";
import * as React from "react";

/** The parking layout showing now. Redraws when the parked cars are moved. */
export function useParkingLayout(): ParkingLayout {
  return React.useSyncExternalStore(
    onParkingLayout,
    parkingLayout,
    parkingLayout,
  );
}
