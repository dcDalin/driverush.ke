import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import crops from "~/data/road-sign-crops.json";
import { SIGN_DETAILS } from "~/data/road-sign-details";
import pelicanJson from "~/data/road-signs-pelican.json";
import {
  type FocusRegion,
  type ImageFocusData,
  type RegionBox,
  ROAD_SIGNS_IMAGE_SIZE,
  ROAD_SIGNS_IMAGE_SRC,
} from "~/lib/image-focus";
import { SIGN_PAGES } from "~/lib/road-sign-pages";

const board = pelicanJson as ImageFocusData;
const regions: FocusRegion[] = board.regions;
const CROPS = crops as Record<string, RegionBox>;
const EPS = 0.01;

/** `outer` holds `inner`, both in percentages of the sheet. */
function holds(outer: RegionBox, inner: RegionBox): boolean {
  return (
    inner.x >= outer.x - EPS &&
    inner.y >= outer.y - EPS &&
    inner.x + inner.width <= outer.x + outer.width + EPS &&
    inner.y + inner.height <= outer.y + outer.height + EPS
  );
}

describe("the Pelican sheet", () => {
  it("is the merged chart, with the size the thumbnails assume", () => {
    expect(board.imageSrc).toBe(ROAD_SIGNS_IMAGE_SRC);
    expect(board.imageWidth).toBe(ROAD_SIGNS_IMAGE_SIZE.width);
    expect(board.imageHeight).toBe(ROAD_SIGNS_IMAGE_SIZE.height);
    expect(existsSync(join("public", board.imageSrc))).toBe(true);
  });

  it("has unique ids, codes and page addresses", () => {
    const unique = (xs: unknown[]) => new Set(xs).size === xs.length;
    expect(unique(regions.map((r) => r.id))).toBe(true);
    expect(unique(regions.map((r) => r.code))).toBe(true);
    expect(unique(SIGN_PAGES.map((s) => s.slug))).toBe(true);
    expect(regions.map((r) => r.index)).toEqual(regions.map((_, i) => i));
  });

  it("puts every sign on one of its charts, inside it", () => {
    const charts = new Map((board.charts ?? []).map((c) => [c.id, c]));
    expect(charts.size).toBe(2);
    for (const region of regions) {
      const chart = charts.get(region.chart ?? "");
      expect(chart, region.code).toBeDefined();
      expect(holds(chart!, region), region.code).toBe(true);
    }
  });

  it("gives every sign a crop inside its region, a page text and a voice", () => {
    for (const region of regions) {
      const code = region.code ?? "";
      const crop = CROPS[code];
      expect(crop, code).toBeDefined();
      expect(holds(region, crop!), code).toBe(true);
      expect(SIGN_DETAILS[code], code).toBeTruthy();
      expect(region.note, code).toBeTruthy();
      const audio = (region.audioSrc ?? "").split("?")[0]!;
      expect(existsSync(join("public", audio)), audio).toBe(true);
    }
  });

  it("keeps crops and page texts to the chart's signs", () => {
    const codes = new Set(regions.map((r) => r.code));
    expect(Object.keys(CROPS).filter((c) => !codes.has(c))).toEqual([]);
    expect(Object.keys(SIGN_DETAILS).filter((c) => !codes.has(c))).toEqual([]);
  });
});
