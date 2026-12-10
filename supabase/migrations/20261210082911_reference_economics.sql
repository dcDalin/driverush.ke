-- Unit economics' reference rows (owner, 2026-12-10): the starting spend
-- categories and the default targets. Idempotent, so the demo seed's reset
-- runs it again (seed/src/steps/reset.ts runs every *_reference_*.sql).

-- ── Data: the starting spend categories (the su renames, adds, archives) ──
insert into public.cost_categories (name, kind, segment, channel) values
  ('Meta ads', 'acquisition', 'learners', 'ads_meta'),
  ('TikTok ads', 'acquisition', 'learners', 'ads_tiktok'),
  ('Influencers and creators', 'acquisition', 'learners', 'campaign'),
  ('School sales and visits', 'acquisition', 'schools', null),
  ('Brand and events', 'acquisition', 'shared', null),
  ('Hosting (Vercel)', 'running', 'shared', null),
  ('Database (Supabase)', 'running', 'shared', null),
  ('Email (Resend)', 'running', 'shared', null)
on conflict do nothing;

-- ── Data: the default targets (owner, 2026-12-10: CAC at most 1/6 of LTV;
-- the ACV rule, CAC 50% to 75% of ACV). Learners stay about a month, so
-- their CAC must pay back within a month; a school within six.
insert into public.economics_targets (segment, metric, direction, target, floor, low) values
  ('learners', 'ltv_cac', 'higher', 6, 3, null),
  ('learners', 'cac_acv', 'lower', 0.75, 1, 0.5),
  ('learners', 'payback_months', 'lower', 1, 3, null),
  ('learners', 'gross_margin', 'higher', 0.7, 0.5, null),
  ('learners', 'quick_ratio', 'higher', 4, 1, null),
  ('learners', 'lost_churn', 'lower', 0.5, 0.7, null),
  ('schools', 'ltv_cac', 'higher', 6, 3, null),
  ('schools', 'cac_acv', 'lower', 0.75, 1, 0.5),
  ('schools', 'payback_months', 'lower', 6, 12, null),
  ('schools', 'gross_margin', 'higher', 0.7, 0.5, null),
  ('schools', 'quick_ratio', 'higher', 4, 1, null),
  ('schools', 'nrr', 'higher', 1, 0.9, null)
on conflict do nothing;
