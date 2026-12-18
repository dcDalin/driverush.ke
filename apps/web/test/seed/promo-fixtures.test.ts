/**
 * The promotion fixtures the full demo seeds (seed/fixtures/promos/, every
 * folder published live by `seed/src/steps/promos.ts`): each one reads, every
 * picture it names is there, and no more liveries than the database's cap
 * would let go live together. Faras, a premium client (owner, 2026-12-04),
 * is a company's livery on four vehicles with no roof board; Gonasi, the
 * first sponsor (owner, 2026-12-10), on all eight, with none either.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { BOARD_CARS } from "@workspace/board-core/cars";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { LIVERY_CAP } from "~/lib/promos/types";
import { PROMO_WRAP_CARS } from "~/schemas/promos";

import { readPromoFixture } from "../../seed/src/promos";

const ROOT = join(import.meta.dirname, "..", "..");
const PROMOS = join(ROOT, "seed", "fixtures", "promos");

const slugs = readdirSync(PROMOS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
const fixtures = slugs.map((slug) => ({
  slug,
  dir: join(PROMOS, slug),
  fixture: readPromoFixture(join(PROMOS, slug)),
}));

/** Every file a fixture names, relative to its folder. */
function filesOf(f: (typeof fixtures)[number]["fixture"]): string[] {
  const m = f.media;
  return [
    ...(m.wrap ? [m.wrap.hi, m.wrap.lo] : []),
    ...Object.values(m.wraps).flatMap((w) => [w.hi, w.lo]),
    ...(["top_board", "billboard", "shop_board", "logo", "banner"] as const)
      .map((kind) => m[kind]?.file)
      .filter((file): file is string => Boolean(file)),
  ];
}

describe("promotion fixtures", () => {
  it("are the ones the demo seeds, each named by its folder", () => {
    expect(slugs).toEqual([
      "faras",
      "gonasi",
      "heltz-exclusive",
      "precision",
      "savanna-tyres",
    ]);
    for (const { slug, fixture } of fixtures) expect(fixture.slug).toBe(slug);
  });

  it("name only pictures that are there", () => {
    for (const { dir, fixture } of fixtures) {
      for (const file of filesOf(fixture)) {
        expect(existsSync(resolve(dir, file)), `${fixture.slug}: ${file}`).toBe(
          true,
        );
      }
    }
  });

  it("fit under the live livery cap together", () => {
    const liveries = fixtures.filter((f) => f.fixture.kind === "livery");
    expect(liveries.length).toBeLessThanOrEqual(LIVERY_CAP);
    // Each one can go live: a livery needs the saloon's wrap.
    for (const { fixture } of liveries) expect(fixture.media.wrap).toBeTruthy();
  });

  it("wrap only vehicles the board has (the saloon's is `wrap`)", () => {
    const board = BOARD_CARS.map((c) => c.id).filter((id) => id !== "saloon");
    expect([...PROMO_WRAP_CARS].sort()).toEqual([...board].sort());
  });
});

describe("Faras, a premium client", () => {
  const faras = fixtures.find((f) => f.slug === "faras");

  it("is a company's exclusive livery, not a school's", () => {
    expect(faras?.fixture).toMatchObject({
      title: "Faras",
      kind: "livery",
      advertiser: { name: "Faras", kind: "company" },
      useSchoolLivery: false,
      placements: [],
    });
    expect(faras?.fixture.advertiser.school).toBeUndefined();
    expect(faras?.fixture.advertiser.contactEmail).toMatch(/\.test$/);
  });

  it("wraps the saloon, hatchback, SUV and pickup, with no roof board", () => {
    const m = faras?.fixture.media;
    expect(m?.wrap).toBeTruthy();
    expect(Object.keys(m?.wraps ?? {}).sort()).toEqual([
      "hatchback",
      "pickup",
      "suv",
    ]);
    expect(m?.top_board).toBeUndefined();
    expect(m?.logo).toBeTruthy();
  });

  it("has square wraps at 2048 and 1024, as the board's UVs want", async () => {
    const m = faras?.fixture.media;
    const dir = faras?.dir ?? "";
    const wraps = [m?.wrap, ...Object.values(m?.wraps ?? {})];
    expect(wraps).toHaveLength(4);
    for (const wrap of wraps) {
      for (const [file, size] of [
        [wrap?.hi, 2048],
        [wrap?.lo, 1024],
      ] as const) {
        const meta = await sharp(resolve(dir, file ?? "")).metadata();
        expect([meta.width, meta.height], file).toEqual([size, size]);
      }
    }
  });

  it("is drawn by a promo brand file that makes no roof board", () => {
    const brand = JSON.parse(
      readFileSync(join(ROOT, "scripts/sponsor-art/faras.json"), "utf8"),
    ) as { promo?: boolean; cars?: string[] };
    expect(brand.promo).toBe(true);
    expect(brand.cars?.sort()).toEqual([
      "hatchback",
      "pickup",
      "saloon",
      "suv",
    ]);
    const design = readFileSync(
      join(ROOT, "scripts/sponsor-art/faras/design.mjs"),
      "utf8",
    );
    expect(design).not.toMatch(/export (function topBoard|const TOP_BOARD)/);
    expect(existsSync(join(PROMOS, "faras", "topboard.webp"))).toBe(false);
  });
});

describe("Gonasi, the first sponsor", () => {
  const gonasi = fixtures.find((f) => f.slug === "gonasi");

  it("is a company's exclusive livery, not a school's", () => {
    expect(gonasi?.fixture).toMatchObject({
      title: "Gonasi",
      kind: "livery",
      advertiser: { name: "Gonasi", kind: "company" },
      useSchoolLivery: false,
      placements: [],
    });
    expect(gonasi?.fixture.advertiser.school).toBeUndefined();
  });

  it("wraps every board vehicle, square at 2048 and 1024, with no roof board", async () => {
    const m = gonasi?.fixture.media;
    const dir = gonasi?.dir ?? "";
    expect(Object.keys(m?.wraps ?? {}).sort()).toEqual(
      [...PROMO_WRAP_CARS].sort(),
    );
    expect(m?.top_board).toBeUndefined();
    expect(m?.logo).toBeTruthy();
    for (const wrap of [m?.wrap, ...Object.values(m?.wraps ?? {})]) {
      for (const [file, size] of [
        [wrap?.hi, 2048],
        [wrap?.lo, 1024],
      ] as const) {
        const meta = await sharp(resolve(dir, file ?? "")).metadata();
        expect([meta.width, meta.height], file).toEqual([size, size]);
      }
    }
    expect(existsSync(join(PROMOS, "gonasi", "topboard.webp"))).toBe(false);
  });
});

describe("Precision Automotive, the first paid promotion", () => {
  const precision = fixtures.find((f) => f.slug === "precision");

  it("is a company's exclusive livery on a white body", () => {
    expect(precision?.fixture).toMatchObject({
      title: "Precision Automotive",
      kind: "livery",
      advertiser: { name: "Precision Automotive", kind: "company" },
      useSchoolLivery: false,
      placements: [],
    });
    expect(precision?.fixture.advertiser.school).toBeUndefined();
    expect(precision?.fixture.advertiser.contactEmail).toMatch(/\.test$/);
    // Owner, 2026-12-12: no black vehicles.
    expect(precision?.fixture.colours.paint.toLowerCase()).toBe("#f7f7f4");
  });

  it("wraps every board vehicle, square at 2048 and 1024, with no roof board", async () => {
    const m = precision?.fixture.media;
    const dir = precision?.dir ?? "";
    expect(Object.keys(m?.wraps ?? {}).sort()).toEqual(
      [...PROMO_WRAP_CARS].sort(),
    );
    expect(m?.top_board).toBeUndefined();
    expect(m?.logo).toBeTruthy();
    for (const wrap of [m?.wrap, ...Object.values(m?.wraps ?? {})]) {
      for (const [file, size] of [
        [wrap?.hi, 2048],
        [wrap?.lo, 1024],
      ] as const) {
        const meta = await sharp(resolve(dir, file ?? "")).metadata();
        expect([meta.width, meta.height], file).toEqual([size, size]);
      }
    }
    expect(existsSync(join(PROMOS, "precision", "topboard.webp"))).toBe(false);
  });
});
