/**
 * The unit project's setup. The theory scenes' traffic no longer needs one:
 * its tests run a plan on a headless Rapier world of their own
 * (`test/support/run-plan.ts`), which loads Rapier when first asked, so
 * the many unit tests that never touch physics do not pay for it.
 */
export {};
