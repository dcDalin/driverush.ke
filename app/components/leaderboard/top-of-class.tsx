/**
 * The school overview's "Top of the class this week" (owner, 2026-12-03):
 * the school's own board, its first five, read once the page is up
 * (`/api/leaderboard`). Only the school's current students who show on the
 * leaderboards are on it; schools are never ranked against each other.
 */
import * as React from "react";
import { useFetcher } from "react-router";

import { TrafficLoader } from "~/components/brand/traffic-loader";
import { Section } from "~/components/console/shell";
import { LeaderboardList } from "~/components/leaderboard/leaderboard-list";
import type { loader } from "~/routes/api/leaderboard";

export function TopOfClass({ schoolId }: { schoolId: string }) {
  const top = useFetcher<typeof loader>({ key: `top-of-class:${schoolId}` });
  const { load } = top;
  React.useEffect(() => {
    void load(
      `/api/leaderboard?board=all&period=week&limit=5&school=${encodeURIComponent(schoolId)}`,
    );
  }, [load, schoolId]);
  const rows = top.data?.rows ?? null;
  if (top.data?.refused) return null;
  return (
    <Section
      title="Top of the class this week"
      description="Your students' points this week: every 1% they score on a level or lesson is 10."
    >
      <div className="rounded-3xl border border-line bg-surface p-2 shadow-[0_3px_0_0_var(--color-paper-lip)]">
        {rows === null ? (
          <div className="flex justify-center py-6">
            <TrafficLoader />
          </div>
        ) : rows.length === 0 ? (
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
      </div>
    </Section>
  );
}
