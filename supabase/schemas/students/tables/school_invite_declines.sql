-- ===================================================
-- TABLE: public.school_invite_declines
-- ===================================================
-- A learner's "no thanks" to a school's invite (owner, 2026-11-30: the school
-- never learns whether an email has an account). Kept here, where only the
-- learner reads it: to the school the invite stays pending until it lapses,
-- exactly like one nobody answered. A declined invite is left out of the
-- learner's invites and offers, and sending it again sends no email.
create table public.school_invite_declines (
  link_id uuid primary key references public.school_student_links (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  declined_at timestamptz not null default now()
);

create index school_invite_declines_user_idx on public.school_invite_declines (user_id);

comment on table public.school_invite_declines is
  'A learner''s decline of a school invite, private to the learner (the school sees it as unanswered).';
