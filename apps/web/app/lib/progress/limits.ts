/**
 * The numbers progress tracking runs on (owner, 2026-11-30), as
 * `private.progress_limits()` holds them in the database; a db test keeps the
 * two equal. Change both together.
 */
export const PROGRESS_LIMITS = {
  /** Events one call may send. */
  eventBatch: 200,
  /** The largest batch, in bytes. */
  eventBatchBytes: 262_144,
  /** Events one learner may send in an hour. */
  eventHourly: 3000,
  /** How old an event may be when it arrives, in days (a pass's 60 days). */
  eventMaxAgeDays: 60,
  /** How long raw events are kept, in days. Totals are kept for good. */
  eventKeepDays: 180,
  /** The most practice counted in one day, in seconds (8 hours). */
  daySeconds: 28_800,
  /** Board readiness that counts as ready for the test. */
  readyReadiness: 80,
  /** Tasks driven clean, of 5, that pass a mock test. */
  mockPassClean: 4,
  /** Days without practice before a learner shows as inactive. */
  inactiveDays: 7,
  /** Failed tries at the next driving task that mean a learner is stuck. */
  stuckAttempts: 3,
  /** Active days on the same next level that mean a learner is stuck. */
  stuckDays: 7,
} as const;
