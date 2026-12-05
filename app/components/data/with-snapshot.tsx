/**
 * The part of a learner page that needs the learner's data (owner,
 * 2026-12-05; `~/lib/progress/snapshot`): its skeleton while the snapshot
 * streams in, then the part with the snapshot around it. If the account
 * could not be read, the part still shows, reading the phone as it always
 * did: never an error where the phone has the answer.
 *
 *     <WithSnapshot snapshot={loaderData.snapshot} fallback={<LearnSkeleton />}>
 *       <LearnBody />
 *     </WithSnapshot>
 */
import type * as React from "react";

import { Streamed } from "~/components/data/streamed";
import {
  type LearnerSnapshot,
  SnapshotProvider,
} from "~/lib/progress/snapshot";
import type { Settled } from "~/lib/stream";

export function WithSnapshot({
  snapshot,
  fallback,
  children,
}: {
  snapshot: Promise<Settled<LearnerSnapshot>> | Settled<LearnerSnapshot>;
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Streamed resolve={snapshot} fallback={fallback} error={children}>
      {(snap) => <SnapshotProvider value={snap}>{children}</SnapshotProvider>}
    </Streamed>
  );
}
