SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.ledger_record_settlement (
  p_paystack_id     text,
  p_subaccount_code text,
  p_amount_kes      numeric,
  p_fees_kes        numeric,
  p_settled_on      date,
  p_status          text,
  p_payment_refs    text[],
  p_raw             jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.recorded_settlements (
  p_ids text[]
)
  RETURNS text[]
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select coalesce(array_agg(distinct s.paystack_id), '{}')
    from public.paystack_settlements as s
   where s.paystack_id = any (coalesce(p_ids, '{}'))
     and s.status = 'success'
     and cardinality(s.payment_refs) > 0;
$function$;
