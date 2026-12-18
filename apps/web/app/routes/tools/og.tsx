/**
 * `/tools/og` — the OG card studio.
 *
 * Renders every social card at exactly 1200×630 using the app's own fonts,
 * colours and artwork, so the previews look like the product instead of like a
 * template. `scripts/build-og-images.mjs` drives headless Chrome over
 * `?card=<id>` (which renders that one card alone, no chrome) and writes the
 * PNGs into `public/og/`.
 *
 * Why capture instead of generating at runtime: a served image needs a
 * renderer in production (satori/resvg or a browser), which is a dependency, a
 * cold start and a CPU bill on every crawler hit. These cards change when we
 * redesign them, not per request, so a committed PNG is the honest shape. The
 * trade-off is that a card can't print a per-share score; the headline does.
 *
 * Internal: noindex, excluded from the sitemap, and `/tools/*` events are
 * dropped before they reach PostHog.
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useSearchParams } from "react-router";

import type { CoverTweaks } from "~/components/board/board-cover-scene";
import { BoardQuestionsPrint } from "~/components/board/board-questions-print";
import { Sign3DViewer } from "~/components/brand/sign-3d-viewer";
import { SignImage } from "~/components/brand/sign-image";
import pelican from "~/data/road-signs-pelican.json";
import { BOARD_STILL_2X } from "~/lib/board/poster";
import { holdPlain } from "~/lib/board/sponsor-visit";
import { regionSpriteStyle } from "~/lib/image-focus";
import {
  OG_CARDS,
  OG_HEIGHT,
  OG_TILES,
  OG_WIDTH,
  type OgCardId,
  type OgTile,
} from "~/lib/og-cards";
import { SIGN_IMAGE_SIZE, signPageBySlug } from "~/lib/road-sign-pages";
import { SIGN_COUNT } from "~/lib/road-signs";
import { SIGN_BRAND } from "~/lib/sign-credits";
import { signCrop } from "~/lib/sign-crops";
import { STILLS } from "~/lib/stills";

const BoardCoverScene = React.lazy(
  () => import("~/components/board/board-cover-scene"),
);

import type { Route } from "./+types/og";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "OG cards · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

type Region = {
  id: string;
  name: string;
  code: string;
  category: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const REGIONS = pelican.regions as Region[];
const SHEET = pelican.imageSrc as string;

function region(code: string): Region | undefined {
  return REGIONS.find((r) => r.code === code);
}

/**
 * The same sprite maths the trainers use, on the sign's tight crop so the code
 * key and neighbouring signs stay out of frame.
 */
function crop(r: Region, pad = 0): React.CSSProperties {
  return regionSpriteStyle(signCrop(r), SHEET, pad);
}

/**
 * Fixed-size stage. Screenshots are taken at exactly these dimensions (at
 * twice the pixels, then shrunk: `scripts/build-og-images.mjs`).
 *
 * Every card keeps what it says and its main picture inside the middle
 * square (`SAFE`), so it reads whole where a preview is wide (Facebook, X,
 * LinkedIn, a large WhatsApp preview) and where it is cut to a square (a
 * small WhatsApp or iMessage preview, a Telegram thumb). The sides are for
 * pictures that can be lost.
 */
const SAFE = OG_HEIGHT;

function Card({
  id,
  className,
  children,
}: {
  id: OgCardId;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-og-card={id}
      style={{ width: OG_WIDTH, height: OG_HEIGHT }}
      className={cn(
        "relative shrink-0 overflow-hidden bg-paper font-sans text-ink",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The mark and the name, centred at the top. `paper` sits on a picture. */
function Wordmark({ tone = "ink" }: { tone?: "ink" | "paper" }) {
  return (
    <div className="absolute inset-x-0 top-11 flex justify-center">
      <span
        className={cn(
          "inline-flex items-center gap-3 font-display text-[30px] font-extrabold tracking-tight",
          tone === "paper" ? "text-white" : "text-ink",
        )}
      >
        <img
          src={tone === "paper" ? "/logo-dark.svg" : "/logo.svg"}
          alt=""
          width={70}
          height={38}
          className="block h-[38px] w-auto"
        />
        <span>
          DriveRush<span className="text-rush">.ke</span>
        </span>
      </span>
    </div>
  );
}

/**
 * The card's headline: the site's serif, the key phrase italic in rush, as
 * every page's `PageHero` says it. Centred and never wider than the square.
 */
function Headline({
  children,
  top = 112,
  size = 76,
  className,
}: {
  children: React.ReactNode;
  top?: number;
  size?: number;
  className?: string;
}) {
  return (
    <h1
      style={{ top, fontSize: size, maxWidth: SAFE - 40 }}
      className={cn(
        "absolute inset-x-0 m-0 mx-auto text-center font-headline leading-[1] font-normal tracking-tight text-balance",
        "[&_em]:text-rush [&_em]:italic",
        className,
      )}
    >
      {children}
    </h1>
  );
}

function Lede({ children, top }: { children: React.ReactNode; top: number }) {
  return (
    <p
      style={{ top, maxWidth: SAFE - 40 }}
      className="absolute inset-x-0 m-0 mx-auto text-center text-[23px] leading-snug text-ink-3"
    >
      {children}
    </p>
  );
}

/** A tile on the paper lip, as the site's raised cards are. */
const TILE =
  "absolute overflow-hidden rounded-[28px] border-2 border-line bg-surface shadow-[0_6px_0_var(--paper-lip)]";

/** A sign off the chart, in a tile. */
function SignTile({
  code,
  tile,
  className,
}: {
  code: string;
  tile: OgTile;
  className?: string;
}) {
  const r = region(code);
  if (!r) return null;
  return (
    <span
      className={cn(TILE, className)}
      style={{ left: tile.x, top: tile.y, width: tile.w, height: tile.h }}
    >
      <span className="absolute inset-[11%]" style={crop(r)} />
    </span>
  );
}

// ---- the cards ------------------------------------------------------------

/** The signs in the Pelican card's three tiles (`OG_TILES.pelican`). */
const PELICAN_SIGNS = ["R.1", "P.1", "M.1"];
/** Smaller signs at its sides, outside the square. */
const PELICAN_SIDES = [
  { code: "W.1", x: 64, y: 236 },
  { code: "W.7", x: 104, y: 410 },
  { code: "P.11", x: 996, y: 236 },
  { code: "M.5", x: 956, y: 410 },
];
/** The models in the 3D card's tiles (`OG_TILES.signs3d`). */
const SIGNS_3D = ["W_1", "P_1", "R_1"];
/**
 * The road-signs card's wall, three rows of eight, the last cut by the
 * card's edge (there are more). Hand-picked across the classes, blue
 * information squares among them: the first ones on the chart are all red
 * triangles.
 */
const ROAD_SIGNS_WALL = [
  "W.5",
  "P.3",
  "M.2",
  "R.1",
  "1.31",
  "P.1",
  "M.1",
  "P.4",
  "M.10",
  "W.20",
  "1.28",
  "R.2",
  "W.1",
  "1.48",
  "M.5",
  "P.10",
  "M.3",
  "1.41",
  "W.9",
  "P.2",
  "1.30",
  "M.8",
  "P.20",
  "M.4",
];

/**
 * The site's card, for every page without its own: the three courses as
 * they really look, the board in the middle (board first). The signs are
 * the trainer's own 3D models (owner, 2026-12-05: "that realism"), theory
 * one of its lessons' 3D street scenes (the theory still, `lib/stills.ts`).
 */
/** Stop, give way, a speed limit: the three a learner meets first. */
const DEFAULT_SIGNS = ["R_1", "R_2", "P_25"];

function DefaultCard() {
  const tile = { top: 330, width: 340, height: 250 };
  return (
    <Card id="default">
      <Wordmark />
      <Headline>
        NTSA test practice. <em>Learn it by doing.</em>
      </Headline>
      <span className={cn(TILE, "flex px-1")} style={{ left: 52, ...tile }}>
        <Roadside width={tile.width} height={tile.height} />
        {DEFAULT_SIGNS.map((m, i) => (
          <Sign3DViewer
            key={m}
            modelSrc={`/assets/road-signs/models/${m}.glb`}
            yaw={i === 1 ? 0 : i === 0 ? -22 : 22}
            pitch={-3}
            zoom={0.86}
            autoRotate={false}
            interactive={false}
            backdrop={false}
            className="relative h-full min-w-0 flex-1"
          />
        ))}
      </span>
      <span className={TILE} style={{ left: 430, ...tile }}>
        <img
          src={BOARD_STILL_2X}
          alt=""
          className="size-full object-cover object-[62%_60%]"
        />
      </span>
      <span className={TILE} style={{ left: 808, ...tile }}>
        <img
          src={STILLS.theory.src2x}
          alt=""
          // the taxi coming up to the crossing, the man about to cross
          className="size-full object-cover object-[28%_50%]"
        />
      </span>
    </Card>
  );
}

/**
 * The board's card: the game's own table, full bleed, with the headline on
 * the classroom wall above it.
 */
function BoardCard() {
  return (
    <Card id="board">
      {/* Set low, the car still whole, so the words sit above the road. */}
      <img
        src={BOARD_STILL_2X}
        alt=""
        className="absolute inset-x-0 top-[80px] h-full w-full object-cover"
      />
      {/* The wall fades to paper, so the words sit on a calm ground. */}
      <span className="absolute inset-x-0 top-0 h-[350px] bg-linear-to-b from-paper from-65% to-transparent" />
      <Wordmark />
      <Headline>
        Model Town Board. <em>Drive it yourself.</em>
      </Headline>
    </Card>
  );
}

function PelicanCard() {
  return (
    <Card id="pelican" className="bg-paper-2">
      <Wordmark />
      <Headline size={64}>
        Name the sign <em>before the answer shows.</em>
      </Headline>
      {OG_TILES.pelican.map((tile, i) => (
        <SignTile key={tile.x} code={PELICAN_SIGNS[i]!} tile={tile} />
      ))}
      {/* More of the chart at the sides, for a wide preview. */}
      {PELICAN_SIDES.map(({ code, x, y }) => (
        <SignTile key={code} code={code} tile={{ x, y, w: 140, h: 140 }} />
      ))}
    </Card>
  );
}

/**
 * Where the 3D signs stand: a Kenyan roadside on a clear day. A deep sky
 * with soft clouds, hazy hills and acacias on the horizon, dry grass where
 * the posts go in. Drawn once across `width`; a tile shows its own part
 * (`left`), so the trainer card's three tiles look onto one landscape.
 */
function Roadside({
  width,
  height,
  left = 0,
}: {
  width: number;
  height: number;
  left?: number;
}) {
  const horizon = height * 0.72;
  const acacias = [0.08, 0.27, 0.46, 0.63, 0.81, 0.95];
  return (
    <svg
      aria-hidden
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="absolute top-0"
      style={{ left: -left }}
    >
      <defs>
        <linearGradient id="rs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a6fc4" />
          <stop offset="0.5" stopColor="#5b9be0" />
          <stop offset="1" stopColor="#cfe3f4" />
        </linearGradient>
        <linearGradient id="rs-grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9b06a" />
          <stop offset="0.35" stopColor="#9a9a4e" />
          <stop offset="1" stopColor="#6f7a34" />
        </linearGradient>
        <filter id="rs-soft" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="rs-haze">
          <feGaussianBlur stdDeviation="1.5" />
        </filter>
      </defs>
      <rect width={width} height={horizon + 2} fill="url(#rs-sky)" />
      {/* clouds */}
      <g fill="#ffffff" filter="url(#rs-soft)" opacity="0.85">
        {[
          [0.1, 0.16, 70, 16],
          [0.2, 0.13, 46, 12],
          [0.44, 0.24, 80, 14],
          [0.62, 0.1, 60, 13],
          [0.74, 0.3, 54, 10],
          [0.9, 0.18, 74, 15],
        ].map(([x, y, rx, ry]) => (
          <ellipse
            key={`${x}`}
            cx={x! * width}
            cy={y! * height}
            rx={rx}
            ry={ry}
          />
        ))}
      </g>
      {/* far hills, hazy */}
      <path
        d={`M0 ${horizon} C ${width * 0.12} ${horizon - 34}, ${width * 0.24} ${horizon - 20}, ${width * 0.36} ${horizon - 26} S ${width * 0.6} ${horizon - 44}, ${width * 0.74} ${horizon - 22} S ${width * 0.92} ${horizon - 30}, ${width} ${horizon - 18} L ${width} ${horizon + 2} L 0 ${horizon + 2} Z`}
        fill="#8aa6b8"
        opacity="0.75"
        filter="url(#rs-haze)"
      />
      <path
        d={`M0 ${horizon} C ${width * 0.2} ${horizon - 12}, ${width * 0.45} ${horizon - 6}, ${width * 0.6} ${horizon - 14} S ${width * 0.85} ${horizon - 4}, ${width} ${horizon - 10} L ${width} ${horizon + 2} L 0 ${horizon + 2} Z`}
        fill="#7d9474"
        opacity="0.9"
      />
      {/* acacias on the horizon: a flat crown on a thin forked trunk */}
      <g fill="#46552e">
        {acacias.map((x, i) => {
          const cx = x * width;
          const k = 0.7 + (i % 3) * 0.2;
          return (
            <g
              key={x}
              transform={`translate(${cx} ${horizon - 1}) scale(${k})`}
            >
              <path d="M-1 0 L-1.2 -14 L-5 -20 L-4 -21 L-0.5 -16 L0.5 -22 L1.5 -22 L1 -14 L1 0 Z" />
              <ellipse cx="-1" cy="-23" rx="15" ry="3.6" />
              <ellipse cx="3" cy="-25" rx="9" ry="2.6" />
            </g>
          );
        })}
      </g>
      {/* dry grass to the foot of the posts */}
      <rect
        y={horizon}
        width={width}
        height={height - horizon}
        fill="url(#rs-grass)"
      />
      <rect
        y={horizon}
        width={width}
        height="1.5"
        fill="#d8cf94"
        opacity="0.6"
      />
    </svg>
  );
}

/**
 * The one card that needs a live renderer: it mounts the real GLB viewer, so
 * the preview shows the actual models the trainer uses. Headless Chrome runs
 * this through SwiftShader, which is why the capture script allows a generous
 * settle time before shooting.
 */
function Signs3DCard() {
  return (
    <Card id="signs3d">
      <Wordmark />
      <Headline>
        Kenya road signs, <em>in 3D.</em>
      </Headline>
      <Lede top={204}>Spin each one, then name it.</Lede>
      {OG_TILES.signs3d.map((tile, i) => (
        <div
          key={i}
          className={TILE}
          style={{ left: tile.x, top: tile.y, width: tile.w, height: tile.h }}
        >
          {/* One landscape behind all three, seen through each tile. */}
          <Roadside width={OG_WIDTH} height={tile.h} left={tile.x} />
          <Sign3DViewer
            modelSrc={`/assets/road-signs/models/${SIGNS_3D[i]}.glb`}
            // Degrees. Turning the outer two shows these are real models
            // on posts rather than flat art.
            yaw={i === 1 ? 0 : i === 0 ? -26 : 26}
            pitch={-3}
            zoom={0.8}
            autoRotate={false}
            interactive={false}
            backdrop={false}
            className="relative size-full"
          />
        </div>
      ))}
    </Card>
  );
}

function RoadSignsCard() {
  return (
    <Card id="road-signs">
      <Wordmark />
      {/* 64, not 76: "All 145." no longer fits the safe square on one line. */}
      <Headline size={64}>
        Kenya road signs. <em>{`All ${REGIONS.length}.`}</em>
      </Headline>
      <Lede top={204}>On the Pelican chart, each with what it means.</Lede>
      {ROAD_SIGNS_WALL.map((code, i) => {
        const col = i % 8;
        const row = Math.floor(i / 8);
        return (
          <SignTile
            key={code}
            code={code}
            tile={{ x: 52 + col * 140, y: 264 + row * 140, w: 116, h: 116 }}
          />
        );
      })}
    </Card>
  );
}

/** How the site's plain still is framed (`/tools/og?card=board-3d`). */
const SITE_STILL: CoverTweaks = { aim: 0.15, height: 2.2, angle: 55 };

/**
 * Not a social card either: the picture of the board game, shown wherever
 * there is a way into it (`board-thumb.tsx`, `course-cover.tsx`), and inside
 * the board's social card above: the cover scene (`board-cover-scene.tsx`)
 * with plain cars (`lib/board/poster.ts`), the same for every school.
 *
 * Every number of the framing can be tried from the address: `x`, `z`,
 * `span`, `at` (degrees round the ring), `carx`, `carz`, `carh`, `steer`,
 * `seat`, and for the cover `ang`, `dist`, `h`, `aim`, `fov`; `shot=ring` is
 * the old view from above. `scale` sets the pixels per CSS pixel.
 */
function Board3D() {
  const [params] = useSearchParams();
  const num = (key: string) => {
    const raw = Number(params.get(key));
    return params.get(key) !== null && Number.isFinite(raw) ? raw : undefined;
  };
  const asked = Object.fromEntries(
    Object.entries({
      x: num("x"),
      z: num("z"),
      span: num("span"),
      bearing: num("at"),
      carX: num("carx"),
      carZ: num("carz"),
      carHeading: num("carh"),
      steer: num("steer"),
      seat: params.get("seat") ?? undefined,
      shot: params.get("shot") === "ring" ? "ring" : undefined,
      angle: num("ang"),
      dist: num("dist"),
      height: num("h"),
      aim: num("aim"),
      fov: num("fov"),
    }).filter(([, v]) => v !== undefined),
  ) as CoverTweaks;
  // Framed on the car, the island behind it and the wall above for a
  // card's words.
  const tweaks = { ...SITE_STILL, ...asked };
  // Plain cars: no school's paint, whatever the turns would pick.
  React.useEffect(() => holdPlain(), []);
  return (
    <React.Suspense fallback={null}>
      <BoardCoverScene tweaks={tweaks} pixelRatio={num("scale")} />
    </React.Suspense>
  );
}

/**
 * Not a social card: the signs course's picture (`course-cover.tsx`), as
 * the board has its still (owner, 2026-12-05: "the 3d signs here as a
 * thumbnail"). The trainer's own models of stop, give way and a speed
 * limit, on the roadside, the outer two turned so they read as real signs
 * on posts. Saved as `public/og/signs-3d*.webp` with its blur.
 */
function Signs3D() {
  return (
    <div
      style={{ width: OG_WIDTH, height: OG_HEIGHT }}
      className="relative overflow-hidden"
    >
      <Roadside width={OG_WIDTH} height={OG_HEIGHT} />
      {DEFAULT_SIGNS.map((m, i) => (
        <div
          key={m}
          className="absolute top-0"
          style={{ left: 90 + i * 340, width: 340, height: OG_HEIGHT }}
        >
          <Sign3DViewer
            modelSrc={`/assets/road-signs/models/${m}.glb`}
            yaw={i === 1 ? 0 : i === 0 ? -24 : 24}
            pitch={-3}
            zoom={0.92}
            autoRotate={false}
            interactive={false}
            backdrop={false}
            className="relative size-full"
          />
        </div>
      ))}
    </div>
  );
}

/** The two charts as drawn, one to a printed page (the trainers use them merged). */
const PRINT_CHARTS = [
  {
    src: "/assets/road-signs/road-signs.v2.svg",
    title: "Warning and regulatory signs",
  },
  {
    src: "/assets/road-signs/road-signs-2.v1.svg",
    title: "Information signs",
  },
];

/**
 * The road signs chart as pages to print. The chart is our own artwork; the
 * Pelican Signs logo is used with their permission, credited the agreed way
 * (`lib/sign-credits.ts`), never as a partner and never as the chart's author.
 */
function PrintableChart() {
  return (
    <div className="bg-white p-0 font-sans text-[#0e1014]">
      <style>{`@page { size: A4 landscape; margin: 8mm; } html, body { background: #fff; }`}</style>
      {PRINT_CHARTS.map((chart, i) => (
        <section
          key={chart.src}
          className="flex h-[190mm] break-inside-avoid flex-col"
          style={i > 0 ? { breakBefore: "page" } : undefined}
        >
          <div className="flex items-end justify-between gap-6 border-b-2 border-[#0e1014] pb-2">
            <div>
              <h1 className="m-0 font-display text-[22px] leading-none font-extrabold tracking-tight uppercase">
                Kenya road signs chart
                <span className="ml-2 text-[14px] font-bold">
                  {i + 1} of {PRINT_CHARTS.length}: {chart.title}
                </span>
              </h1>
              <p className="m-0 mt-1 text-[11px]">
                {SIGN_COUNT} signs with their meanings at
                driverush.ke/road-signs
              </p>
            </div>
            <div className="flex items-center gap-2 text-[9px] tracking-widest uppercase">
              Featuring
              <img
                src={SIGN_BRAND.logo}
                alt={SIGN_BRAND.name}
                className="h-7 w-auto border border-[#0e1014]"
              />
            </div>
          </div>
          <img
            src={chart.src}
            alt={`Kenya road signs chart, ${chart.title.toLowerCase()}`}
            className="mx-auto mt-2 block min-h-0 w-auto max-w-full flex-1 object-contain"
          />
          <p className="m-0 mt-1 text-[8px] text-[#5b6068]">
            Free from DriveRush (driverush.ke). Not affiliated with the NTSA.
            Practise the signs free at driverush.ke/road-signs.
          </p>
        </section>
      ))}
    </div>
  );
}

const RENDERERS: Record<
  OgCardId | "board-3d" | "signs-3d",
  () => React.JSX.Element
> = {
  "board-3d": Board3D,
  "signs-3d": Signs3D,
  default: DefaultCard,
  board: BoardCard,
  pelican: PelicanCard,
  signs3d: Signs3DCard,
  "road-signs": RoadSignsCard,
};

export default function OgStudio() {
  const [params] = useSearchParams();
  const requested = params.get("card") as keyof typeof RENDERERS | null;

  // The printable chart: two A4 pages, landscape, for
  // `scripts/build-sign-images.mjs` to print to `public/downloads/`.
  if (params.get("print") === "chart") return <PrintableChart />;
  // Every board question, on A4 pages, for `scripts/build-board-pdf.mjs`.
  if (params.get("print") === "board-questions") {
    return <BoardQuestionsPrint />;
  }

  // One sign on its own, at `SIGN_IMAGE_SIZE` square, for
  // `scripts/build-sign-images.mjs` to capture into a file per sign page.
  const signSlug = params.get("sign");
  const signPage = signSlug ? signPageBySlug(signSlug) : undefined;
  if (signPage) {
    return (
      <div
        className="fixed top-0 left-0 m-0 bg-white p-0"
        style={{ width: SIGN_IMAGE_SIZE, height: SIGN_IMAGE_SIZE }}
      >
        <SignImage sign={signPage} className="size-full" />
      </div>
    );
  }

  // Single-card mode: nothing but the card at its exact pixel size, pinned to
  // the top-left so a 1200×630 viewport screenshot is the card and only the
  // card.
  if (requested && RENDERERS[requested]) {
    const Only = RENDERERS[requested];
    return (
      <div className="fixed top-0 left-0 m-0 overflow-hidden bg-paper p-0">
        <Only />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1300px] px-6 py-10">
      <header className="mb-8">
        <h1 className="m-0 font-display text-4xl font-extrabold tracking-tight uppercase">
          OG cards
        </h1>
        <p className="mt-3 max-w-2xl font-serif text-[17px] leading-snug text-ink-2">
          What a shared DriveRush link looks like in WhatsApp, X and Facebook.
          Edit these in <code>app/routes/tools/og.tsx</code>, then capture them
          with <code>npm run build:og</code> (needs <code>npm run dev</code>{" "}
          running). Cards are shown at half size here; capture is 1200×630.
        </p>
      </header>

      <div className="grid gap-10">
        {OG_CARDS.map((card) => {
          const Render = RENDERERS[card.id];
          return (
            <section key={card.id}>
              <div className="mb-3 flex flex-wrap items-baseline gap-3">
                <h2 className="m-0 font-display text-lg font-extrabold tracking-wide uppercase">
                  {card.id}
                </h2>
                <span className="font-mono text-[11px] tracking-widest text-ink-3 uppercase">
                  /og/{card.id}.png
                </span>
                <span className="text-[13px] text-ink-2">{card.blurb}</span>
              </div>
              {/* Half-scale preview: the card renders at full pixel size and
                  is scaled down, so what you see is what gets captured. */}
              <div
                className="overflow-hidden border-2 border-ink"
                style={{ width: OG_WIDTH / 2, height: OG_HEIGHT / 2 }}
              >
                <div
                  style={{
                    transform: "scale(0.5)",
                    transformOrigin: "top left",
                  }}
                >
                  <Render />
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
