-- ===================================================
-- ENUMS: students
-- ===================================================
-- pending: invited by a school, waiting for the learner to pay its pass
--          (owner, 2026-11-30: a learner joins a school by paying). A
--          learner's "no thanks" is kept apart, where the school cannot read
--          it (school_invite_declines), so to the school it stays pending
--          until it lapses. active: enrolled, the learner has paid this
--          school; it stays active after the pass ends, so the school keeps a
--          read-only view. ended: the school released them or they left.
--          cancelled: the school withdrew the invite.
create type public.student_link_status as enum ('pending', 'active', 'ended', 'cancelled');

comment on type public.student_link_status is
  'A school-learner link: pending (invited), active (enrolled by paying), ended or cancelled.';

create type public.link_end_reason as enum ('released', 'left');

comment on type public.link_end_reason is
  'Why an enrolment ended: the school released the learner, or the learner left.';

-- How a learner came to a school (owner, 2026-11-30): invited by an owner or
-- admin (invite), added with a class at once (bulk), or found the school and
-- paid on their own with its code (school_code: self-onboarded, no one added
-- them).
create type public.enrolment_source as enum ('invite', 'bulk', 'school_code');

comment on type public.enrolment_source is
  'How a learner came to a school: invite (added by an owner or admin), bulk (a class at once), school_code (on their own).';

-- How a learner who joined by themselves got their branch (owner,
-- 2026-12-05: the branch is optional on /pass): picked (they chose it) or
-- assigned (they left it, so they were put in the school's first open
-- branch). The school sees which, and moves them if it is wrong.
create type public.branch_choice as enum ('picked', 'assigned');

comment on type public.branch_choice is
  'A self-joined learner''s branch: picked by them, or assigned (the school''s first open branch).';
