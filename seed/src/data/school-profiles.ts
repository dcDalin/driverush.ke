/**
 * The six schools' profiles for the local demo. Only what the schools say
 * publicly is used: their sites and social pages come from the researched
 * driving-school pages (app/lib/driving-school-pages.ts, each with a
 * source), the phones from their own cars' lettering. Branches are demo
 * branches: their addresses say so, their pins are the towns' centres and
 * their phones are made up (0700 000 ...). The sponsors that list their
 * branches get those instead (`REAL_BRANCHES`); AA keeps demo ones.
 */
import { LISTED_BRANCHES } from "~/lib/driving-school-branches";
import { DRIVING_SCHOOL_PAGES } from "~/lib/driving-school-pages";

export type ProfileSeed = {
  slug: string;
  owner: string;
  tagline: string;
  about: string;
  phone?: string;
  whatsapp?: string;
  website: string;
};

export type BranchDetails = {
  /** Where a branch the school has not made yet is made. */
  town?: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  hours: Partial<
    Record<keyof typeof BRANCH_HOURS, { open: string; close: string } | null>
  >;
};

export const SCHOOL_PROFILES: ProfileSeed[] = [
  {
    slug: "heltz",
    owner: "owner@heltz.test",
    tagline: "Driving lessons in Nairobi",
    about:
      "Heltz Driving Academy teaches learners for the NTSA test from its head office on Tom Mboya Street, Nairobi.",
    website: "https://heltzdrivingschool.com",
  },
  {
    slug: "topgear",
    owner: "owner@topgear.test",
    tagline: "Learn to drive with Top Gear",
    about:
      "Top Gear Driving School trains learners for the NTSA test, with its office on Outer Ring Road, Tena.",
    phone: "0722 784 235",
    website: "https://topgeardrivingschool.co.ke",
  },
  {
    slug: "blixen",
    owner: "owner@blixen.test",
    tagline: "B.A.D.S: Blixen Auto Driving School",
    about:
      "Blixen Auto Driving School (B.A.D.S) teaches learners in its silver and orange cars.",
    phone: "+254 798 338 023",
    website: "https://www.bads.co.ke",
  },
  {
    slug: "aa",
    owner: "owner@aa.test",
    tagline: "AA Kenya's driving school",
    about:
      "AA Driving School is the driving school of the Automobile Association of Kenya.",
    website: "https://www.aakenya.co.ke",
  },
  {
    slug: "petanns",
    owner: "owner@petanns.test",
    tagline: "Shule Ya Wakenya",
    about:
      'Petanns Driving School, "Shule Ya Wakenya", teaches learners in its white, blue and orange cars.',
    whatsapp: "0705 05 05 04",
    website: "https://petannsdrivingschool.co.ke",
  },
  {
    slug: "stega",
    owner: "owner@stega.test",
    tagline: "Driving lessons in Nairobi since 1995",
    about:
      "Stega Driving School has taught learners in Nairobi since 1995, in its red, blue and white fleet.",
    phone: "0722 213 810",
    whatsapp: "0750 323 372",
    website: "https://stegadrivingschool.com",
  },
];

const NETWORKS: Record<string, string> = {
  facebook: "facebook",
  instagram: "instagram",
  tiktok: "tiktok",
  x: "x",
  youtube: "youtube",
};

/** Social links from the school's researched page, by network. */
export function socialsFor(slug: string): Record<string, string> {
  const page = DRIVING_SCHOOL_PAGES.find((p) => p.schoolSlug === slug);
  const out: Record<string, string> = {};
  for (const link of page?.social ?? []) {
    const network = NETWORKS[link.label.split(":")[0]!.trim().toLowerCase()];
    if (network && link.url.startsWith("https://") && !out[network]) {
      out[network] = link.url;
    }
  }
  return out;
}

/** Town centre pins for AA's demo branches (AA names no driving branches). */
export const BRANCH_DETAILS: Record<
  string,
  { area: string; lat: number; lng: number }
> = {
  Hurlingham: { area: "Hurlingham, Nairobi", lat: -1.2966, lng: 36.7915 },
  Mombasa: { area: "Mombasa", lat: -4.0435, lng: 39.6682 },
  Nakuru: { area: "Nakuru town", lat: -0.3031, lng: 36.08 },
};

export const BRANCH_HOURS = {
  mon: { open: "08:00", close: "17:00" },
  tue: { open: "08:00", close: "17:00" },
  wed: { open: "08:00", close: "17:00" },
  thu: { open: "08:00", close: "17:00" },
  fri: { open: "08:00", close: "17:00" },
  sat: { open: "08:00", close: "13:00" },
  sun: null,
};

type Hours = Partial<
  Record<keyof typeof BRANCH_HOURS, { open: string; close: string } | null>
>;

/** Monday to Saturday, `open` to `close`; closed on Sunday. */
function monToSat(open: string, close: string): Hours {
  const day = { open, close };
  return {
    mon: day,
    tue: day,
    wed: day,
    thu: day,
    fri: day,
    sat: day,
    sun: null,
  };
}

/**
 * The board's sponsor schools whose real branches the seed uses: each one's
 * page in `lib/driving-school-branches.ts` (addresses and pins), with the
 * phone and hours its own site gives (no hours given: none set). A listed
 * branch the test fixture already has under another name keeps that name,
 * because the specs pick it (Heltz's head office is "Nairobi CBD", Top
 * Gear's Roasters branch on Thika Road is "Thika Road"). AA is not here: it
 * names no driving branches, so it keeps demo ones.
 */
const SPONSOR_BRANCHES: Record<
  string,
  {
    page: string;
    phone: (branch: string) => string;
    hours: Hours;
    fixtureNames?: Record<string, string>;
  }
> = {
  heltz: {
    page: "heltz-driving-academy",
    phone: () => "0733 340 082",
    hours: {},
    fixtureNames: { "Tom Mboya (head office)": "Nairobi CBD" },
  },
  topgear: {
    page: "top-gear-driving-school",
    phone: () => "0722 784 235",
    hours: monToSat("07:00", "19:00"),
    fixtureNames: { Roasters: "Thika Road" },
  },
  blixen: {
    page: "blixen-auto-driving-school",
    phone: (branch) =>
      branch === "Kilimani"
        ? "0748 625 999"
        : branch === "Karen"
          ? "0798 338 023"
          : "",
    hours: {},
  },
  petanns: {
    page: "petanns-driving-school",
    phone: () => "0721 328 383",
    hours: {},
  },
  stega: {
    page: "stega-driving-school",
    phone: () => "0722 213 810",
    hours: monToSat("09:00", "18:00"),
  },
};

/**
 * Real branches by school slug, then by the branch's name in the database:
 * the ones the school lists on its own site, read 2026-11-29.
 */
export const REAL_BRANCHES: Record<
  string,
  Record<string, BranchDetails>
> = Object.fromEntries(
  Object.entries(SPONSOR_BRANCHES).map(([slug, school]) => {
    const list = LISTED_BRANCHES[school.page];
    if (!list) throw new Error(`No listed branches for ${school.page}`);
    return [
      slug,
      Object.fromEntries(
        list.branches.map((b) => {
          const name = school.fixtureNames?.[b.name] ?? b.name;
          return [
            name,
            {
              town: b.town,
              address: b.address,
              lat: b.pin.lat,
              lng: b.pin.lng,
              phone: school.phone(b.name),
              hours: school.hours,
            },
          ];
        }),
      ),
    ];
  }),
);
