import { describe, expect, it } from "vitest";

import type { Sponsor } from "~/lib/board/school-catalog";

import { promoSponsor, promoSponsors } from "./sponsors";
import type { Promo } from "./types";

const paint = (name: string) => ({
  hi: `https://media.test/${name}-hi.webp`,
  lo: `https://media.test/${name}-lo.webp`,
});

/** A company's livery like Faras's: four vehicles, a logo, no roof board. */
const faras: Promo = {
  id: "faras-id",
  slug: "faras",
  kind: "livery",
  title: "Faras",
  colors: { paint: "#029e33", ink: "#18384a" },
  weight: 7,
  wrap: paint("saloon"),
  cars: {
    saloon: paint("saloon"),
    hatchback: paint("hatchback"),
    suv: paint("suv"),
    pickup: paint("pickup"),
  },
  logo: { src: "https://media.test/logo.webp", width: 512, height: 179 },
  placements: [],
};

describe("promoSponsor", () => {
  it("paints every vehicle a company's livery wraps, and no others", () => {
    const s = promoSponsor(faras);
    expect(s?.id).toBe("promo-faras");
    expect(s?.school).toBe("Faras");
    expect(Object.keys(s?.livery?.cars ?? {}).sort()).toEqual([
      "hatchback",
      "pickup",
      "saloon",
      "suv",
    ]);
    expect(s?.livery?.cars.suv).toEqual(paint("suv"));
    expect(s?.livery?.cars.van).toBeUndefined();
    expect(s?.logo.full).toBe("https://media.test/logo.webp");
    expect(s?.promoId).toBe("faras-id");
  });

  it("puts no roof board on a car that has none", () => {
    expect(promoSponsor(faras)?.topBoard).toBeUndefined();
  });

  it("wears the saloon alone when that is all it has", () => {
    const s = promoSponsor({
      ...faras,
      cars: { saloon: paint("saloon") },
      logo: undefined,
    });
    expect(Object.keys(s?.livery?.cars ?? {})).toEqual(["saloon"]);
    expect(s?.logo.full).toBe("");
  });

  it("is no livery without the saloon's wrap", () => {
    expect(promoSponsor({ ...faras, wrap: undefined })).toBeNull();
  });

  it("wears a driving school's own live livery for its promotion", () => {
    const heltz = {
      id: "heltz",
      school: "Heltz Driving Academy",
      livery: { base: "#f6f6f3", cars: { saloon: paint("heltz") } },
    } as unknown as Sponsor;
    const s = promoSponsor(
      { ...faras, school: { slug: "heltz", name: "Heltz Driving Academy" } },
      [heltz],
    );
    expect(s?.id).toBe("heltz");
    expect(s?.livery?.cars).toEqual({ saloon: paint("heltz") });
    expect(s?.promoId).toBe("faras-id");
  });
});

describe("promoSponsors", () => {
  it("takes exclusive liveries only", () => {
    const ad: Promo = {
      ...faras,
      id: "ad",
      slug: "ad",
      kind: "ad",
      placements: ["billboard"],
    };
    expect(promoSponsors([faras, ad]).map((s) => s.id)).toEqual([
      "promo-faras",
    ]);
  });
});
