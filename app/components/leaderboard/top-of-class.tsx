/**
 * The school overview's "Top of the class this week" (owner, 2026-12-03):
 * the school's own board, its first five, streamed with the page (the
 * overview's loader; skeleton rows until it lands). Only the school's
 * current students who show on the leaderboards are on it; schools are
 * never ranked against each other. A refused read (not the school's to
 * see) shows nothing.
 */
import { Section } from "~/components/console/shell";
import { Streamed } from "~/components/data/streamed";
import { LeaderboardList } from "~/components/leaderboard/leaderboard-list";
import { SkeletonGroup, SkeletonRows } from "~/components/ui/skeleton";
import type { LeaderboardRow } from "~/database/leaderboards/queries";
import type { Settled } from "~/lib/stream";

export function TopOfClass({
  top,
}: {
  top: Promise<Settled<LeaderboardRow[]>> | Settled<LeaderboardRow[]>;
}) {
  return (
    <Streamed
      resolve={top}
      error={null}
      fallback={
        <Frame>
          <SkeletonGroup label="Loading the top of the class">
            <SkeletonRows rows={5} rowClassName="border-0 py-2.5" />
          </SkeletonGroup>
        </Frame>
      }
    >
      {(rows) => (
        <Frame>
          {rows.length === 0 ? (
            <p className="m-0 px-4 py-5 text-[14px] text-ink-3">
              No points yet this week. They show here as your students pass
              levels and finish lessons.
            </p>
          ) : (
            <LeaderboardList
              rows={rows}
              showSchool={false}
              label="Top of the class this week"
            />
          )}
        </Frame>
      )}
    </Streamed>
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
