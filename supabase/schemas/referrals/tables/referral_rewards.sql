-- ===================================================
-- TABLE: public.referral_rewards
-- ===================================================
-- The free days a learner earned by inviting a friend (owner, 2026-12-03:
-- "when an invited friend buys a pass, the inviter gets 7 free days"). One
-- row per friend, ever, made in the same transaction as the friend's first
-- settled payment (private.reward_referral, from settle_payment): paid only
-- on a real purchase, so it cannot be gamed. The days are a pass on the
-- inviter's own track (learner_subscriptions, source referral).
--
-- Append-only: a refund of the friend's payment only marks it reversed
-- (reversed_at, reason) and takes back the days still to come
-- (private.reverse_referral, from refund_payment). Rows go only with the
-- inviter's account.
create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users (id) on delete cascade,
  -- Null once the friend's account is removed (the days stay earned).
  friend_id uuid unique references auth.users (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  subscription_id uuid references public.learner_subscriptions (id) on delete set null,
  days integer not null check (days between 1 and 60),
  granted_at timestamptz not null default now(),
  reversed_at timestamptz,
  reason text check (reason is null or char_length(reason) between 2 and 200),
  check (friend_id is null or friend_id <> inviter_id),
  check ((reversed_at is null) = (reason is null))
);

create index referral_rewards_inviter_idx on public.referral_rewards (inviter_id, granted_at);
create index referral_rewards_payment_idx on public.referral_rewards (payment_id);
create index referral_rewards_subscription_idx on public.referral_rewards (subscription_id);
-- The console's numbers over a period (admin_referral_stats).
create index referral_rewards_granted_idx on public.referral_rewards (granted_at);

comment on table public.referral_rewards is
  'Free days earned by inviting a friend who bought a pass: one per friend, append-only, reversed on a refund.';
