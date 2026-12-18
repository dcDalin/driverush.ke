/**
 * `/tools/livery-still`: one school's saloon on the real 3D Model Town
 * Board, held on the cover's view, for `npm run outreach:shots` to
 * photograph (owner, 2026-12-14: a cold email to a driving school carries
 * a picture of its own car on the board). The school is the address:
 *
 *   ?name=<school>&base=<hex>&paint=<hex>&ink=<hex>
 *   &wrap=<saloon paint url>&top=<roof board url>&edge=<hex>
 *   &banner=<classroom banner url>&poster=<poster url>
 *   &angle=&dist=&height=&aim=&fov= (the camera; `HERO` by default)
 *
 * The paint is made by `scripts/build-sponsor-art.mjs` from a brand file
 * kept outside the repo; the script serves it to this page itself, so no
 * school's art is ever in `public/`. `window.boardReady` turns true once
 * the table is drawn and the camera has settled.
 *
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import * as React from "react";
import { useSearchParams } from "react-router";

import type { CoverView } from "~/components/for-schools/board-peek-scene";
import type { Sponsor } from "~/lib/board/school-catalog";

import type { Route } from "./+types/livery-still";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Livery still · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

/** The board, in the browser only (its 3D code does not load on the server). */
const BoardPeekScene = React.lazy(
  () => import("~/components/for-schools/board-peek-scene"),
);

/** Keep in step with SIZE in `scripts/outreach-shots.ts`. */
const WIDTH = 1080;
const HEIGHT = 1080;
/**
 * The camera for an email (owner, 2026-12-15): close and low on the car's
 * front three-quarters, the car filling a square that reads on a phone.
 */
const HERO: CoverView = {
  angle: 62,
  dist: 6.8,
  height: 2.1,
  aim: 0,
  fov: 34,
};

/** How long the cover's view takes to settle once the board is drawn. */
const SETTLE_MS = 2500;

const hex = (v: string | null, or: string) =>
  v && /^#?[0-9a-f]{6}$/i.test(v) ? (v.startsWith("#") ? v : `#${v}`) : or;

export default function LiveryStill() {
  const [params] = useSearchParams();
  const wrap = params.get("wrap");
  const [mounted, setMounted] = React.useState(false);
  const view = React.useMemo<CoverView>(() => {
    const n = (k: keyof CoverView) => {
      const v = Number(params.get(k));
      return params.has(k) && Number.isFinite(v) ? v : HERO[k];
    };
    return {
      angle: n("angle"),
      dist: n("dist"),
      height: n("height"),
      aim: n("aim"),
      fov: n("fov"),
    };
  }, [params]);
  React.useEffect(() => setMounted(true), []);
  const school = React.useMemo<Sponsor | null>(() => {
    if (!wrap) return null;
    const top = params.get("top");
    const banner = params.get("banner");
    const poster = params.get("poster");
    const paint = hex(params.get("paint"), "#e8212b");
    return {
      id: "outreach",
      school: params.get("name") ?? "Your driving school",
      colors: { paint, ink: hex(params.get("ink"), paint) },
      logo: { full: "", mono: "" },
      livery: {
        base: hex(params.get("base"), "#f7f7f4"),
        cars: { saloon: { hi: wrap, lo: wrap } },
      },
      topBoard: top
        ? {
            src: top,
            width: 1.35,
            height: 0.45,
            cut: 0.04,
            edge: hex(params.get("edge"), paint),
          }
        : undefined,
      // The classroom is theirs too: their banner on the wall, their
      // poster, the stripe rail in their colours.
      room: banner
        ? {
            banner: { hi: banner, lo: banner },
            posters: { logo: poster ?? banner, lessons: poster ?? banner },
            rail: { gold: hex(params.get("edge"), paint), red: paint },
          }
        : undefined,
      thumbs: {},
      live: false,
    };
  }, [params, wrap]);

  if (!school)
    return <p className="p-6">Give the saloon&apos;s paint: ?wrap=</p>;
  return (
    <>
      <style>{`html, body { margin: 0; background: #4f4c47 !important; }`}</style>
      <div style={{ width: WIDTH, height: HEIGHT, position: "relative" }}>
        {mounted ? (
          <React.Suspense fallback={null}>
            <BoardPeekScene
              school={school}
              still
              view={view}
              onDrawn={() => {
                window.setTimeout(() => {
                  (window as Window & { boardReady?: boolean }).boardReady =
                    true;
                }, SETTLE_MS);
              }}
            />
          </React.Suspense>
        ) : null}
      </div>
    </>
  );
}
