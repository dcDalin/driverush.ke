/**
 * `/tools/car-thumb?car=<id>`: one board vehicle alone on a clear background,
 * for `scripts/build-car-thumbs.mjs` to photograph. The pictures go beside the
 * names in the board's car menu (board-settings-sheet), so a learner who does
 * not know the word "wagon" can still pick one.
 *
 * Every vehicle is taken from the same place, so the van and the lorry come
 * out bigger than the six cars, as they are on the board.
 *
 * `&school=<id>` paints it in that school's livery with its roof board (or a
 * live exclusive livery's, `promo-<slug>`), and
 * `&heading=&tilt=&dist=` move the camera: the review sheets of the schools'
 * paint are photographed this way too. `&roll` turns the wheels and `&steer`
 * swings the front pair, to check them (`&turned=` and `&lock=` hold them at
 * an angle in degrees, for a still picture); `&simple` draws it as the board's
 * lighter picture does. `&base=<hex>` paints the bodywork that colour (no
 * `#`).
 *
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import { BOARD_CARS, type BoardCarId } from "@workspace/board-core/cars";
import { CAR_COLORS } from "@workspace/board-core/full-board";
import * as React from "react";
import { useSearchParams } from "react-router";

import type { CarView } from "~/components/board/sponsor-car-canvas";
import { useLiveryPreview } from "~/lib/board/livery-preview";
import { sponsorById, useCatalog } from "~/lib/board/school-catalog";
import { promoSponsors } from "~/lib/promos/sponsors";
import { usePromos } from "~/lib/promos/store";

import type { Route } from "./+types/car-thumb";

const SponsorCarCanvas = React.lazy(
  () => import("~/components/board/sponsor-car-canvas"),
);

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Car pictures · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

/** Keep in step with WIDTH and HEIGHT in `scripts/build-car-thumbs.mjs`. */
const WIDTH = 640;
const HEIGHT = 400;

/** From the front and a little to one side, far enough back for the lorry. */
const VIEW: CarView = { heading: 128, tilt: 12, dist: 10 };

export default function CarThumb() {
  const [params] = useSearchParams();
  const wanted = params.get("car");
  const car: BoardCarId =
    BOARD_CARS.find((c) => c.id === wanted)?.id ?? BOARD_CARS[0].id;
  const preview = useLiveryPreview();
  const schools = useCatalog();
  const promos = usePromos();
  // A live exclusive livery too (`&school=promo-gonasi`), as the board
  // wears it.
  const choices = React.useMemo(
    () => [...schools, ...promoSponsors(promos, schools)],
    [schools, promos],
  );
  const school =
    preview.state === "ready"
      ? preview.sponsor
      : sponsorById(params.get("school"), choices);
  const number = (name: string, fallback: number) => {
    const n = Number(params.get(name));
    return params.has(name) && Number.isFinite(n) ? n : fallback;
  };
  const hex = params.get("base");
  const base = hex && /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : null;
  const view: CarView = {
    heading: number("heading", VIEW.heading),
    tilt: number("tilt", VIEW.tilt),
    dist: number("dist", VIEW.dist),
  };

  return (
    <>
      <style>{`html, body { background: transparent !important; margin: 0; }`}</style>
      <div style={{ width: WIDTH, height: HEIGHT }}>
        <React.Suspense fallback={null}>
          <SponsorCarCanvas
            car={car}
            wrapUrl={school?.livery?.cars[car]?.hi ?? null}
            base={school?.livery?.base ?? base ?? CAR_COLORS.player}
            topBoard={school?.topBoard ?? null}
            view={view}
            roll={params.has("roll")}
            steer={params.has("steer")}
            turned={params.has("turned") ? number("turned", 0) : null}
            lock={params.has("lock") ? number("lock", 0) : null}
            simple={params.has("simple")}
            bare
          />
        </React.Suspense>
      </div>
    </>
  );
}
