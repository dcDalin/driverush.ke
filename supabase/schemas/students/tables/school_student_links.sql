-- ===================================================
-- TABLE: public.school_student_links
-- ===================================================
-- A school invites a learner by email to one of its branches (owner,
-- 2026-11-30: pay to join). The invite is pending, with no account on it, so
-- the school never learns whether the email has one. The learner joins by
-- paying the school's pass (private.settle_payment), which makes the link
-- active: enrolled. It stays active after the pass ends (the school keeps a
-- read-only view of its track) until the school releases them or they leave.
-- A learner may be enrolled with several schools at once. Rows are history:
-- inviting again after an enrolment ended inserts a new row. A pending link
-- lapses at expires_at (it stays pending, but nothing offers or counts it)
-- until the school sends it again. Writes go through the functions in
-- students/functions only.
create table public.school_student_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  branch_id uuid not null,
  email extensions.citext not null check (email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  user_id uuid references auth.users (id) on delete cascade,
  status public.student_link_status not null default 'pending',
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  -- How they came (owner, 2026-11-30): an invite or a class added by
  -- added_by, or on their own with the school's code (added_by null).
  source public.enrolment_source not null default 'invite',
  -- A learner who joined by themselves (school_code) whom the school has
  -- since taken on as its own student (owner, 2026-12-05;
  -- school_enrol_self_joined): no self-enrolment fee from their next pass.
  -- source keeps how they came.
  school_enrolled_at timestamptz,
  school_enrolled_by uuid references auth.users (id) on delete set null,
  -- A learner who joined by themselves (owner, 2026-12-05): whether they
  -- picked branch_id on /pass or were assigned the school's first open
  -- branch. Null once the school moves them (the school chose), and for
  -- everyone the school brought.
  branch_choice public.branch_choice,
  starts_at timestamptz,
  ended_at timestamptz,
  -- While active: when the learner's latest pass with the school ends
  -- (kept by triggers, students/functions/current_students.sql), so current
  -- and past students are an indexed range, never a scan of every pass.
  pass_ends_at timestamptz,
  end_reason public.link_end_reason,
  -- While pending (owner, 2026-11-26/12-01): the invite lapses 7 days after it was
  -- last sent, and is sent at most 5 times, at least 10 minutes apart
  -- (private.invite_resend). Re-sending renews it. Meaningless once started.
  expires_at timestamptz not null default (now() + private.invite_lifetime()),
  sent_count smallint not null default 1 check (sent_count between 1 and 5),
  last_sent_at timestamptz not null default now(),
  foreign key (branch_id, school_id)
    references public.school_branches (id, school_id),
  -- An enrolment always has an end to be current or past by.
  check (status <> 'active' or pass_ends_at is not null),
  -- Self-onboarded: no one added them.
  check (source <> 'school_code' or added_by is null),
  -- Only a learner who joined by themselves is enrolled by the school later.
  check (school_enrolled_at is null or source = 'school_code'),
  check (school_enrolled_by is null or school_enrolled_at is not null),
  -- Only a learner who joined by themselves picked (or left) their branch.
  check (branch_choice is null or source = 'school_code'),
  -- The dates each status carries.
  check (
    case status
      when 'pending' then starts_at is null and ended_at is null and end_reason is null
      when 'active' then user_id is not null and starts_at is not null
                         and ended_at is null and end_reason is null
      when 'ended' then user_id is not null and starts_at is not null
                        and ended_at is not null and end_reason is not null
      else starts_at is null and ended_at is not null and end_reason is null
    end
  )
);

-- A learner's enrolments (several schools at once are allowed).
create index school_student_links_user_idx
  on public.school_student_links (user_id, school_id);

-- One open link per school and email.
create unique index school_student_links_open_idx
  on public.school_student_links (school_id, email) where status in ('pending', 'active');

create index school_student_links_email_idx
  on public.school_student_links (email) where status = 'pending';
-- Covers the (branch_id, school_id) foreign key and a branch's list by status.
create index school_student_links_source_idx
  on public.school_student_links (school_id, source);
create index school_student_links_branch_idx
  on public.school_student_links (branch_id, school_id, status);
create index school_student_links_added_by_idx
  on public.school_student_links (added_by);
create index school_student_links_school_enrolled_by_idx
  on public.school_student_links (school_enrolled_by);
-- Current students (private.link_is_current; owner, 2026-11-30): the
-- dashboard reads a school's recent passes and invites by range, so years of
-- past students cost nothing.
create index school_student_links_current_active_idx
  on public.school_student_links (school_id, pass_ends_at) where status = 'active';
create index school_student_links_current_pending_idx
  on public.school_student_links (school_id, expires_at) where status = 'pending';
-- A school's invites today (private.student_invite_daily_cap).
create index school_student_links_school_added_idx
  on public.school_student_links (school_id, added_at);

comment on table public.school_student_links is
  'A school''s invite to a learner by email (pending) and the enrolment once they pay (active). History is kept.';
