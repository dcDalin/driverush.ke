-- Reference rows every database needs: the plans. Idempotent (the full seed
-- re-runs it after its reset), and it updates a plan that exists, so a price
-- change is an edit here.
--
-- The passes (owner, 2026-11-25): learners pay, schools pay nothing.
--   learner_pass       KES 1,200, 60 days (owner, 2026-12-03; was 1,000)
--   school_pass        the school's own price (school_payment_settings), 60
--                      days, no ceiling. DriveRush keeps the share of the
--                      school's deal (school_deals, owner 2026-12-03: set by
--                      staff per school, KES 50 to 800, for a term), the
--                      school the rest (and pays Paystack's fee from it).
--                      limits: default_share_kes is a new school's first
--                      deal (and any school without one), deal_months its
--                      term; the price is at least the deal's share plus
--                      min_school_share_kes (owner, 2026-11-26).
--                      self_enrol_fee_kes is added on every pass a learner
--                      pays a school that did not bring them (owner,
--                      2026-12-05), self_enrol_paystack_cover_kes the part
--                      of it left with the school for Paystack's fee on it
--   learner_extension  KES 300, 30 more days
--   referral_days      not sold: the 7 free days an inviter earns when a
--                      friend they invited buys a pass (owner, 2026-12-03;
--                      private.reward_referral), switched off so it is
--                      never offered
-- The first two plans from before the model was chosen stay, switched off.
insert into public.plans (code, audience, name, price_kes, period, limits, is_active) values
  ('learner_pass', 'learner', 'DriveRush pass', 1200, interval '60 days', '{}'::jsonb, true),
  ('school_pass', 'learner', 'DriveRush pass through your school', 0, interval '60 days',
   '{"default_share_kes": 300, "min_school_share_kes": 50, "deal_months": 6, "self_enrol_fee_kes": 200, "self_enrol_paystack_cover_kes": 6}'::jsonb, true),
  ('learner_extension', 'learner', '30 more days', 300, interval '30 days', '{}'::jsonb, true),
  ('referral_days', 'learner', '7 days for inviting a friend', 0, interval '7 days', '{}'::jsonb, false),
  ('learner_monthly', 'learner', 'Learner monthly', 0, interval '1 month', '{}'::jsonb, false),
  ('school_standard', 'school', 'School standard', 0, interval '1 month',
   '{"max_admins": 50, "max_branches": null, "monthly_student_links": null}'::jsonb, false)
on conflict (code) do update
  set audience = excluded.audience,
      name = excluded.name,
      price_kes = excluded.price_kes,
      period = excluded.period,
      limits = excluded.limits,
      is_active = excluded.is_active;
