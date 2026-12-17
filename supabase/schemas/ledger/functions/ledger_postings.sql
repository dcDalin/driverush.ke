-- ===================================================
-- FUNCTIONS: what each money event posts (docs/schools/payments.md, "The books")
-- ===================================================
-- KES, two decimals. A school pass is split at Paystack: DriveRush's share
-- never passes through the school, the school's share never passes through
-- DriveRush (DriveRush books only its share, as an agent for the rest), and
-- Paystack's fee comes out of the school's share (bearer: subaccount). On
-- DriveRush's own pass, DriveRush pays the fee.

-- A payment settled: the sale in DriveRush's book (its share, unearned
-- until the pass's days pass) and, for a school pass, in the school's.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: trigger on payments (status succeeded)
create or replace function private.ledger_post_sale(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_fee numeric(14, 2);
  v_date date;
  v_school_name text;
  v_deal integer;
  v_price integer;
begin
  select * into v_pay from public.payments where id = p_payment_id;
  if v_pay.id is null or v_pay.status <> 'succeeded' then
    return;
  end if;
  v_fee := round(coalesce(v_pay.fee_kes, 0), 2);
  v_date := private.ledger_entry_date(coalesce(v_pay.settled_at, now()));

  if v_pay.school_id is null then
    -- DriveRush's own pass: the learner's money waits at Paystack, less
    -- its fee; all of it is unearned until the pass's days pass.
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'sale',
      format('Pass sold, KES %s', v_pay.amount_kes), 'payment', v_pay.id,
      'sale:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '1020', 'debit', v_pay.amount_kes - v_fee,
                           'payment_id', v_pay.id, 'learner_user_id', v_pay.payer_user_id),
        jsonb_build_object('code', '5010', 'debit', v_fee, 'payment_id', v_pay.id),
        jsonb_build_object('code', '2010', 'credit', v_pay.amount_kes, 'payment_id', v_pay.id)
      ));
    return;
  end if;

  select name into v_school_name from public.schools where id = v_pay.school_id;
  v_deal := v_pay.driverush_share_kes - v_pay.self_enrol_fee_kes + v_pay.self_enrol_cover_kes;
  v_price := v_pay.amount_kes - v_pay.self_enrol_fee_kes;
  if v_pay.self_enrol_fee_kes = 0 then
    -- DriveRush's share of a school pass: unearned platform fee.
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'sale',
      format('Platform fee on a %s pass, KES %s', coalesce(v_school_name, 'school'), v_pay.driverush_share_kes),
      'payment', v_pay.id, 'sale:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '1020', 'debit', v_pay.driverush_share_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id,
                           'learner_user_id', v_pay.payer_user_id),
        jsonb_build_object('code', '2010', 'credit', v_pay.driverush_share_kes, 'payment_id', v_pay.id)
      ));
  else
    -- A learner who joined by themselves (owner, 2026-12-05): the deal's
    -- share is unearned platform fee as usual; the self-enrolment fee is
    -- earned now (it pays for the enrolment, and a school pass is never
    -- refunded), less the part left with the school for Paystack's fee.
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'sale',
      format('Platform fee on a %s pass, KES %s, and a self-enrolment fee, KES %s',
             coalesce(v_school_name, 'school'), v_deal, v_pay.self_enrol_fee_kes),
      'payment', v_pay.id, 'sale:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '1020', 'debit', v_pay.driverush_share_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id,
                           'learner_user_id', v_pay.payer_user_id),
        jsonb_build_object('code', '5010', 'debit', v_pay.self_enrol_cover_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
        jsonb_build_object('code', '2010', 'credit', v_deal, 'payment_id', v_pay.id),
        jsonb_build_object('code', '4030', 'credit', v_pay.self_enrol_fee_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
      ));
  end if;
  -- The school's statement: its price, DriveRush's fee, Paystack's fee, and
  -- the rest due to the school from Paystack. A self-enrolment fee is never
  -- the school's sale; only the part DriveRush left for Paystack's fee shows.
  perform private.post_entry(
    private.ledger_school_book(v_pay.school_id), v_date, 'sale',
    format('Pass sold, KES %s', v_price), 'payment', v_pay.id,
    'sale:school:' || v_pay.id,
    jsonb_build_array(
      jsonb_build_object('code', '1020', 'debit', v_pay.school_share_kes - v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id,
                         'learner_user_id', v_pay.payer_user_id),
      jsonb_build_object('code', '5010', 'debit', v_deal,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '5020', 'debit', v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '4010', 'credit', v_price,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '4020', 'credit', v_pay.self_enrol_cover_kes,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
    ));
end;
$$;

-- A pass from a payment started: DriveRush's share is earned over its days
-- (a self-enrolment fee was earned at the sale, so only the deal's share).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_subscriptions (insert with a payment)
create or replace function private.ledger_open_schedule(p_subscription_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.revenue_schedules (payment_id, revenue_code, amount_kes, starts_at, ends_at)
  select p.id, case when p.school_id is null then '4010' else '4020' end,
         p.driverush_share_kes - p.self_enrol_fee_kes + p.self_enrol_cover_kes,
         s.starts_at, s.ends_at
    from public.learner_subscriptions as s
    join public.payments as p on p.id = s.payment_id
   where s.id = p_subscription_id
     and p.driverush_share_kes - p.self_enrol_fee_kes + p.self_enrol_cover_kes > 0
  on conflict (payment_id) do nothing;
$$;

-- A settled payment refunded. DriveRush's own pass (a refund staff made):
-- the unearned part comes off the liability, the earned part is a refund
-- against revenue. A school pass is never refunded by DriveRush (owner,
-- 2026-11-28); one that comes back anyway (a dispute, a chargeback) is a
-- loss on DriveRush's share and comes off the school's due, flagged for
-- staff to follow up.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: trigger on payments (succeeded to refunded)
create or replace function private.ledger_post_refund(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_sched public.revenue_schedules;
  v_earned numeric(14, 2);
  v_unearned numeric(14, 2);
  v_fee numeric(14, 2);
  v_deal integer;
  v_self numeric(14, 2);
  v_date date := private.ledger_entry_date(now());
begin
  select * into v_pay from public.payments where id = p_payment_id;
  if v_pay.id is null or v_pay.status <> 'refunded' then
    return;
  end if;
  v_fee := round(coalesce(v_pay.fee_kes, 0), 2);
  -- Earn up to today first, so the split between earned and unearned is right.
  perform private.ledger_recognise(private.nairobi_date(now()));
  select * into v_sched from public.revenue_schedules where payment_id = v_pay.id for update;
  -- A self-enrolment fee was earned at the sale: it comes back off as a
  -- refund against revenue, net of the part left with the school.
  v_self := v_pay.self_enrol_fee_kes - v_pay.self_enrol_cover_kes;
  v_deal := v_pay.driverush_share_kes - v_self;
  v_earned := coalesce(v_sched.recognised_kes, v_deal);
  v_unearned := v_deal - v_earned;
  update public.revenue_schedules set status = 'stopped', updated_at = now()
   where payment_id = v_pay.id and status <> 'stopped';

  if v_pay.school_id is null then
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'refund',
      format('Pass refunded, KES %s', v_pay.amount_kes), 'payment', v_pay.id,
      'refund:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '2010', 'debit', v_unearned, 'payment_id', v_pay.id),
        jsonb_build_object('code', '4090', 'debit', v_earned, 'payment_id', v_pay.id),
        jsonb_build_object('code', '1020', 'credit', v_pay.amount_kes,
                           'payment_id', v_pay.id, 'learner_user_id', v_pay.payer_user_id)
      ));
    return;
  end if;

  perform private.post_entry(
    private.ledger_platform_book(), v_date, 'chargeback',
    'School pass reversed at Paystack (dispute or refund): follow up', 'payment', v_pay.id,
    'chargeback:platform:' || v_pay.id,
    jsonb_build_array(
      jsonb_build_object('code', '2010', 'debit', v_unearned, 'payment_id', v_pay.id),
      jsonb_build_object('code', '5020', 'debit', v_earned, 'payment_id', v_pay.id),
      jsonb_build_object('code', '4090', 'debit', v_self, 'payment_id', v_pay.id),
      jsonb_build_object('code', '1020', 'credit', v_pay.driverush_share_kes,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
    ));
  perform private.post_entry(
    private.ledger_school_book(v_pay.school_id), v_date, 'chargeback',
    'Pass reversed at Paystack (dispute or refund)', 'payment', v_pay.id,
    'chargeback:school:' || v_pay.id,
    jsonb_build_array(
      jsonb_build_object('code', '4090', 'debit', v_pay.school_share_kes - v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '1020', 'credit', v_pay.school_share_kes - v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
    ));
end;
$$;

-- Earns what each running pass has earned by the end of p_as_of (Nairobi),
-- straight-line over its own days, in one entry: unearned to revenue.
-- Running it again the same day posts only what is new; a missed night is
-- caught up the next. Returns how many passes moved.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (ledger-recognise, private.setup_jobs), private.ledger_post_refund
create or replace function private.ledger_recognise(p_as_of date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz := ((p_as_of + 1)::timestamp at time zone 'Africa/Nairobi');
  v_own numeric(14, 2);
  v_fees numeric(14, 2);
  v_count integer;
begin
  -- What each running pass has earned by then, and the move since last time.
  with due as (
    select r.id, r.revenue_code as code, r.recognised_kes as before,
           case
             when v_until >= r.ends_at then r.amount_kes
             when v_until <= r.starts_at then 0::numeric
             else least(r.amount_kes, round(r.amount_kes
                    * extract(epoch from (v_until - r.starts_at))
                    / extract(epoch from (r.ends_at - r.starts_at)), 2))
           end as target
      from public.revenue_schedules as r
     where r.status = 'running'
     for update of r
  ),
  moved as (
    update public.revenue_schedules as r
       set recognised_kes = d.target,
           status = case when d.target >= r.amount_kes then 'done' else 'running' end,
           updated_at = now()
      from due as d
     where r.id = d.id and d.target > d.before
    returning d.code, d.target - d.before as delta
  )
  select count(*)::integer,
         coalesce(sum(m.delta) filter (where m.code = '4010'), 0),
         coalesce(sum(m.delta) filter (where m.code = '4020'), 0)
    into v_count, v_own, v_fees
    from moved as m;
  if v_count = 0 then
    return 0;
  end if;

  perform private.post_entry(
    private.ledger_platform_book(), private.ledger_entry_date(v_until - interval '1 second'),
    'recognition', format('Revenue earned to %s (%s passes)', p_as_of, v_count),
    'schedule', null, 'recognition:' || p_as_of || ':' || txid_current() || ':' || clock_timestamp(),
    jsonb_build_array(
      jsonb_build_object('code', '2010', 'debit', v_own + v_fees),
      jsonb_build_object('code', '4010', 'credit', v_own),
      jsonb_build_object('code', '4020', 'credit', v_fees)
    ));
  return v_count;
end;
$$;

-- A payout Paystack made to a bank (DriveRush's, or a school's subaccount):
-- recorded once, posted as cash leaving Paystack for the bank, and checked
-- against the sales it pays out when Paystack lists them. Returns its id.
-- A payout first seen on its way (pending, processing) is brought up to
-- date when it is seen again, and posted once Paystack says it was paid
-- (owner, 2026-12-09: it used to stay as first seen). A paid one recorded
-- without its sales gets them when they are read (owner, 2026-12-18).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function private.ledger_record_settlement(
  p_paystack_id text,
  p_subaccount_code text,
  p_amount_kes numeric,
  p_fees_kes numeric,
  p_settled_on date,
  p_status text,
  p_payment_refs text[],
  p_raw jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_id uuid;
  v_entry uuid;
  v_expected numeric(14, 2);
  v_book uuid;
  v_was text;
begin
  if nullif(btrim(coalesce(p_subaccount_code, '')), '') is not null then
    select ps.school_id into v_school from public.school_payment_settings as ps
     where ps.paystack_subaccount_code = p_subaccount_code
        or ps.pending_subaccount_code = p_subaccount_code
     limit 1;
    if v_school is null then
      -- An old subaccount: the school its payments went to.
      select p.school_id into v_school from public.payments as p
       where p.provider_ref = any (coalesce(p_payment_refs, '{}')) and p.school_id is not null
       limit 1;
    end if;
    if v_school is null then
      raise exception 'unknown_subaccount' using errcode = 'P0001';
    end if;
  end if;

  if coalesce(array_length(p_payment_refs, 1), 0) > 0 then
    select round(sum(case
             when v_school is null and p.school_id is null then p.amount_kes - coalesce(p.fee_kes, 0)
             when v_school is null then p.driverush_share_kes
             else p.school_share_kes - coalesce(p.fee_kes, 0)
           end), 2)
      into v_expected
      from public.payments as p
     where p.provider_ref = any (p_payment_refs)
       and (v_school is null or p.school_id = v_school);
  end if;

  select s.id, s.status into v_id, v_was from public.paystack_settlements as s
   where s.paystack_id = p_paystack_id and s.school_id is not distinct from v_school;
  if v_id is not null and (v_was = 'success' or v_was = p_status) then
    -- A paid payout recorded before its sales could be read: they are filled
    -- in when they come (owner, 2026-12-18), never posted again.
    if v_was = 'success' and coalesce(array_length(p_payment_refs, 1), 0) > 0 then
      update public.paystack_settlements
         set payment_refs = p_payment_refs, expected_kes = v_expected
       where id = v_id and cardinality(payment_refs) = 0;
    end if;
    return v_id;
  end if;

  if v_id is null then
    insert into public.paystack_settlements (
      paystack_id, school_id, subaccount_code, amount_kes, fees_kes, settled_on,
      status, expected_kes, payment_refs, raw
    ) values (
      p_paystack_id, v_school, nullif(btrim(coalesce(p_subaccount_code, '')), ''),
      round(p_amount_kes, 2), round(coalesce(p_fees_kes, 0), 2), p_settled_on,
      p_status, v_expected, coalesce(p_payment_refs, '{}'), p_raw
    )
    returning id into v_id;
  else
    update public.paystack_settlements
       set amount_kes = round(p_amount_kes, 2), fees_kes = round(coalesce(p_fees_kes, 0), 2),
           settled_on = p_settled_on, status = p_status, expected_kes = v_expected,
           payment_refs = coalesce(p_payment_refs, '{}'), raw = p_raw, imported_at = now()
     where id = v_id;
  end if;

  if p_status = 'success' and p_amount_kes > 0 then
    v_book := case when v_school is null then private.ledger_platform_book()
                   else private.ledger_school_book(v_school) end;
    v_entry := private.post_entry(
      v_book, private.ledger_entry_date((p_settled_on + 1)::timestamp at time zone 'Africa/Nairobi' - interval '1 second'),
      'payout', format('Paystack paid out KES %s to the bank', round(p_amount_kes, 2)),
      'settlement', v_id, 'payout:' || v_book || ':' || p_paystack_id,
      jsonb_build_array(
        jsonb_build_object('code', '1010', 'debit', round(p_amount_kes, 2)),
        jsonb_build_object('code', '1020', 'credit', round(p_amount_kes, 2))
      ));
    update public.paystack_settlements set entry_id = v_entry where id = v_id;
  end if;
  return v_id;
end;
$$;

revoke all on function private.ledger_post_sale(uuid) from public;
revoke all on function private.ledger_open_schedule(uuid) from public;
revoke all on function private.ledger_post_refund(uuid) from public;
revoke all on function private.ledger_recognise(date) from public;
revoke all on function private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) from public;
grant execute on function private.ledger_post_sale(uuid) to service_role;
grant execute on function private.ledger_open_schedule(uuid) to service_role;
grant execute on function private.ledger_post_refund(uuid) to service_role;
grant execute on function private.ledger_recognise(date) to service_role;
grant execute on function private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) to service_role;

comment on function private.ledger_post_sale(uuid) is
  'Posts a settled payment: DriveRush''s share as unearned revenue, and the school''s statement for a school pass.';
comment on function private.ledger_open_schedule(uuid) is
  'Starts earning a paid pass''s DriveRush share over the pass''s own days.';
comment on function private.ledger_post_refund(uuid) is
  'Posts a refunded payment: a refund of an own pass, or a chargeback on a school pass (flagged).';
comment on function private.ledger_recognise(date) is
  'Nightly: moves what passes earned by the end of a Nairobi day from unearned to revenue.';
comment on function private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) is
  'Daily: records a Paystack payout (brought up to date until paid) and posts it from Paystack to the bank once, checked against its sales.';

-- The Edge Function's way in, through the Data API (service role only).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function public.ledger_record_settlement(
  p_paystack_id text,
  p_subaccount_code text,
  p_amount_kes numeric,
  p_fees_kes numeric,
  p_settled_on date,
  p_status text,
  p_payment_refs text[],
  p_raw jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.ledger_record_settlement(p_paystack_id, p_subaccount_code, p_amount_kes,
                                          p_fees_kes, p_settled_on, p_status, p_payment_refs, p_raw);
$$;

revoke all on function public.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) from public;
grant execute on function public.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) to service_role;

comment on function public.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) is
  'Daily: records a Paystack payout and posts it once it is paid out (service role only).';
