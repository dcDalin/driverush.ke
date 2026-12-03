/**
 * How far through the course: a ring with the share played, by block weight
 * as on Gonasi (`weightPercent`), and the counts beside it (lessons
 * finished, and plates earned at road tests).
 */
export function ProgressRing({
  done,
  total,
  percent,
  plates,
  chapters,
}: {
  done: number;
  total: number;
  /** The course played, 0 to 100; without it, the share of lessons done. */
  percent?: number;
  plates: number;
  chapters: number;
}) {
  const share =
    percent !== undefined ? percent / 100 : total > 0 ? done / total : 0;
  const r = 24;
  const around = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3.5">
      <svg
        viewBox="0 0 60 60"
        className="size-[60px] shrink-0 -rotate-90"
        role="img"
        aria-label={`${Math.round(share * 100)}% of the course played`}
      >
        <circle
          cx={30}
          cy={30}
          r={r}
          fill="none"
          strokeWidth={7}
          className="stroke-state-todo"
        />
        {share > 0 ? (
          <circle
            cx={30}
            cy={30}
            r={r}
            fill="none"
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={`${(share * around).toFixed(1)} ${around.toFixed(1)}`}
            className="stroke-kenya-green transition-[stroke-dasharray] duration-700 ease-out"
          />
        ) : null}
        <text
          x={30}
          y={30}
          textAnchor="middle"
          dominantBaseline="central"
          transform="rotate(90 30 30)"
          className="fill-ink font-display text-[15px] font-semibold"
        >
          {Math.round(share * 100)}%
        </text>
      </svg>
      <div className="min-w-0">
        <p className="m-0 text-[15px] leading-tight font-bold text-ink">
          {done} of {total} lessons
        </p>
        <p className="m-0 mt-0.5 text-[13px] leading-tight text-ink-2">
          {plates > 0
            ? `${plates} of ${chapters} plates earned`
            : // Said until the first one: what a plate is.
              `0 of ${chapters} plates. Pass a chapter's road test to earn its plate.`}
        </p>
      </div>
    </div>
  );
}
