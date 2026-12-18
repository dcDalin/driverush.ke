import { afterEach, describe, expect, it } from "vitest";

import { type FleetRow, fleetSearchTerm } from "~/database/schools/fleet";

import {
  finishStill,
  requestStill,
  resetStills,
  stillJob,
  stillKey,
  STILLS_KEPT,
} from "./car-stills";
import { paintedCars, shownLivery, toFleetLivery } from "./fleet";

const SCHOOL = "0b5d0f7e-1111-4222-8333-444455556666";
const path = (n: number) =>
  `${SCHOOL}/livery/${n.toString(16).padStart(16, "0")}.webp`;

function row(over: Partial<FleetRow> = {}): FleetRow {
  return {
    id: "a1b2c3d4-0000-4000-8000-000000000001",
    status: "live",
    label: "Their real fleet",
    created_at: "2026-12-16T10:00:00Z",
    published_at: "2026-12-16T11:00:00Z",
    base_color: "#f7f7f4",
    rail: { gold: "#f8c400", red: "#1550e0" },
    paint: {
      saloon: { hi: path(1), lo: path(2) },
      lorry: { hi: path(3), lo: path(4) },
    },
    top_board: {
      path: path(5),
      width: 1200,
      height: 400,
      metres: { width: 1.35, height: 0.45 },
      cut: 0.05,
      edge: "#5eb2ec",
    },
    banner: { hi: path(6), lo: path(7) },
    posters: { logo: path(8), lessons: path(9) },
    marks: { full: path(10), mono: path(11) },
    thumbs: {},
    ...over,
  };
}

const BASE = "https://example.supabase.co";
const url = (n: number) =>
  `${BASE}/storage/v1/object/public/school-media/${path(n)}`;

describe("toFleetLivery", () => {
  it("makes every path a public URL, as the board wears it", () => {
    const l = toFleetLivery(row(), BASE);
    expect(l.cars.saloon).toEqual({ hi: url(1), lo: url(2) });
    expect(l.topBoard).toEqual({
      src: url(5),
      width: 1.35,
      height: 0.45,
      cut: 0.05,
      edge: "#5eb2ec",
    });
    expect(l.room?.banner.lo).toBe(url(7));
    expect(l.logo).toEqual({ full: url(10), mono: url(11) });
    expect(l.base).toBe("#f7f7f4");
  });

  it("keeps a livery with no roof board or classroom", () => {
    const l = toFleetLivery(
      row({ top_board: null, banner: null, posters: null }),
      BASE,
    );
    expect(l.topBoard).toBeNull();
    expect(l.room).toBeNull();
  });

  it("lists the cars it paints in the board's order", () => {
    expect(paintedCars(toFleetLivery(row(), BASE))).toEqual([
      "saloon",
      "lorry",
    ]);
  });
});

describe("shownLivery", () => {
  const live = toFleetLivery(row(), BASE);
  const draft = toFleetLivery(
    row({ id: "a1b2c3d4-0000-4000-8000-000000000002", status: "draft" }),
    BASE,
  );

  it("opens on the one asked for, else the live one, else the first", () => {
    expect(shownLivery([draft, live], draft.id)?.id).toBe(draft.id);
    expect(shownLivery([draft, live])?.id).toBe(live.id);
    expect(shownLivery([draft], "nope")?.id).toBe(draft.id);
    expect(shownLivery([])).toBeNull();
  });
});

describe("car stills", () => {
  afterEach(() => resetStills());
  const livery = toFleetLivery(row(), BASE);

  it("pictures a car in its lo paint, roof board and body colour", () => {
    expect(stillJob(livery, "saloon")).toEqual({
      car: "saloon",
      wrap: url(2),
      base: "#f7f7f4",
      roof: livery.topBoard,
    });
    // A car the livery does not paint is its body colour.
    expect(stillJob(livery, "van").wrap).toBeNull();
  });

  it("keys a picture by everything it shows", () => {
    const a = stillJob(livery, "saloon");
    expect(stillKey(a)).toBe(stillKey({ ...a }));
    expect(stillKey(a)).not.toBe(stillKey({ ...a, base: "#000000" }));
    expect(stillKey(a)).not.toBe(stillKey({ ...a, car: "wagon" }));
  });

  it("keeps at most STILLS_KEPT pictures, asking again only for one let go", () => {
    for (let i = 0; i <= STILLS_KEPT; i++) {
      const job = { ...stillJob(livery, "saloon"), base: `#${i}` };
      requestStill(job);
      finishStill(stillKey(job), `data:${i}`);
    }
    // The oldest went; asking for it again puts it back in the line.
    expect(() =>
      requestStill({ ...stillJob(livery, "saloon"), base: "#0" }),
    ).not.toThrow();
  });
});

describe("fleetSearchTerm", () => {
  it("leaves out PostgREST's own filter characters", () => {
    expect(fleetSearchTerm("Acini, (Eldoret)%")).toBe("Acini   Eldoret");
    expect(fleetSearchTerm("  heltz ")).toBe("heltz");
  });
});
