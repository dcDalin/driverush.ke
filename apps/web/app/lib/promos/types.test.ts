import { describe, expect, it } from "vitest";

import type { ActivePromo } from "~/schemas/promos";

import { adsFor, exclusiveLiveries, pickByWeight, toPromo } from "./types";

const ID = "8b0475ab-921f-4c40-b7a6-edbcc61f76dc";
const BASE = "http://127.0.0.1:54721/";

const livery: ActivePromo = {
  id: ID,
  slug: "heltz-exclusive",
  kind: "livery",
  title: "Heltz Driving Academy",
  colours: { paint: "#f4a20c", ink: "#1d2fc2" },
  weight: 6,
  media: {
    wrap: {
      hi: `promo-media/${ID}/wrap/5cfea60a736dd467.webp`,
      lo: `promo-media/${ID}/wrap/21647636bf895e87.webp`,
    },
    top_board: {
      path: `promo-media/${ID}/top_board/f10567aa6920261d.webp`,
      width: 1024,
      height: 341,
      metres: { width: 1.35, height: 0.45 },
      cut: 0.04,
      edge: "#e3271b",
    },
  },
  placements: [],
  school: { slug: "heltz", name: "Heltz Driving Academy" },
};

describe("toPromo", () => {
  it("turns paths into public URLs and the roof board into a TopBoard", () => {
    const p = toPromo(livery, BASE);
    expect(p.wrap?.hi).toBe(
      `http://127.0.0.1:54721/storage/v1/object/public/promo-media/${ID}/wrap/5cfea60a736dd467.webp`,
    );
    expect(p.topBoard).toEqual({
      src: `http://127.0.0.1:54721/storage/v1/object/public/promo-media/${ID}/top_board/f10567aa6920261d.webp`,
      width: 1.35,
      height: 0.45,
      cut: 0.04,
      edge: "#e3271b",
    });
    expect(p.colors).toEqual({ paint: "#f4a20c", ink: "#1d2fc2" });
    expect(p.school?.slug).toBe("heltz");
    expect(p.billboard).toBeUndefined();
  });
});

describe("toPromo, a company's livery on several vehicles", () => {
  it("makes every vehicle's wrap a URL, the saloon's included", () => {
    const p = toPromo(
      {
        ...livery,
        slug: "faras",
        title: "Faras",
        media: {
          wrap: livery.media.wrap,
          wrap_suv: {
            hi: `promo-media/${ID}/wrap_suv/0123456789abcdef.webp`,
            lo: `promo-media/${ID}/wrap_suv/fedcba9876543210.webp`,
          },
        },
        school: null,
      },
      BASE,
    );
    expect(Object.keys(p.cars).sort()).toEqual(["saloon", "suv"]);
    expect(p.cars.saloon).toEqual(p.wrap);
    expect(p.cars.suv?.lo).toBe(
      `http://127.0.0.1:54721/storage/v1/object/public/promo-media/${ID}/wrap_suv/fedcba9876543210.webp`,
    );
    expect(p.topBoard).toBeUndefined();
  });

  it("has no cars for an ad", () => {
    const p = toPromo({ ...livery, kind: "ad", media: {}, school: null }, BASE);
    expect(p.cars).toEqual({});
  });
});

describe("picking", () => {
  const ad = toPromo(
    {
      ...livery,
      id: "509d23e2-241b-40c4-ae2b-1fda312e7f57",
      kind: "ad",
      weight: 2,
      media: {},
      placements: ["billboard"],
      school: null,
    },
    BASE,
  );
  const list = [toPromo(livery, BASE), ad];

  it("splits liveries and ads by place", () => {
    expect(exclusiveLiveries(list).map((p) => p.slug)).toEqual([
      "heltz-exclusive",
    ]);
    expect(adsFor(list, "billboard")).toEqual([ad]);
    expect(adsFor(list, "shop_board")).toEqual([]);
  });

  it("draws by weight", () => {
    const weighted = [
      { id: "a", weight: 3 },
      { id: "b", weight: 1 },
    ];
    expect(pickByWeight(weighted, 0)?.id).toBe("a");
    expect(pickByWeight(weighted, 0.74)?.id).toBe("a");
    expect(pickByWeight(weighted, 0.75)?.id).toBe("b");
    expect(pickByWeight(weighted, 1)?.id).toBe("b");
    expect(pickByWeight([], 0.5)).toBeNull();
  });
});
