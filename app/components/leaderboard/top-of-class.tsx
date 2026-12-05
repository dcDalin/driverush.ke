/**
 * The school overview's "Top of the class this week" (owner, 2026-12-03):
 * the school's own board, its first five, streamed with the page (the
 * overview's loader; skeleton rows until it lands, two lines each: the
 * school's people see full names). Only the school's
 * current students who show on the leaderboards are on it; schools are
 * never ranked against each other. A refused read (not the school's to
 * see) shows nothing. The skeleton holds as many rows as the page expects
 * (`rows`: the students who practised this week, at most five), or this
 * visit's last answer (owner, 2026-12-05: nothing moves when it lands).
 */
import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import {
  LeaderboardList,
  LeaderboardSkeleton,
} from "~/components/leaderboard/leaderboard-list";
import type { LeaderboardRow } from "~/database/leaderboards/queries";
import type { Settled } from "~/lib/stream";
import { Seen, useSeen } from "~/lib/ui/seen";

export function TopOfClass({
  top,
  rows: expected,
}: {
  top: Promise<Settled<LeaderboardRow[]>> | Settled<LeaderboardRow[]>;
  /** How many rows to hold while it streams (1 to 5). */
  rows: number;
}) {
  const known = useSeen<LeaderboardRow[]>("top-of-class");
  return (
    <Streamed
      resolve={top}
      error={null}
      fallback={
        known ? (
          <Board rows={known} />
        ) : (
          <Frame>
            <LeaderboardSkeleton
              rows={Math.min(5, Math.max(1, expected))}
              secondLine
              label="Loading the top of the class"
            />
          </Frame>
        )
      }
    >
      {(rows) => (
        <>
          <Seen name="top-of-class" value={rows} />
          <Board rows={rows} />
        </>
      )}
    </Streamed>
  );
}

function Board({ rows }: { rows: LeaderboardRow[] }) {
  return (
    <Frame>
      {rows.length === 0 ? (
        <p className="m-0 px-4 py-5 text-[14px] text-ink-3">
          No points yet this week. They show here as your students pass levels
          and finish lessons.
        </p>
      ) : (
        <LeaderboardList
          rows={rows}
          showSchool={false}
          label="Top of the class this week"
        />
      )}
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <Section
      title="Top of the class this week"
      description="Your students' points this week: every 1% they score on a level or lesson is 10."
    >
      <div className="rounded-3xl border border-line bg-surface p-2 shadow-[0_3px_0_0_var(--color-paper-lip)]">
        {children}
      </div>
    </Section>
  );
}
