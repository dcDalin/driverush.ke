-- ===================================================
-- ACCESS: public.plans
-- ===================================================
-- Reads:  Anyone reads active plans (the pricing page); staff read all.
-- Writes: No client: a migration (the first rows), then the su's
--         admin_set_plan_price and admin_set_school_pass_terms.
-- Grants: anon: SELECT; authenticated: SELECT
alter table public.plans enable row level security;

-- One policy per role and command, so Postgres never evaluates two
-- permissive policies for the same read (advisor: multiple_permissive_policies).
-- anon gets its own: it cannot call private.is_staff().
create policy "plans: guests read active"
  on public.plans for select to anon
  using (is_active);

create policy "plans: signed-in read active, staff read all"
  on public.plans for select to authenticated
  using (is_active or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.learner_subscriptions
-- ===================================================
-- Reads:  A learner reads their own passes; DriveRush staff read all.
-- Writes: No client: settle_payment and refund_payment (service role), or
--         staff grants (service role).
-- Grants: anon: none; authenticated: SELECT
alter table public.learner_subscriptions enable row level security;

create policy "learner_subscriptions: read own or staff"
  on public.learner_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.learner_tracks
-- ===================================================
-- Reads:  A learner reads their own tracks; DriveRush staff read all.
-- Writes: No client: the account trigger (own track), settle_payment (a
--         school track), choose_track (chosen_at), all security definer.
-- Grants: anon: none; authenticated: SELECT
alter table public.learner_tracks enable row level security;

create policy "learner_tracks: read own or staff"
  on public.learner_tracks for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.school_subscriptions
-- ===================================================
-- Reads:  The school's owner; DriveRush staff.
-- Writes: No client: the payment flow or staff (service role).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_subscriptions enable row level security;

create policy "school_subscriptions: owner or staff read"
  on public.school_subscriptions for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

-- ===================================================
-- ACCESS: public.payments
-- ===================================================
-- Reads:  The learner who paid; the owner of the school they paid through;
--         staff. Branch admins see their branches' payments through
--         school_earnings, never the table.
-- Writes: No client: start_pass_checkout (a pending row for the caller) and
--         the payment flow (service role: settle, fail, refund).
-- Grants: anon: none; authenticated: SELECT
alter table public.payments enable row level security;

create policy "payments: payer, school owner or staff read"
  on public.payments for select to authenticated
  using (
    payer_user_id = (select auth.uid())
    or (select private.is_staff())
    or school_id in (select private.my_owned_school_ids())
  );

-- ===================================================
-- ACCESS: public.school_payment_settings
-- ===================================================
-- Reads:  The school's owner; DriveRush staff. Branch admins get the code and
--         price through school_pass_info; learners resolve a code through
--         pass_school_by_code.
-- Writes: No client: admin_set_school_payments, admin_review_bank (staff),
--         school_request_bank (the server, after its owner check), school_set_pass_price
--         (owner).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_payment_settings enable row level security;

create policy "school_payment_settings: owner or staff read"
  on public.school_payment_settings for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

-- ===================================================
-- ACCESS: public.school_subaccounts
-- ===================================================
-- Reads:  No client: staff through admin_school_subaccounts.
-- Writes: No client: record_school_subaccount, record_paystack_state (the
--         payments function, service role).
-- Grants: anon: none; authenticated: none
alter table public.school_subaccounts enable row level security;

create policy "school_subaccounts: clients no access"
  on public.school_subaccounts for all to anon, authenticated
  using (false) with check (false);

-- ===================================================
-- ACCESS: public.school_deals
-- ===================================================
-- Reads:  The school's owner and admins (its Agreement page); DriveRush staff.
-- Writes: No client: admin_set_school_deal, admin_create_school (staff),
--         admin_mark_deal_notified (staff), school_acknowledge_deal (owner).
--         Append-only (private.school_deals_append_only).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_deals enable row level security;

create policy "school_deals: school team or staff read"
  on public.school_deals for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_school_ids()));

-- ===================================================
-- ACCESS: public.price_offers
-- ===================================================
-- Reads:  DriveRush staff (the console's Pricing page). Everyone else sees
--         today's prices through pass_prices().
-- Writes: No client: admin_create_price_offer, admin_stop_price_offer (su).
-- Grants: anon: none; authenticated: SELECT
alter table public.price_offers enable row level security;

create policy "price_offers: staff read"
  on public.price_offers for select to authenticated
  using ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.paystack_banks
-- ===================================================
-- Reads:  Anyone signed in (Paystack's public list of banks; the bank forms).
-- Writes: No client: private.replace_paystack_banks (the payments function).
-- Grants: anon: none; authenticated: SELECT
alter table public.paystack_banks enable row level security;

create policy "paystack_banks: signed in read"
  on public.paystack_banks for select to authenticated
  using (true);

-- ===================================================
-- ACCESS: public.paystack_businesses
-- ===================================================
-- Reads:  No client: the check and the jobs (private.paystack_since).
-- Writes: migrations only (the switch is data).
-- Grants: anon: none; authenticated: none
alter table public.paystack_businesses enable row level security;

create policy "paystack_businesses: clients no access"
  on public.paystack_businesses for all to anon, authenticated
  using (false) with check (false);

-- ===================================================
-- ACCESS: public.free_pass_invites
-- ===================================================
-- Reads:  No client: the su through admin_free_passes, the person it is for
--         through free_pass_for_me (both security definer).
-- Writes: No client: admin_send_free_pass, admin_resend_free_pass,
--         admin_withdraw_free_pass (su), accept_free_pass (the person).
-- Grants: anon: none; authenticated: none
alter table public.free_pass_invites enable row level security;

create policy "free_pass_invites: clients no access"
  on public.free_pass_invites for all to anon, authenticated
  using (false) with check (false);
