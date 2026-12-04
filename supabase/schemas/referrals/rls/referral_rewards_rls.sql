-- ===================================================
-- ACCESS: public.referral_rewards
-- ===================================================
-- Reads:  The inviter reads their own rewards; DriveRush staff read all.
--         The learner's page reads my_referrals (names, never ids or emails).
-- Writes: No client: reward_referral (settle_payment) and reverse_referral
--         (refund_payment), service role; append-only (a trigger).
-- Grants: anon: none; authenticated: SELECT
alter table public.referral_rewards enable row level security;

create policy "referral_rewards: inviter or staff read"
  on public.referral_rewards for select to authenticated
  using (inviter_id = (select auth.uid()) or (select private.is_staff()));
