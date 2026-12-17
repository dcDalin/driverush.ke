-- Money reads worked out in Postgres (owner, 2026-12-09: Supabase does the
-- work, the site presents). Each page asks one function for its figures
-- instead of reading rows and adding them up in the server.

-- A school's statement for one month (the dashboard's Money page): the
-- balance due from Paystack before and after, one row per journal entry of
-- the school's book, newest first (owner, 2026-12-15), with what the
-- learner paid and where every shilling went, the month's totals and the
-- sales by branch. A sale says its Paystack reference, DriveRush's
-- percentage, Paystack's fee and the payout that paid it (or none yet); a
-- payout says the bank it went to, how many passes it paid and whether it
-- matches them; every row says what Paystack owes the school after it.
-- Null before the school's first sale (no book).
--
-- Access:  authenticated (the school's owner; staff)
-- Guard:   public (security invoker: row level security picks the book; the
--          learners' emails come from school_earnings, which checks too)
-- Callers: school dashboard (session)
create or replace function public.school_statement(p_school_id uuid, p_month text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_first date;
  v_last date;
  v_book uuid;
begin
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_month' using errcode = '22023';
  end if;
  v_first := (p_month || '-01')::date;
  v_last := (v_first + interval '1 month' - interval '1 day')::date;
  select b.id into v_book from public.ledger_books as b where b.school_id = p_school_id;
  if v_book is null then
    return null;
  end if;

  return (
    with earned as (
      -- The month's payments (Nairobi's month): whose they were, and the
      -- self-enrolment fee a learner who joined by themselves paid on top.
      select e.payment_id, e.learner_email, e.self_enrol_fee_kes
        from public.school_earnings(
               p_school_id, null,
               v_first::timestamp at time zone 'Africa/Nairobi',
               (v_last + 1)::timestamp at time zone 'Africa/Nairobi') as e
    ),
    entries as (
      select j.id, j.entry_date, j.posted_at, j.kind, j.source_type, j.source_id,
             (array_agg(l.payment_id order by l.debit_kes desc, a.code)
                filter (where l.payment_id is not null))[1] as payment_id,
             (array_agg(l.branch_id order by l.debit_kes desc, a.code)
                filter (where l.branch_id is not null))[1] as branch_id,
             coalesce(sum(l.credit_kes) filter (where a.code = '4010'), 0) as paid,
             coalesce(sum(l.debit_kes) filter (where a.code = '5010'), 0) as driverush_fee,
             -- Paystack's fee less the part of a self-enrolment fee DriveRush
             -- left for it (4020): what the school's share bore.
             coalesce(sum(l.debit_kes) filter (where a.code = '5020'), 0)
               - coalesce(sum(l.credit_kes) filter (where a.code = '4020'), 0) as paystack_fee,
             coalesce(sum(l.debit_kes - l.credit_kes) filter (where a.code = '1020'), 0) as to_you,
             coalesce(sum(l.debit_kes) filter (where a.code = '1010'), 0) as to_bank
        from public.journal_entries as j
        join public.journal_lines as l on l.entry_id = j.id
        join public.ledger_accounts as a on a.id = l.account_id
       where j.book_id = v_book
         and j.entry_date between v_first and v_last
       group by j.id, j.entry_date, j.posted_at, j.kind, j.source_type, j.source_id
    ),
    due as (
      select
        coalesce((select t.balance_kes from public.ledger_trial_balance(v_book, v_first - 1) as t
                   where t.code = '1020'), 0) as opening,
        coalesce((select t.balance_kes from public.ledger_trial_balance(v_book, v_last) as t
                   where t.code = '1020'), 0) as closing
    ),
    rows as (
      select r.*,
             coalesce(x.learner_email, '') as learner,
             case when r.kind = 'sale' and r.payment_id is not null
                  then coalesce(x.self_enrol_fee_kes, 0) else 0 end as self_fee,
             p.provider_ref as reference,
             p.deal_percent as percent,
             -- The payout that paid this pass to the school's bank.
             paid_by.paystack_id as paid_out_by,
             paid_by.settled_on as paid_out_on,
             st.paystack_id as payout_id,
             coalesce(array_length(st.payment_refs, 1), 0) as payout_passes,
             st.expected_kes as payout_expected,
             coalesce(st.raw ->> 'source', '') = 'by_hand' as by_hand,
             case when st.id is null then null
                  when st.subaccount_code = ps.paystack_subaccount_code then ps.bank_label
                  else null end as bank,
             (select d.opening from due as d)
               + sum(r.to_you) over (order by r.entry_date, r.posted_at, r.id
                                     rows between unbounded preceding and current row) as owed_after
        from entries as r
        left join earned as x on x.payment_id = r.payment_id
        left join public.payments as p on p.id = r.payment_id and r.kind = 'sale'
        left join lateral (
          select s.paystack_id, s.settled_on
            from public.paystack_settlements as s
           where p.provider_ref is not null
             and s.school_id = p_school_id and s.status = 'success'
             and p.provider_ref = any (s.payment_refs)
           order by s.settled_on limit 1) as paid_by on true
        left join public.paystack_settlements as st
          on r.source_type = 'settlement' and st.id = r.source_id
        left join public.school_payment_settings as ps on ps.school_id = p_school_id
    ),
    sales as (
      select * from rows where kind = 'sale'
    )
    select jsonb_build_object(
      'opening', d.opening,
      'closing', d.closing,
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', r.id, 'date', r.entry_date, 'kind', r.kind,
                 'learner', r.learner, 'branchId', r.branch_id,
                 'paid', r.paid, 'driverushFee', r.driverush_fee,
                 'paystackFee', r.paystack_fee, 'toYou', r.to_you,
                 'toBank', r.to_bank, 'selfEnrolFee', r.self_fee,
                 'reference', r.reference, 'percent', r.percent,
                 'paidOutBy', r.paid_out_by, 'paidOutOn', r.paid_out_on,
                 'payoutId', r.payout_id, 'payoutPasses', r.payout_passes,
                 'payoutExpected', r.payout_expected, 'byHand', r.by_hand,
                 'bank', r.bank, 'owedAfter', r.owed_after)
                 order by r.entry_date desc, r.posted_at desc, r.id desc)
          from rows as r), '[]'::jsonb),
      'totals', (
        select jsonb_build_object(
                 'sold', (select count(*) from sales),
                 'paid', (select coalesce(sum(paid), 0) from sales),
                 'driverushFee', (select coalesce(sum(driverush_fee), 0) from sales),
                 'paystackFee', (select coalesce(sum(paystack_fee), 0) from sales),
                 'toYou', (select coalesce(sum(to_you), 0) from sales),
                 'toBank', (select coalesce(sum(to_bank), 0) from rows))),
      'byBranch', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'branchId', b.branch_id, 'sold', b.sold, 'paid', b.paid, 'toYou', b.to_you)
                 order by b.first_day, b.first_posted)
          from (select s.branch_id, count(*) as sold, sum(s.paid) as paid,
                       sum(s.to_you) as to_you, min(s.entry_date) as first_day,
                       min(s.posted_at) as first_posted
                  from sales as s
                 group by s.branch_id) as b), '[]'::jsonb))
      from due as d
  );
end;
$$;

comment on function public.school_statement(uuid, text) is
  'A school''s month on its Money page in one read: the balance due from Paystack before and after, each entry, the totals and the sales by branch.';

-- The console's Finance overview for one month, from DriveRush's book: does
-- it balance, the month's figures, today's balances, and the payouts whose
-- amount differs from what the books expected (of the latest 500). Null
-- before DriveRush's first entry.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   public (security invoker: row level security keeps DriveRush's
--          book and the payouts to staff)
-- Callers: DriveRush console (session)
create or replace function public.finance_overview(p_month text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_first date;
  v_last date;
  v_book uuid;
  v_today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_month' using errcode = '22023';
  end if;
  v_first := (p_month || '-01')::date;
  v_last := (v_first + interval '1 month' - interval '1 day')::date;
  select b.id into v_book from public.ledger_books as b where b.school_id is null;
  if v_book is null then
    return null;
  end if;

  return (
    with tb as (
      select t.code, t.debit_kes, t.credit_kes, t.balance_kes
        from public.ledger_trial_balance(v_book, v_today) as t
    ),
    m as (
      select x.code, sum(x.debit_kes) as debit_kes, sum(x.credit_kes) as credit_kes
        from public.ledger_monthly(v_book, v_first, v_last) as x
       group by x.code
    ),
    payouts as (
      select s.id, s.paystack_id, s.school_id, sc.name as school, s.amount_kes,
             s.fees_kes, s.expected_kes, s.settled_on, s.status,
             s.entry_id is not null as posted
        from public.paystack_settlements as s
        left join public.schools as sc on sc.id = s.school_id
       order by s.settled_on desc
       limit 500
    )
    select jsonb_build_object(
      'balanced', (select coalesce(sum(debit_kes), 0) = coalesce(sum(credit_kes), 0) from tb),
      'figures', jsonb_build_object(
        'sold', coalesce((select credit_kes from m where code = '2010'), 0),
        'earnedPasses', coalesce((select credit_kes - debit_kes from m where code = '4010'), 0),
        'earnedFees', coalesce((select credit_kes - debit_kes from m where code = '4020'), 0),
        'refunds', coalesce((select debit_kes - credit_kes from m where code = '4090'), 0),
        'fees', coalesce((select debit_kes - credit_kes from m where code = '5010'), 0),
        'chargebacks', coalesce((select debit_kes - credit_kes from m where code = '5020'), 0),
        'unearned', coalesce((select balance_kes from tb where code = '2010'), 0),
        'atPaystack', coalesce((select balance_kes from tb where code = '1020'), 0),
        'bank', coalesce((select balance_kes from tb where code = '1010'), 0)),
      'mismatched', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'paystack_id', p.paystack_id, 'school_id', p.school_id,
                 'school', p.school, 'amount_kes', p.amount_kes, 'fees_kes', p.fees_kes,
                 'expected_kes', p.expected_kes, 'settled_on', p.settled_on,
                 'status', p.status, 'posted', p.posted)
                 order by p.settled_on desc)
          from payouts as p
         where p.expected_kes is not null
           and abs(p.expected_kes - p.amount_kes) >= 0.01), '[]'::jsonb))
  );
end;
$$;

comment on function public.finance_overview(text) is
  'The console''s Finance overview for a month in one read: balanced or not, the month''s figures, today''s balances, payouts that differ from the books.';

-- Where a book's money is today, whatever month a page shows (owner,
-- 2026-12-17: the owner's Money page and the console's Finance pages always
-- say both): everything Paystack has paid to the bank so far (1010), what
-- Paystack holds and still owes (1020), and the latest payout. A school's
-- book, or DriveRush's own for a null school. Zeros before the book's first
-- entry, and for a book the caller may not read (row level security hides
-- its lines), so a page can always show the two figures.
--
-- Access:  authenticated (the school's owner; staff: any book)
-- Guard:   public (security invoker: row level security picks the book)
-- Callers: school dashboard (session), DriveRush console (session)
create or replace function public.money_now(p_school_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with book as (
    select b.id from public.ledger_books as b
     where b.school_id is not distinct from p_school_id
  ),
  tb as (
    select t.code, t.balance_kes
      from book, public.ledger_trial_balance(book.id, (now() at time zone 'Africa/Nairobi')::date) as t
     where t.code in ('1010', '1020')
  ),
  last_payout as (
    select j.entry_date, sum(l.debit_kes - l.credit_kes) as amount_kes
      from book
      join public.journal_entries as j on j.book_id = book.id and j.kind = 'payout'
      join public.journal_lines as l on l.entry_id = j.id
      join public.ledger_accounts as a on a.id = l.account_id and a.code = '1010'
     group by j.id, j.entry_date, j.posted_at
     order by j.entry_date desc, j.posted_at desc
     limit 1
  )
  select jsonb_build_object(
    'paidToBank', coalesce((select balance_kes from tb where code = '1010'), 0),
    'owed', coalesce((select balance_kes from tb where code = '1020'), 0),
    'lastPayoutOn', (select entry_date from last_payout),
    'lastPayoutKes', (select amount_kes from last_payout));
$$;

comment on function public.money_now(uuid) is
  'Where a book''s money is today: paid to the bank so far, what Paystack still owes, the latest payout. A school''s book, or DriveRush''s for null.';

-- A school's earnings this month and last (Nairobi's months): what reached
-- it after Paystack's fee and how many learners paid, from its succeeded
-- payments. The dashboard's tiles; the list beside them reads the latest
-- few rows only.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (through school_earnings: is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function public.school_earnings_totals(p_school_id uuid)
returns table (
  this_month_kes numeric,
  this_month_learners integer,
  last_month_kes numeric,
  last_month_learners integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with months as (
    select date_trunc('month', now() at time zone 'Africa/Nairobi')::date as this_month
  ),
  paid as (
    select date_trunc('month', e.paid_at at time zone 'Africa/Nairobi')::date as month,
           e.net_kes
      from months as m,
           public.school_earnings(
             p_school_id, null,
             (m.this_month - interval '1 month')::timestamp at time zone 'Africa/Nairobi',
             null) as e
     where e.status = 'succeeded'
  )
  select coalesce(sum(p.net_kes) filter (where p.month = m.this_month), 0),
         (count(*) filter (where p.month = m.this_month))::integer,
         coalesce(sum(p.net_kes) filter (where p.month = (m.this_month - interval '1 month')::date), 0),
         (count(*) filter (where p.month = (m.this_month - interval '1 month')::date))::integer
    from months as m
    left join paid as p on true
   group by m.this_month;
$$;

comment on function public.school_earnings_totals(uuid) is
  'A school''s earnings this month and last (Nairobi), net of Paystack''s fee, and how many learners paid.';

revoke all on function public.school_statement(uuid, text) from public;
revoke all on function public.finance_overview(text) from public;
revoke all on function public.money_now(uuid) from public;
revoke all on function public.school_earnings_totals(uuid) from public;
