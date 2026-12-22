/**
 * Liveries we have made, shown on `/schools` as examples (owner,
 * 2026-12-14): production has few schools on the board yet, so the page
 * carries six cars of its own. Each is the saloon from
 * `seed/fixtures/liveries/<slug>/`, copied to `public/schools-page/<slug>/`
 * with its logo and roof board. The one exception to "a school's art is
 * data, never in `public/`": these files are the pitch page's pictures, and
 * no board, school page or credit reads them. The page says they are
 * examples, not a list of partners.
 */
import type { Sponsor } from "~/lib/board/school-catalog";

// 2: the cars' new paint layout (wrap5) and AA's lighter green (2026-12-21).
const V = "2";

type Example = {
  id: string;
  school: string;
  base: string;
  colors: Sponsor["colors"];
  cut: number;
  edge: string;
};

const EXAMPLES: readonly Example[] = [
  {
    id: "stega",
    school: "Stega Driving School",
    base: "#f7f7f4",
    colors: { paint: "#e8212b", ink: "#1e69a7" },
    cut: 0.05,
    edge: "#2c63d8",
  },
  {
    id: "aa",
    school: "AA Driving School",
    base: "#12875a",
    colors: { paint: "#fbd91f", ink: "#046240" },
    cut: 0.02,
    edge: "#141414",
  },
  {
    id: "blixen",
    school: "Blixen Auto Driving School",
    base: "#c9ccd1",
    colors: { paint: "#f05a23", ink: "#1f2646" },
    cut: 0.02,
    edge: "#3a3b3f",
  },
  {
    id: "heltz",
    school: "Heltz Driving Academy",
    base: "#f6f6f3",
    colors: { paint: "#f4a20c", ink: "#1d2fc2" },
    cut: 0.04,
    edge: "#e3271b",
  },
  {
    id: "petanns",
    school: "Petanns Driving School",
    base: "#f8f8f5",
    colors: { paint: "#1568f0", ink: "#1b3f95" },
    cut: 0.04,
    edge: "#f4421a",
  },
  {
    id: "topgear",
    school: "Top Gear Driving School",
    base: "#c2201c",
    colors: { paint: "#c2201c", ink: "#1b34c8" },
    cut: 0.13,
    edge: "#d81f1c",
  },
];

const file = (id: string, name: string) =>
  `/schools-page/${id}/${name}.webp?v=${V}`;

/** The examples as the board's schools are shaped, saloon only. */
export const EXAMPLE_LIVERIES: readonly Sponsor[] = EXAMPLES.map((e) => ({
  id: e.id,
  school: e.school,
  colors: e.colors,
  logo: { full: file(e.id, "logo"), mono: file(e.id, "logo") },
  livery: {
    base: e.base,
    cars: { saloon: { hi: file(e.id, "saloon"), lo: file(e.id, "saloon") } },
  },
  topBoard: {
    src: file(e.id, "topboard"),
    width: 1.35,
    height: 0.45,
    cut: e.cut,
    edge: e.edge,
  },
  thumbs: { saloon: file(e.id, "saloon-thumb") },
  live: false,
}));
