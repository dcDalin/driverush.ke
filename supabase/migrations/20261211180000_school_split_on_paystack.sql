-- A school's split on Paystack, and no students before it takes payments
-- (owner, 2026-12-11; docs/schools/payments.md, The split on Paystack).
-- The live subaccount carries the school's deal as its percentage_charge
-- (school_payment_settings.split_percent records what Paystack holds; the
-- payments function sets it through paystack_splits_due and
-- record_paystack_split). A school adds, invites and enrols no one until a
-- bank DriveRush approved is live (private.school_takes_payments).
SET local check_function_bodies = off;

-- ── supabase/schemas/billing/tables/school_payment_settings.sql
alter table public.school_payment_settings
  add column split_percent integer check (split_percent is null or split_percent between 0 and 100),
  add column split_set_at timestamptz;

-- ── supabase/schemas/billing/functions/school_deals.sql

-- Whether a school takes students and their payments now (owner,
-- 2026-12-11): its passes are on and a bank DriveRush approved is live. The
-- bank's Paystack subaccount is made with the school's deal as its split
-- (the payments function keeps it in step), so until then the school adds,
-- invites and enrols no one (`payments_not_ready`).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_student, school_add_students, school_resend_student_invite, school_enrol_self_joined
create or replace function private.school_takes_payments(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_payment_settings as ps
     where ps.school_id = p_school_id
       and ps.is_active
       and ps.paystack_subaccount_code is not null
  );
$$;

-- The live subaccounts whose split on Paystack is not the school's deal
-- today (owner, 2026-12-11): a new live bank (split unknown), a deal that
-- changed or started. The payments function sets each one's
-- percentage_charge to the deal's percentage and records it
-- (record_paystack_split). One school, or every school when null.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (bank-set, bank-review, split-sync, /jobs daily)
create or replace function private.paystack_splits_due(p_school_id uuid default null)
returns table (school_id uuid, subaccount_code text, percent integer)
language sql
stable
security definer
set search_path = ''
as $$
  select ps.school_id, ps.paystack_subaccount_code, private.deal_percent(ps.school_id)
    from public.school_payment_settings as ps
   where ps.paystack_subaccount_code is not null
     and (p_school_id is null or ps.school_id = p_school_id)
     and ps.split_percent is distinct from private.deal_percent(ps.school_id)
   order by ps.school_id;
$$;

-- Paystack now holds p_percent as this subaccount's split: recorded, if it
-- is still the school's live one (a bank replaced meanwhile is not).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (after Paystack said yes)
create or replace function private.record_paystack_split(
  p_school_id uuid,
  p_subaccount_code text,
  p_percent integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.school_payment_settings
     set split_percent = p_percent, split_set_at = now()
   where school_id = p_school_id
     and paystack_subaccount_code = p_subaccount_code;
  return found;
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (a new subaccount's split)
create or replace function public.school_deal_percent(p_school_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select private.deal_percent(p_school_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (bank-set, bank-review, split-sync, /jobs daily)
create or replace function public.paystack_splits_due(p_school_id uuid default null)
returns table (school_id uuid, subaccount_code text, percent integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.paystack_splits_due(p_school_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (after Paystack said yes)
create or replace function public.record_paystack_split(
  p_school_id uuid,
  p_subaccount_code text,
  p_percent integer
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.record_paystack_split(p_school_id, p_subaccount_code, p_percent);
$$;

revoke all on function private.school_takes_payments(uuid) from public;

grant execute on function private.school_takes_payments(uuid) to service_role;

revoke all on function private.paystack_splits_due(uuid) from public;

grant execute on function private.paystack_splits_due(uuid) to service_role;

revoke all on function private.record_paystack_split(uuid, text, integer) from public;

grant execute on function private.record_paystack_split(uuid, text, integer) to service_role;

revoke all on function public.school_deal_percent(uuid) from public;

grant execute on function public.school_deal_percent(uuid) to service_role;

revoke all on function public.paystack_splits_due(uuid) from public;

grant execute on function public.paystack_splits_due(uuid) to service_role;

revoke all on function public.record_paystack_split(uuid, text, integer) from public;

grant execute on function public.record_paystack_split(uuid, text, integer) to service_role;

comment on function private.school_takes_payments(uuid) is
  'Whether a school takes students and payments: passes on and a bank DriveRush approved live.';

comment on function private.paystack_splits_due(uuid) is
  'Live subaccounts whose split on Paystack is not the school''s deal today.';

comment on function private.record_paystack_split(uuid, text, integer) is
  'Records the split Paystack now holds for a school''s live subaccount.';

comment on function public.school_deal_percent(uuid) is
  'The Edge Function''s way in to deal_percent (service role only).';

comment on function public.paystack_splits_due(uuid) is
  'The Edge Function''s way in to paystack_splits_due (service role only).';

comment on function public.record_paystack_split(uuid, text, integer) is
  'The Edge Function''s way in to record_paystack_split (service role only).';


-- ── supabase/schemas/billing/functions/school_passes.sql

-- Staff approve or turn down the bank an owner asked for. Approving makes it
-- the live one and returns the subaccount it replaces; turning down clears it
-- (with a note the owner reads) and returns that one. Either way the returned
-- subaccount is for the server to switch off on Paystack.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_review_bank(
  p_school_id uuid,
  p_approve boolean,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.school_payment_settings;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_settings from public.school_payment_settings as ps
   where ps.school_id = p_school_id for update;
  if v_settings.pending_subaccount_code is null then
    raise exception 'nothing_to_review' using errcode = 'P0001';
  end if;
  if coalesce(p_approve, false) then
    update public.school_payment_settings
       set paystack_subaccount_code = v_settings.pending_subaccount_code,
           bank_label = v_settings.pending_bank_label,
           account_name = v_settings.pending_account_name,
           pending_subaccount_code = null, pending_bank_label = null,
           pending_account_name = null, requested_at = null,
           reviewed_by = auth.uid(), reviewed_at = now(), review_note = null,
           -- The new subaccount's split is the payments function's to set
           -- and record (paystack_splits_due), right after this.
           split_percent = null, split_set_at = null,
           updated_by = auth.uid()
     where school_id = p_school_id;
    perform private.audit(p_school_id, 'bank_reviewed',
                          p_detail => jsonb_build_object('approved', true));
    perform private.queue_email('bank_decision', (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
      jsonb_build_object('school', (select s.name from public.schools as s where s.id = p_school_id),
                         'approved', true, 'bank', v_settings.pending_bank_label, 'note', null),
      p_school_id);
    return v_settings.paystack_subaccount_code;
  end if;
  update public.school_payment_settings
     set pending_subaccount_code = null, pending_bank_label = null,
         pending_account_name = null, requested_at = null,
         reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = coalesce(nullif(btrim(p_note), ''), 'Not approved. Call DriveRush.'),
         updated_by = auth.uid()
   where school_id = p_school_id;
  perform private.audit(p_school_id, 'bank_reviewed',
                        p_detail => jsonb_build_object('approved', false));
  perform private.queue_email('bank_decision', (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = p_school_id),
                       'approved', false, 'bank', v_settings.pending_bank_label,
                       'note', nullif(btrim(coalesce(p_note, '')), '')),
    p_school_id);
  return v_settings.pending_subaccount_code;
end;
$$;

-- DriveRush staff set a school's passes directly: its code, and (when given)
-- a bank already checked with the school, live at once. With no subaccount
-- the bank stays as it is (a code or on/off change). Returns the subaccount
-- the new one replaces, for the server to switch off on Paystack.
--
-- Access:  authenticated (DriveRush su or admin; a new bank: su only)
-- Guard:   admin (private.is_staff; private.is_su for a subaccount)
-- Callers: DriveRush console (session); the seed
create or replace function private.admin_set_school_payments(
  p_school_id uuid,
  p_code text,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text,
  p_is_active boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
  v_new text := nullif(btrim(coalesce(p_subaccount_code, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- A bank set by DriveRush itself, with no owner's request and no second
  -- look, is for su only (the pen test, 2026-11-28); admins review the
  -- owner's request instead. A code change is any staff's.
  if v_new is not null and not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select ps.paystack_subaccount_code into v_old
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  insert into public.school_payment_settings as ps (
    school_id, code, price_kes, paystack_subaccount_code, bank_label, account_name,
    is_active, updated_by, reviewed_by, reviewed_at
  ) values (
    p_school_id, upper(btrim(p_code)), greatest(700, private.school_min_price(p_school_id)), v_new,
    nullif(btrim(p_bank_label), ''), nullif(btrim(coalesce(p_account_name, '')), ''),
    coalesce(p_is_active, true), auth.uid(),
    case when v_new is not null then auth.uid() end,
    case when v_new is not null then now() end
  )
  on conflict (school_id) do update
    set code = excluded.code,
        paystack_subaccount_code = coalesce(v_new, ps.paystack_subaccount_code),
        bank_label = case when v_new is not null then excluded.bank_label
                          else ps.bank_label end,
        account_name = case when v_new is not null then excluded.account_name
                            else ps.account_name end,
        reviewed_by = coalesce(excluded.reviewed_by, ps.reviewed_by),
        reviewed_at = coalesce(excluded.reviewed_at, ps.reviewed_at),
        -- A new subaccount: its split is set and recorded by the payments
        -- function right after (paystack_splits_due).
        split_percent = case when v_new is not null and v_new is distinct from ps.paystack_subaccount_code
                             then null else ps.split_percent end,
        split_set_at = case when v_new is not null and v_new is distinct from ps.paystack_subaccount_code
                            then null else ps.split_set_at end,
        is_active = excluded.is_active,
        updated_by = excluded.updated_by;
  return case when v_new is not null and v_old is distinct from v_new then v_old end;
end;
$$;

-- ── supabase/schemas/billing/functions/self_enrolment.sql

-- The school takes a learner who joined by themselves on as its own
-- student: from their next pass they pay the school's price, with no
-- self-enrolment fee. Once only; the learner is told.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_enrol_self_joined(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'active' or v_link.source <> 'school_code'
     or v_link.school_enrolled_at is not null then
    raise exception 'not_self_joined' using errcode = 'P0001';
  end if;
  if not private.school_takes_payments(v_link.school_id) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;
  update public.school_student_links
     set school_enrolled_at = now(), school_enrolled_by = auth.uid()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'student_enrolled', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id,
                        p_detail => jsonb_build_object('price_kes',
                          (select ps.price_kes from public.school_payment_settings as ps
                            where ps.school_id = v_link.school_id)));
end;
$$;

-- ── supabase/schemas/students/functions/school_students.sql

-- Invites a learner's email to a branch and returns the link id. The link is
-- always pending: the learner joins by paying the school's pass on DriveRush
-- (owner, 2026-11-30; private.settle_payment enrols them). Adding an email
-- already enrolled with this school is refused (already_linked); one still
-- waiting is sent again (private.invite_resend limits) and renewed for 30
-- days. A school
-- invites at most private.student_invite_daily_cap() new students in a
-- Nairobi day (invite_limit). A school adds no one until it takes payments
-- (payments_not_ready: an approved bank, private.school_takes_payments).
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch: owner or admin of the branch, school active)
-- Callers: school dashboard (session)
create or replace function private.school_add_student(p_branch_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_branch public.school_branches;
  v_link_id uuid;
  v_open public.school_student_links;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_branch from public.school_branches where id = p_branch_id;
  if v_branch.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not v_branch.is_active then
    raise exception 'branch_inactive' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_branch.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  -- No students before the school takes payments (owner, 2026-12-11): a
  -- bank DriveRush approved, with the deal's split on Paystack.
  if not private.school_takes_payments(v_branch.school_id) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;

  -- Already open with this school: an enrolment is refused (nothing to
  -- send); a waiting invite is sent again, within the limits, and renewed.
  select * into v_open from public.school_student_links
   where school_id = v_branch.school_id and email = v_email and status in ('pending', 'active')
   for update;
  if v_open.status = 'active' then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  if v_open.id is not null then
    perform private.invite_resend(v_open.last_sent_at, v_open.sent_count);
    update public.school_student_links
       set expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_open.id;
    perform private.audit(v_branch.school_id, 'invite_resent', v_open.branch_id, v_open.id);
    perform private.email_student_invite(v_open.id);
    return v_open.id;
  end if;

  -- A school invites at most so many new students a day (each one is an
  -- email to any address): the pen test, 2026-11-28.
  if (select count(*) from public.school_student_links as l
       where l.school_id = v_branch.school_id
         and l.added_at >= private.nairobi_day_start(now()))
     >= private.student_invite_daily_cap() then
    raise exception 'invite_limit' using errcode = 'P0001';
  end if;

  -- Always an invite, never an enrolment that starts by itself (owner,
  -- 2026-11-28/30): the learner says yes by paying before the school sees
  -- their progress, and the school is never told whether an email has an
  -- account (no user_id until the learner pays).
  -- Added in a class at once (school_add_students sets the batch) or alone.
  insert into public.school_student_links (school_id, branch_id, email, added_by, source)
  values (v_branch.school_id, p_branch_id, v_email, auth.uid(),
          case when coalesce(current_setting('driverush.audit_bulk', true), '') <> ''
               then 'bulk'::public.enrolment_source else 'invite' end)
  returning id into v_link_id;
  perform private.audit(v_branch.school_id, 'student_invited', p_branch_id, v_link_id);
  perform private.email_student_invite(v_link_id);

  return v_link_id;
end;
$$;

-- ── supabase/schemas/students/functions/student_months.sql

-- Adds many students to one branch at once: each email as
-- school_add_student would, one answer per email (invited, or why not).
-- At most 200 a time; repeated emails count once; answers in the order given.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   school (private.can_manage_branch, as school_add_student)
-- Callers: school dashboard (session)
create or replace function private.school_add_students(p_branch_id uuid, p_emails text[])
returns table (email text, link_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_link uuid;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_emails, 1), 0) = 0 then
    raise exception 'no_emails' using errcode = 'P0001';
  end if;
  if array_length(p_emails, 1) > 200 then
    raise exception 'too_many_emails' using errcode = 'P0001';
  end if;
  -- Said once for the whole list, not once an email (owner, 2026-12-11).
  if not private.school_takes_payments(
    (select b.school_id from public.school_branches as b where b.id = p_branch_id)) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;
  -- One batch (owner, 2026-11-30): each link's source is 'bulk', and each
  -- student's audit row carries the batch, so a notification can stand for
  -- the whole class. Local to this transaction.
  perform set_config('driverush.audit_bulk', gen_random_uuid()::text, true);
  -- In the order they were given, each email once.
  for v_email in
    select x.e
      from (select lower(btrim(u.e)) as e, min(u.n) as first
              from unnest(p_emails) with ordinality as u(e, n)
             where btrim(u.e) <> ''
             group by lower(btrim(u.e))) as x
     order by x.first
  loop
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      email := v_email; link_id := null; outcome := 'bad_email';
      return next;
      continue;
    end if;
    begin
      v_link := private.school_add_student(p_branch_id, v_email);
      email := v_email; link_id := v_link; outcome := 'invited';
    exception when sqlstate 'P0001' then
      email := v_email; link_id := null; outcome := sqlerrm;
    end;
    return next;
  end loop;
  perform set_config('driverush.audit_bulk', '', true);
end;
$$;

-- ── supabase/schemas/students/functions/invite_resend.sql

-- Sends a student's invite again: renews it for 7 days and returns what the
-- email needs. Only a link still waiting.
--
-- Access:  authenticated (school owner or admin of the link's branch, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_resend_student_invite(p_link_id uuid)
returns table (email text, branch_name text, school_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  -- An invite asks them to pay: not while the school takes no payments.
  if not private.school_takes_payments(v_link.school_id) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_link.last_sent_at, v_link.sent_count);
  update public.school_student_links
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'invite_resent', v_link.branch_id, p_link_id);
  perform private.email_student_invite(p_link_id);
  return query
    select v_link.email::text, b.name, s.name
      from public.school_branches as b
      join public.schools as s on s.id = b.school_id
     where b.id = v_link.branch_id;
end;
$$;
