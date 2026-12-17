SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.money_now (
  p_school_id uuid
)
  RETURNS jsonb
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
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
$function$;

REVOKE ALL ON FUNCTION "public"."money_now"(uuid) FROM PUBLIC, "anon";

COMMENT ON FUNCTION "public"."money_now"(uuid) IS 'Where a book''s money is today: paid to the bank so far, what Paystack still owes, the latest payout. A school''s book, or DriveRush''s for null.';

GRANT EXECUTE ON FUNCTION "public"."money_now"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."money_now"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."money_now"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."money_now"(uuid) TO "service_role";
