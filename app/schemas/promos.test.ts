import { describe, expect, it } from "vitest";

import {
  parseActivePromos,
  PromoFiltersSchema,
  SaveAdvertiserSchema,
  SavePromoSchema,
  SetPromoActiveSchema,
  UploadPromoMediaSchema,
} from "./promos";

const ID = "8b0475ab-921f-4c40-b7a6-edbcc61f76dc";

const promo = {
  intent: "save-promo",
  promoId: "",
  advertiserId: ID,
  kind: "ad",
  slug: "savanna-tyres",
  title: "Savanna Tyres",
  paint: "#1F6F43",
  ink: "#0f2d1c",
  startsOn: "2026-12-03",
  endsOn: "",
  weight: "5",
  paidUntil: "",
  amountKes: "",
  useSchoolLivery: false,
  placements: ["billboard"],
};

describe("SavePromoSchema", () => {
  it("takes a new ad, lower-casing colours and reading numbers", () => {
    const v = SavePromoSchema.parse(promo);
    expect(v.paint).toBe("#1f6f43");
    expect(v.weight).toBe(5);
    expect(v.amountKes).toBe("");
    expect(v.placements).toEqual(["billboard"]);
  });

  it("refuses a last day before the first", () => {
    const r = SavePromoSchema.safeParse({ ...promo, endsOn: "2026-12-01" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["endsOn"]);
  });

  it("keeps the weight from 1 to 10", () => {
    expect(SavePromoSchema.safeParse({ ...promo, weight: "0" }).success).toBe(
      false,
    );
    expect(SavePromoSchema.safeParse({ ...promo, weight: "11" }).success).toBe(
      false,
    );
  });

  it("lets only a livery wear the school's", () => {
    expect(
      SavePromoSchema.safeParse({ ...promo, useSchoolLivery: true }).success,
    ).toBe(false);
    expect(
      SavePromoSchema.safeParse({
        ...promo,
        kind: "livery",
        useSchoolLivery: true,
      }).success,
    ).toBe(true);
  });

  it("refuses a bad colour, short name and place", () => {
    expect(
      SavePromoSchema.safeParse({ ...promo, paint: "green" }).success,
    ).toBe(false);
    expect(
      SavePromoSchema.safeParse({ ...promo, slug: "Savanna Tyres" }).success,
    ).toBe(false);
    expect(
      SavePromoSchema.safeParse({ ...promo, placements: ["sky"] }).success,
    ).toBe(false);
  });
});

describe("SaveAdvertiserSchema", () => {
  const advertiser = {
    intent: "save-advertiser",
    name: "Savanna Tyres",
    kind: "company",
    contactEmail: "ADS@Savanna.test",
  };

  it("takes a company and lower-cases its email", () => {
    const v = SaveAdvertiserSchema.parse(advertiser);
    expect(v.contactEmail).toBe("ads@savanna.test");
    expect(v.schoolId).toBe("");
  });

  it("asks a school advertiser for its school", () => {
    const r = SaveAdvertiserSchema.safeParse({ ...advertiser, kind: "school" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["schoolId"]);
    expect(
      SaveAdvertiserSchema.safeParse({
        ...advertiser,
        kind: "school",
        schoolId: ID,
      }).success,
    ).toBe(true);
  });

  it("refuses a half email", () => {
    expect(
      SaveAdvertiserSchema.safeParse({ ...advertiser, contactEmail: "ads@" })
        .success,
    ).toBe(false);
  });
});

describe("the inline switch and uploads", () => {
  it("reads the switch's plain fields", () => {
    expect(
      SetPromoActiveSchema.parse({
        intent: "set-promo-active",
        promoId: ID,
        active: "false",
      }).active,
    ).toBe(false);
  });

  it("takes a picture under 5 MB of a raster type only", () => {
    const file = (type: string, size = 10) =>
      new File([new Uint8Array(size)], "x", { type });
    const base = {
      intent: "upload-promo-media",
      promoId: ID,
      kind: "billboard",
    };
    expect(
      UploadPromoMediaSchema.safeParse({ ...base, file: file("image/webp") })
        .success,
    ).toBe(true);
    expect(
      UploadPromoMediaSchema.safeParse({ ...base, file: file("image/svg+xml") })
        .success,
    ).toBe(false);
    expect(
      UploadPromoMediaSchema.safeParse({
        ...base,
        file: file("image/png", 6 * 1024 * 1024),
      }).success,
    ).toBe(false);
  });
});

describe("PromoFiltersSchema", () => {
  it("falls back on bad values", () => {
    expect(
      PromoFiltersSchema.parse({
        kind: "nope",
        status: "x",
        page: "-2",
        advertiser: "x",
      }),
    ).toEqual({
      q: "",
      kind: "all",
      status: "all",
      advertiser: undefined,
      page: 1,
    });
  });
});

describe("parseActivePromos", () => {
  it("keeps another vehicle's wrap and drops a row with an unknown one", () => {
    const wrap = (kind: string) => ({
      hi: `promo-media/${ID}/${kind}/0123456789abcdef.webp`,
      lo: `promo-media/${ID}/${kind}/fedcba9876543210.webp`,
    });
    const row = {
      id: ID,
      slug: "faras",
      kind: "livery",
      title: "Faras",
      colours: { paint: "#029e33", ink: "#18384a" },
      weight: 7,
      media: { wrap: wrap("wrap"), wrap_pickup: wrap("wrap_pickup") },
      placements: [],
      school: null,
    };
    const [kept] = parseActivePromos([row]);
    expect(kept?.media.wrap_pickup).toEqual(wrap("wrap_pickup"));
    expect(
      parseActivePromos([
        { ...row, media: { ...row.media, wrap_pickup: { hi: "x" } } },
      ]),
    ).toEqual([]);
  });

  it("keeps good rows and drops a bad one", () => {
    const good = {
      id: ID,
      slug: "savanna-tyres",
      kind: "ad",
      title: "Savanna Tyres",
      colours: { paint: "#1f6f43", ink: "#0f2d1c" },
      weight: 5,
      media: {
        billboard: {
          path: `promo-media/${ID}/billboard/a61691f119e5669a.webp`,
          width: 1536,
          height: 512,
        },
      },
      placements: ["billboard"],
      school: null,
    };
    const rows = parseActivePromos([
      good,
      {
        ...good,
        media: {
          billboard: { path: "https://evil.test/x.webp", width: 1, height: 1 },
        },
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(parseActivePromos(null)).toEqual([]);
  });
});
