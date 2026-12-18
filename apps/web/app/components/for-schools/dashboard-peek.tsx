/**
 * A picture of a school's dashboard on `/schools`, drawn with the
 * dashboard's own tiles over an example class: what "Your class this week"
 * says, who to look at first and where the class is stuck. Every name and
 * figure is made up, and the card says so. Its tiles are drawn here, in the
 * look of the dashboard's `StatTile`, so the console's shell (and all it
 * imports) stays out of this public page.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChartIcon, SchoolIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { cn } from "@workspace/ui/lib/utils";

import { PROGRESS_LIMITS } from "~/lib/progress/limits";

const LOOK_AT = [
  {
    name: "Wanjiru K.",
    readiness: 34,
    line: "Stuck on the roundabout for 4 days",
    tone: "bad",
  },
  {
    name: "Brian O.",
    readiness: 58,
    line: "Has not practised since Monday",
    tone: "warn",
  },
  {
    name: "Achieng M.",
    readiness: 91,
    line: "Ready for the test: passed both mock tests",
    tone: "good",
  },
] as const;

const STUCK = [
  { what: "Lane choice at the roundabout", students: 9 },
  { what: "Giving way at a T-junction", students: 6 },
  { what: "Reversing into the parking bay", students: 4 },
] as const;

const BAR = {
  bad: "bg-danger-strong",
  warn: "bg-warning-strong",
  good: "bg-success-strong",
} as const;

export function DashboardPeek({ className }: { className?: string }) {
  return (
    <figure
      className={cn(
        "m-0 grid gap-4 rounded-3xl border border-line bg-paper-2 p-3 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        className,
      )}
      aria-label="An example of a school's dashboard"
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Icon icon={SchoolIcon} size={18} />
          Your class this week
        </span>
        <Badge variant="outline">Example</Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Practised" value="18 of 24" note="3 more than last week" />
        <Tile
          label="Average readiness"
          value="67%"
          note="412 minutes practised this week"
        />
        <Tile
          label="Ready for the test"
          value="7"
          tone="good"
          note={`${PROGRESS_LIMITS.readyReadiness}% readiness or more`}
        />
        <Tile
          label="Need you"
          value="3"
          tone="warn"
          note="1 stuck, 2 not practising"
        />
      </div>

      <div className="grid gap-3 md:grid-cols-[3fr_2fr]">
        <section className="grid content-start gap-3 rounded-3xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="m-0 text-[14px] font-semibold text-ink">
            Look at these first
          </h3>
          <ul className="m-0 grid list-none gap-3 p-0">
            {LOOK_AT.map((s) => (
              <li key={s.name} className="grid gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[14.5px] font-semibold text-ink">
                    {s.name}
                  </span>
                  <span className="text-[13px] text-ink-3 tabular-nums">
                    {s.readiness}% ready
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-paper-3">
                  <div
                    className={cn("h-full rounded-full", BAR[s.tone])}
                    style={{ width: `${s.readiness}%` }}
                  />
                </div>
                <span className="text-[13px] text-ink-3">{s.line}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="grid content-start gap-3 rounded-3xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="m-0 flex items-center gap-2 text-[14px] font-semibold text-ink">
            <Icon icon={ChartIcon} size={15} />
            Where the class is stuck
          </h3>
          <ol className="m-0 grid list-none gap-2.5 p-0">
            {STUCK.map((s) => (
              <li
                key={s.what}
                className="flex items-baseline justify-between gap-3 text-[14px] text-ink-2"
              >
                {s.what}
                <span className="shrink-0 text-[13px] text-ink-3 tabular-nums">
                  {s.students} students
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <figcaption className="px-1 text-[12.5px] text-ink-3">
        An example class: the names and numbers are made up. Yours fill in as
        your learners practise.
      </figcaption>
    </figure>
  );
}

const TONE = {
  neutral: "text-ink",
  good: "text-success-strong",
  warn: "text-warning-strong",
} as const;

/** One number, what it is and what it means: the dashboard's tile. */
function Tile({
  label,
  value,
  note,
  tone = "neutral",
}: {
  label: string;
  value: string;
  note: string;
  tone?: keyof typeof TONE;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5">
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      <span
        className={cn(
          "font-display text-[26px] leading-none font-semibold tracking-tight tabular-nums sm:text-[30px]",
          TONE[tone],
        )}
      >
        {value}
      </span>
      <span className="text-[13px] leading-snug text-ink-2">{note}</span>
    </div>
  );
}
