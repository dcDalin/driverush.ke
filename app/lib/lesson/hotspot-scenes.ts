/**
 * The pictures a `<Hotspot>` block can ask about, as plain data: each
 * scene's size, what it shows (for a screen reader) and the places in it
 * that can be tapped. The 3D streets are in
 * `app/components/lesson/world3d/hotspot-3d.tsx`, under the same names;
 * `npm run lessons:check` fails on a lesson naming a scene or a spot that is
 * not here.
 *
 * A spot is a box in the scene's own units. Kenya drives on the left: a car
 * heading right is in the far lane, one heading left in the near one.
 */
export type Spot = {
  x: number;
  y: number;
  w: number;
  h: number;
  /**
   * Which way your car faces standing there (degrees, 0 heads right), for
   * a block that puts your car in the place (`<Hotspot drag>`). Left out,
   * the way it faces at the start.
   */
  facing?: number;
};

export type HotspotScene = {
  width: number;
  height: number;
  /** What the picture shows, in words. */
  label: string;
  spots: Record<string, Spot>;
};

export const HOTSPOT_SCENES = {
  /**
   * A street with a shop: a yellow kerb edging the grass outside it, then a
   * pedestrian crossing, then a parking bay at the kerb.
   */
  "shop-street": {
    width: 400,
    height: 230,
    label:
      "A two-way street from above. On the far side is a shop behind a strip of grass with a yellow kerb. Further along are a pedestrian crossing and a parking bay.",
    spots: {
      // The whole grass strip on the pavement (drawn 60 to 202, 58 to 89),
      // and under it the far lane along the yellow kerb, edge to edge:
      // neither covers the other.
      verge: { x: 62, y: 56, w: 138, h: 35 },
      kerb: { x: 62, y: 94, w: 138, h: 41 },
      // The stripes, kerb to kerb, and the painted bay.
      crossing: { x: 216, y: 92, w: 44, h: 90 },
      bay: { x: 296, y: 60, w: 88, h: 32 },
    },
  },
  /**
   * A two-way road, and a car about to join it heading left: its lane is the
   * lower one.
   */
  "keep-left": {
    width: 400,
    height: 250,
    label:
      "A two-way road from above with a broken yellow line down the middle. A car waits at a petrol station's exit below the road, about to turn towards the town, which is to the left of the picture.",
    spots: {
      // The two lanes (40 to 110, 110 to 180), split by a band on the
      // centre line.
      // Your car, put in one, heads towards town (left).
      far: { x: 60, y: 44, w: 200, h: 52, facing: 180 },
      middle: { x: 60, y: 97, w: 200, h: 26, facing: 180 },
      near: { x: 60, y: 124, w: 200, h: 52, facing: 180 },
    },
  },
  /**
   * Your car coming up to a pedestrian crossing, with the traffic ahead
   * stopped just past it.
   */
  "crossing-queue": {
    width: 400,
    height: 170,
    label:
      "A two-way road from above with a pedestrian crossing. Past the crossing a queue of traffic has stopped. Your car is coming up to the crossing.",
    spots: {
      before: { x: 160, y: 42, w: 60, h: 40 },
      on: { x: 232, y: 42, w: 40, h: 41 },
      beside: { x: 286, y: 88, w: 96, h: 40 },
    },
  },
} as const satisfies Record<string, HotspotScene>;

export type HotspotSceneName = keyof typeof HOTSPOT_SCENES;

export function hotspotScene(name: string): HotspotScene | undefined {
  return Object.hasOwn(HOTSPOT_SCENES, name)
    ? HOTSPOT_SCENES[name as HotspotSceneName]
    : undefined;
}
