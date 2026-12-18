/**
 * A school's cars as its pages show them (owner, 2026-12-16): every board
 * vehicle in one livery, with the roof board and the classroom's pictures,
 * every school-media path already a URL. Read on the server
 * (`~/database/schools/fleet`) and made with `toSponsor`, so the cars here
 * wear exactly what they wear on the board.
 *
 * The school's "Your cars" page (`/school/:schoolId/cars`) shows the live
 * one; the console shows every livery of a school (its Livery tab) and every
 * school's (`/console/liveries`).
 */
import { BOARD_CARS, type BoardCarId } from "@workspace/board-core/cars";

import type { FleetListRow, FleetRow } from "~/database/schools/fleet";

import { type Sponsor, toSponsor } from "./school-catalog";

export type FleetLivery = {
  id: string;
  status: FleetRow["status"];
  label: string;
  createdAt: string;
  publishedAt: string | null;
  /** The body colour, worn where a car has no paint of its own. */
  base: string;
  cars: NonNullable<Sponsor["livery"]>["cars"];
  topBoard: Sponsor["topBoard"] | null;
  room: Sponsor["room"] | null;
  logo: Sponsor["logo"];
};

export type FleetSchool = FleetListRow["school"];

/** A livery row as its pages show it, every path a URL under `base`. */
export function toFleetLivery(row: FleetRow, base: string): FleetLivery {
  const sponsor = toSponsor(
    {
      slug: "",
      name: "",
      sponsoring: false,
      profile: null,
      branches: [],
      livery: row,
    },
    base,
  );
  return {
    id: row.id,
    status: row.status,
    label: row.label,
    createdAt: row.created_at,
    publishedAt: row.published_at,
    base: row.base_color,
    cars: sponsor.livery?.cars ?? {},
    topBoard: sponsor.topBoard ?? null,
    room: sponsor.room ?? null,
    logo: sponsor.logo,
  };
}

/** The board's vehicles this livery paints, in the board's order. */
export function paintedCars(livery: FleetLivery): BoardCarId[] {
  return BOARD_CARS.map((c) => c.id).filter((id) => livery.cars[id]);
}

/** Which livery a page opens on: the live one, else the newest. */
export function shownLivery(
  liveries: readonly FleetLivery[],
  wanted?: string | null,
): FleetLivery | null {
  return (
    liveries.find((l) => l.id === wanted) ??
    liveries.find((l) => l.status === "live") ??
    liveries[0] ??
    null
  );
}
