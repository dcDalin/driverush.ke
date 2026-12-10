-- Reference rows: a school's default deal is 40% (owner, 2026-12-10).
--
-- The plans' first values are in 20261124080100_reference_plans.sql (25%).
-- 20261210072546_school_deal_default_40.sql moved a live database to 40%,
-- but the full seed empties every table and refills the reference rows by
-- re-running only the `*_reference_*` migrations, in order
-- (seed/src/steps/reset.ts), so a seeded database went back to 25% and the
-- database suites failed on it. This one runs after the plans in that
-- order. Only from 25: a default the su has since set on the console's
-- Pricing page stays theirs, so on a live database it changes nothing.
update public.plans
   set limits = limits || '{"default_percent": 40}'::jsonb
 where code = 'school_pass'
   and limits ->> 'default_percent' = '25';
