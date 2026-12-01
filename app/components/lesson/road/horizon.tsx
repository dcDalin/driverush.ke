/**
 * The horizon above the theory road: sky, a sun (a moon at night), Nairobi's
 * skyline as plain silhouettes, and two lines of hills the road comes over.
 * Drawn in the road's units at the top of its SVG; a few flat shapes, so it
 * costs nothing and stays sharp at any size. Day in the light theme, night
 * in the dark one.
 */
export const HORIZON = 120;

/** Buildings as [x, width, height] from the ground line. */
const FAR: readonly [number, number, number][] = [
  [18, 16, 26],
  [38, 12, 38],
  [54, 18, 22],
  [78, 10, 44],
  [92, 16, 30],
  [236, 14, 34],
  [254, 18, 24],
  [276, 10, 46],
  [290, 16, 28],
  [312, 12, 36],
  [328, 18, 20],
];
const NEAR: readonly [number, number, number][] = [
  [112, 14, 40],
  [150, 12, 52],
  [196, 16, 46],
  [218, 12, 34],
];

export function Horizon() {
  const ground = 98;
  return (
    <g>
      <defs>
        <linearGradient id="road-sky" x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0"
            className="[stop-color:#bfe0ff] dark:[stop-color:#0a1222]"
          />
          <stop
            offset="1"
            className="[stop-color:#eef8ff] dark:[stop-color:#182742]"
          />
        </linearGradient>
      </defs>
      <rect width={360} height={ground + 8} fill="url(#road-sky)" />
      {/* Sun by day, moon by night. */}
      <circle
        cx={298}
        cy={32}
        r={24}
        className="fill-[#ffe9a8]/45 dark:fill-[#dfe7f5]/10"
      />
      <circle
        cx={298}
        cy={32}
        r={13}
        className="fill-[#ffd257] dark:fill-[#e9eef7]"
      />
      {/* Two slow clouds. */}
      <g className="fill-white/90 dark:fill-white/8">
        <path d="M 40 34 a 9 9 0 0 1 17 -3 a 7 7 0 0 1 12 3 a 6 6 0 0 1 -2 11 h -26 a 6 6 0 0 1 -1 -11 z" />
        <path d="M 196 22 a 7 7 0 0 1 13 -2 a 6 6 0 0 1 10 3 a 5 5 0 0 1 -2 9 h -21 a 5 5 0 0 1 0 -10 z" />
      </g>
      {/* The city: a far line, then a nearer one with its two towers. */}
      <g className="fill-[#a9c1dc] dark:fill-[#22324d]">
        {FAR.map(([x, w, h]) => (
          <rect key={x} x={x} y={ground - h} width={w} height={h} rx={1} />
        ))}
      </g>
      <g className="fill-[#86a1c2] dark:fill-[#2b3f60]">
        {NEAR.map(([x, w, h]) => (
          <rect key={x} x={x} y={ground - h} width={w} height={h} rx={1} />
        ))}
        {/* The round tower with its saucer top. */}
        <rect x={170} y={ground - 62} width={11} height={62} />
        <ellipse cx={175.5} cy={ground - 62} rx={10} ry={3.2} />
        <rect x={172} y={ground - 70} width={7} height={8} />
        <ellipse cx={175.5} cy={ground - 70} rx={7} ry={2} />
        {/* The tall stepped one. */}
        <rect x={130} y={ground - 58} width={13} height={58} />
        <rect x={133} y={ground - 66} width={7} height={8} />
        <rect x={136} y={ground - 74} width={1.4} height={8} />
      </g>
      {/* Hills: a far line, and the near one the road comes over. */}
      <path
        d={`M 0 ${ground - 6} C 60 ${ground - 20}, 120 ${ground + 2}, 180 ${ground - 8} S 300 ${ground - 18}, 360 ${ground - 4} V ${ground + 14} H 0 Z`}
        className="fill-[#b7d9a2] dark:fill-[#15301f]"
      />
    </g>
  );
}

/** The near hill, drawn over the road's start so it comes over the crest. */
export function NearHill() {
  const y = 104;
  return (
    <path
      d={`M 0 ${y} C 70 ${y - 12}, 150 ${y + 8}, 230 ${y - 4} S 330 ${y - 8}, 360 ${y + 2} V ${y + 20} C 300 ${y + 14}, 200 ${y + 22}, 120 ${y + 16} S 30 ${y + 20}, 0 ${y + 16} Z`}
      className="fill-[#cfe5ba] dark:fill-[#122619]"
    />
  );
}
