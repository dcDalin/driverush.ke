-- Record an older payout completes one the import left pending (owner,
-- 2026-12-15): a payout the import saw before the Paystack switch, while
-- Paystack still had it pending, is posted by hand instead of refused as
-- already recorded; a paid one still is.

SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.admin_record_payout (
  p_school_id    uuid,
  p_business     text,
  p_paystack_id  text,
  p_settled_on   date,
  p_amount_kes   numeric,
  p_payment_refs text[]
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_since timestamptz := private.paystack_since();
  v_refs text[];
  v_code text;
  v_id uuid;
  v_was text;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.paystack_businesses as b
                  where b.id = btrim(coalesce(p_business, '')) and b.since < v_since) then
    raise exception 'not_an_older_business' using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_paystack_id, '')) !~ '^[0-9]{3,20}$' then
    raise exception 'invalid_payout' using errcode = '22023';
  end if;
  if p_settled_on is null or p_settled_on > private.nairobi_date(now()) then
    raise exception 'future_date' using errcode = 'P0001';
  end if;
  if p_amount_kes is null or p_amount_kes <= 0 or p_amount_kes <> round(p_amount_kes, 2) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if p_school_id is not null and not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select array_agg(distinct btrim(r)) into v_refs
    from unnest(coalesce(p_payment_refs, '{}')) as r
   where nullif(btrim(r), '') is not null;
  if coalesce(array_length(v_refs, 1), 0) = 0 then
    raise exception 'payments_required' using errcode = 'P0001';
  end if;
  -- Every payment it paid out is one of ours, made on the older business,
  -- and (for a school's payout) the school's.
  if exists (
    select 1 from unnest(v_refs) as r
     where not exists (
       select 1 from public.payments as p
        where p.provider = 'paystack' and p.provider_ref = r
          and p.created_at < v_since
          and (p_school_id is null or p.school_id = p_school_id))) then
    raise exception 'unknown_payment' using errcode = 'P0001';
  end if;
  -- Only a paid payout is in the books; a pending one is completed below
  -- (ledger_record_settlement brings it up to date and posts it once).
  select s.status into v_was from public.paystack_settlements as s
   where s.paystack_id = btrim(p_paystack_id)
     and s.school_id is not distinct from p_school_id;
  if v_was = 'success' then
    raise exception 'already_recorded' using errcode = 'P0001';
  end if;
  if p_school_id is not null then
    -- The school's subaccount on the older business (the payout came to it).
    select sa.code into v_code from public.school_subaccounts as sa
     where sa.school_id = p_school_id and sa.made_at < v_since
     order by sa.made_at desc limit 1;
    v_code := coalesce(v_code, 'ACCT_older_business');
  end if;
  v_id := private.ledger_record_settlement(
    btrim(p_paystack_id), v_code, p_amount_kes, 0, p_settled_on, 'success', v_refs,
    jsonb_build_object('source', 'by_hand', 'business', btrim(p_business), 'by', auth.uid()));
  if (select s.school_id from public.paystack_settlements as s where s.id = v_id)
       is distinct from p_school_id then
    raise exception 'unknown_payment' using errcode = 'P0001';
  end if;
  perform private.platform_audit('older_payout_recorded', jsonb_build_object(
    'settlement_id', v_id, 'school_id', p_school_id, 'business', btrim(p_business),
    'paystack_id', btrim(p_paystack_id), 'amount_kes', p_amount_kes, 'settled_on', p_settled_on,
    'was', v_was));
  return v_id;
end;
$function$;
