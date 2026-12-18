import { describe, expect, it } from "vitest";

import {
  firstShowing,
  hasPicture,
  pickSceneAd,
  sceneAdChoices,
  visitOf,
} from "./scene-ad";
import type { Promo, PromoSlot } from "./types";

const pic = (name: string) => ({
  src: `https://media.test/${name}.webp`,
  width: 1024,
  height: 384,
});

function ad(slug: string, weight: number, placements: PromoSlot[]): Promo {
  return {
    id: slug,
    slug,
    kind: "ad",
    title: slug,
    colors: { paint: "#1f6f43", ink: "#0f2d1c" },
    weight,
    cars: {},
    billboard: pic(`${slug}-billboard`),
    shopBoard: pic(`${slug}-shop`),
    banner: pic(`${slug}-banner`),
    logo: pic(`${slug}-logo`),
    topBoard: {
      src: `https://media.test/${slug}-top.webp`,
      width: 1.35,
      height: 0.45,
      cut: 0.04,
      edge: "#1f6f43",
    },
    placements,
  };
}

const STREET = ["billboard", "shop_board"] as const;
const BOARD = ["roof_board", "board_room_banner"] as const;
const free = { sees: true, off: false };

describe("pickSceneAd", () => {
  const savanna = ad("savanna", 5, ["billboard", "shop_board", "lesson_card"]);

  it("shows nothing to a learner not shown promotions", () => {
    for (const roll of [0, 0.3, 0.7, 0.99]) {
      expect(
        pickSceneAd([savanna], {
          places: STREET,
          sees: false,
          off: false,
          roll,
        }),
      ).toBeNull();
    }
  });

  it("shows nothing with ?promos=off", () => {
    expect(
      pickSceneAd([savanna], {
        places: STREET,
        sees: true,
        off: true,
        roll: 0.2,
      }),
    ).toBeNull();
  });

  it("gives a scene one touch: one ad in one of its places", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      const pick = pickSceneAd([savanna], {
        places: STREET,
        ...free,
        roll: i / 100,
      });
      expect(pick?.promo.slug).toBe("savanna");
      expect(STREET).toContain(pick?.slot);
      seen.add(pick!.slot);
    }
    // Both places come up, each in its turn, never both at once.
    expect([...seen].sort()).toEqual(["billboard", "shop_board"]);
  });

  it("agrees with itself: the same roll is the same touch", () => {
    const list = [savanna, ad("jua", 3, ["shop_board"])];
    for (const roll of [0.05, 0.4, 0.66, 0.93]) {
      const a = pickSceneAd(list, { places: STREET, ...free, roll });
      const b = pickSceneAd(list, { places: STREET, ...free, roll });
      expect(b).toEqual(a);
    }
  });

  it("only uses the scene's own places, and only ads placed there", () => {
    expect(
      pickSceneAd([savanna], { places: BOARD, ...free, roll: 0.5 }),
    ).toBeNull();
    const roof = ad("roof", 2, ["roof_board"]);
    expect(
      pickSceneAd([savanna, roof], { places: BOARD, ...free, roll: 0.5 }),
    ).toEqual({ promo: roof, slot: "roof_board" });
    expect(
      pickSceneAd([savanna], { places: [], ...free, roll: 0.5 }),
    ).toBeNull();
  });

  it("leaves out a place whose picture is missing, and liveries", () => {
    const noShop = { ...savanna, shopBoard: undefined };
    expect(hasPicture(noShop, "shop_board")).toBe(false);
    for (let i = 0; i < 20; i += 1) {
      expect(
        pickSceneAd([noShop], { places: STREET, ...free, roll: i / 20 })?.slot,
      ).toBe("billboard");
    }
    const livery: Promo = { ...savanna, kind: "livery" };
    expect(sceneAdChoices([livery], STREET)).toEqual([]);
  });

  it("draws by weight, an ad in two places no likelier than in one", () => {
    const both = ad("both", 5, ["billboard", "shop_board"]);
    const one = ad("one", 5, ["shop_board"]);
    const choices = sceneAdChoices([both, one], STREET);
    const total = (slug: string) =>
      choices
        .filter((c) => c.promo.slug === slug)
        .reduce((sum, c) => sum + c.weight, 0);
    expect(total("both")).toBe(5);
    expect(total("one")).toBe(5);
    const count: Record<string, number> = {};
    const N = 1000;
    for (let i = 0; i < N; i += 1) {
      const pick = pickSceneAd([both, one], {
        places: STREET,
        ...free,
        roll: i / N,
      });
      count[pick!.promo.slug] = (count[pick!.promo.slug] ?? 0) + 1;
    }
    expect(count.both).toBe(500);
    expect(count.one).toBe(500);
    // A heavier ad comes up more often, in proportion.
    const heavy = ad("heavy", 9, ["billboard"]);
    const light = ad("light", 1, ["billboard"]);
    let heavyCount = 0;
    for (let i = 0; i < N; i += 1) {
      const pick = pickSceneAd([heavy, light], {
        places: STREET,
        ...free,
        roll: i / N,
      });
      if (pick?.promo.slug === "heavy") heavyCount += 1;
    }
    expect(heavyCount).toBe(900);
  });
});

describe("visits and counting", () => {
  it("keeps one roll per task while it lives", () => {
    const task = {};
    expect(visitOf(task)).toBe(visitOf(task));
    expect(visitOf({}).id).not.toBe(visitOf(task).id);
  });

  it("counts a showing once per view, place and ad", () => {
    const p = ad("count", 1, ["roof_board"]);
    expect(firstShowing("v1", p, "roof_board")).toBe(true);
    expect(firstShowing("v1", p, "roof_board")).toBe(false);
    expect(firstShowing("v1", p, "board_room_banner")).toBe(true);
    expect(firstShowing("v2", p, "roof_board")).toBe(true);
  });
});
