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
