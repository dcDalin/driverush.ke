-- ===================================================
-- TABLE: public.free_pass_invites
-- ===================================================
-- A free pass the su gives by email (owner, 2026-12-18): people who want to
-- try DriveRush before they bring schools on (agents, partners, a school's
-- owner deciding). One person each: the su types their email, DriveRush
-- emails them, and only an account with that confirmed email can take it up
-- (accept_free_pass), whenever they sign up or sign in. Taking it up adds
-- the months to their own track as free time (learner_subscriptions, source
-- grant, plan staff_grant), after any pass running there: never a sale.
-- Testers count as learners like anyone else; this row is their tag.
--
-- Open 7 days after it was last sent (private.invite_lifetime, as every
-- invite), sent at most 5 times, at least 10 minutes apart
-- (private.invite_resend). The su can withdraw one still waiting.
create table public.free_pass_invites (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null check (email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Who it is for, to greet them in the email; optional.
  full_name text check (full_name is null or char_length(full_name) between 1 and 80),
  months integer not null default 3 check (months between 1 and 12),
  -- Why: kept for the su ("Faras agent, onboarding schools in Kisumu").
  note text not null check (char_length(note) between 2 and 200),
  status public.invite_status not null default 'pending' check (status <> 'declined'),
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default (now() + private.invite_lifetime()),
  sent_count smallint not null default 1 check (sent_count between 1 and 5),
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  -- Who took it up, and the pass it made (null again once either is removed).
  accepted_by uuid references auth.users (id) on delete set null,
  subscription_id uuid references public.learner_subscriptions (id) on delete set null,
  check ((status = 'pending') = (closed_at is null))
);

-- One waiting free pass per email.
create unique index free_pass_invites_open_idx
  on public.free_pass_invites (email) where status = 'pending';

create index free_pass_invites_created_idx on public.free_pass_invites (created_at desc);
create index free_pass_invites_invited_by_idx on public.free_pass_invites (invited_by);
create index free_pass_invites_accepted_by_idx on public.free_pass_invites (accepted_by);
create index free_pass_invites_subscription_idx on public.free_pass_invites (subscription_id);

comment on table public.free_pass_invites is
  'A free pass the su emails to one person to try DriveRush; taken up only by that confirmed email, as free time on their own track.';
