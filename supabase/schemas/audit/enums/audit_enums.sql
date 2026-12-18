-- ===================================================
-- ENUMS: the school's audit trail
-- ===================================================
-- Who did what in a school (owner, 2026-11-30): every change to its
-- students, team, branches, profile, price, bank and deal, and every learner who
-- joined, renewed or left. Values change only together with the functions
-- that write them (in the same migration).

create type public.school_audit_action as enum (
  -- students
  'student_invited',
  'invite_resent',
  'invite_withdrawn',
  'student_moved',
  'student_released',
  -- a learner who joined by themselves taken on as the school's own (owner,
  -- 2026-12-05): no self-enrolment fee from their next pass
  'student_enrolled',
  -- learners
  'learner_joined',
  'pass_renewed',
  'learner_left',
  'learner_rejoined',
  -- the team
  'admin_invited',
  'admin_invite_withdrawn',
  'admin_joined',
  'admin_declined',
  'admin_branches_changed',
  'admin_removed',
  'admin_left',
  'owner_changed',
  -- the school
  'branch_created',
  'branch_updated',
  'profile_updated',
  'logo_changed',
  'price_changed',
  'bank_sent',
  'bank_reviewed',
  'bank_withdrawn',
  -- DriveRush's share of each pass (owner, 2026-12-03)
  'deal_set',
  'deal_acknowledged',
  'livery_published',
  'school_status_changed',
  -- live classes switched on or off, a new deal (owner, 2026-12-18;
  -- docs/live/economics.md); appended last, as an enum only grows there
  'live_set',
  -- DriveRush staff allowed a school an early bank change (owner, 2026-12-19).

  'bank_change_allowed'
);

comment on type public.school_audit_action is
  'What happened in a school, for its audit trail (school_audit_events).';

create type public.audit_actor_role as enum ('owner', 'admin', 'staff', 'learner', 'system');

comment on type public.audit_actor_role is
  'Who did it, as they were then: the school''s owner or an admin, DriveRush staff, a learner, or the system (a payment, a job).';
