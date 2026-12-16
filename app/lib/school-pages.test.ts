import { describe, expect, it } from "vitest";

import type { FleetLivery } from "~/lib/board/fleet";
import { DRIVING_SCHOOL_PAGES } from "~/lib/driving-school-pages";
import type { PublicSchool } from "~/lib/school/public-profile";

import {
  listedDescription,
  type ListedSchool,
  listedTitle,
  nameSlug,
  schoolPageBySlug,
  schoolPageEntries,
  schoolTowns,
  townList,
} from "./school-pages";

const LIVERY: FleetLivery = {
  id: "00000000-0000-4000-8000-000000000001",
  status: "live",
  label: "",
  createdAt: "",
  publishedAt: null,
  base: "#f7f7f4",
  cars: {},
  topBoard: null,
  room: null,
  logo: { full: "", mono: "" },
} as unknown as FleetLivery;

function listed(
  slug: string,
  name: string,
  towns: string[] = ["Nairobi"],
  tagline: string | null = null,
): ListedSchool {
  const profile: PublicSchool = {
    slug,
    name,
    tagline,
    about: [],
    phone: null,
    whatsapp: null,
    email: null,
    website: null,
    socials: [],
    colors: null,
    logo: null,
    branches: towns.map((town) => ({
      name: `${town} branch`,
      town,
      address: null,
      pin: null,
      phone: null,
      week: [],
    })),
  };
  return { slug, name, profile, livery: LIVERY };
}

describe("nameSlug", () => {
  it("makes an address from a school's name", () => {
    expect(nameSlug("Acini Driving School")).toBe("acini-driving-school");
    expect(nameSlug("  St. Mary's & Sons Driving  ")).toBe(
      "st-mary-s-and-sons-driving",
    );
    expect(nameSlug("Ñyeri Élite")).toBe("nyeri-elite");
  });
});

describe("schoolPageEntries", () => {
  it("lists the researched pages, untouched, when no school is fully set up", () => {
    const entries = schoolPageEntries([]);
    expect(entries.map((e) => e.slug)).toEqual(
      DRIVING_SCHOOL_PAGES.map((p) => p.slug),
    );
    expect(entries.every((e) => e.listed === null)).toBe(true);
  });

  it("adds a fully set-up school to its researched page, never a second page", () => {
    const heltz = listed("heltz", "Heltz Driving Academy");
    const entries = schoolPageEntries([heltz]);
    expect(entries).toHaveLength(DRIVING_SCHOOL_PAGES.length);
    const page = entries.find((e) => e.slug === "heltz-driving-academy")!;
    expect(page.researched?.schoolSlug).toBe("heltz");
    expect(page.listed).toBe(heltz);
  });

  it("gives a school we never researched its own page, by name, after the others", () => {
    const acini = listed("acini", "Acini Driving School", [
      "Eldoret",
      "Kisumu",
    ]);
    const zeta = listed("zeta", "Zeta Driving");
    const entries = schoolPageEntries([zeta, acini]);
    expect(entries.slice(-2).map((e) => e.path)).toEqual([
      "/driving-schools-kenya/acini-driving-school",
      "/driving-schools-kenya/zeta-driving",
    ]);
    expect(schoolPageBySlug("acini-driving-school", [acini])?.listed).toBe(
      acini,
    );
    expect(schoolPageBySlug("acini-driving-school", [])).toBeUndefined();
  });

  it("keeps a researched page's address for its own school", () => {
    // Another school named like a researched one gets its DriveRush slug too.
    const other = listed("wingsmsa", "Wings Driving School");
    const entry = schoolPageEntries([other]).at(-1)!;
    expect(entry.slug).toBe("wings-driving-school-wingsmsa");
    expect(schoolPageBySlug("wings-driving-school", [other])?.listed).toBe(
      null,
    );
  });
});

describe("a fully set-up school's search title and description", () => {
  it("name the school, its towns and its cars", () => {
    const acini = listed(
      "acini",
      "Acini Driving School",
      ["Eldoret", "Kisumu", "Eldoret"],
      "Learn to drive with confidence",
    );
    expect(schoolTowns(acini.profile)).toEqual(["Eldoret", "Kisumu"]);
    expect(townList(["Eldoret", "Kisumu", "Nakuru"])).toBe(
      "Eldoret, Kisumu and Nakuru",
    );
    expect(listedTitle(acini)).toBe(
      "Acini Driving School, Eldoret and Kisumu: branches and cars",
    );
    expect(listedDescription(acini)).toBe(
      "Learn to drive with confidence. Acini Driving School in Eldoret and Kisumu: branches, hours and contacts, and its cars on our Model Town Board.",
    );
  });

  it("stay within 60 and 155 letters, however long the name", () => {
    const long = listed(
      "long",
      "The Extraordinarily Long Named Professional Driving Academy of Kenya",
      ["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret"],
      "A tagline that goes on and on about everything the school does, ".repeat(
        4,
      ),
    );
    expect(listedTitle(long).length).toBeLessThanOrEqual(60);
    expect(listedDescription(long).length).toBeLessThanOrEqual(155);
  });
});
