-- ===================================================
-- FUNCTIONS: joining a school by yourself (owner, 2026-12-05)
-- ===================================================
-- A learner can find any school that takes payments on /pass
-- (pass_school_search) and pay its pass without the school's invite. The
-- school did not bring them, so DriveRush charges a self-enrolment fee on top
-- of the school's price (limits.self_enrol_fee_kes of the school_pass plan,
-- KES 200), on every pass, until the school enrols them as its own student
-- (school_enrol_self_joined). The school's share is untouched: DriveRush
-- leaves self_enrol_paystack_cover_kes (KES 6) of the fee with the school,
-- which pays Paystack's fee on the whole payment (bearer: subaccount).

-- The self-enrolment fee and the part of it left with the school for
-- Paystack's fee, from the school_pass plan.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; reads the public plans)
-- Callers: self_enrol_fee_for, start_pass_checkout
create or replace function private.self_enrol_fee()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (p.limits ->> 'self_enrol_fee_kes')::integer
                     from public.plans as p where p.code = 'school_pass'), 0);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; reads the public plans)
-- Callers: start_pass_checkout
create or replace function private.self_enrol_cover()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(private.self_enrol_fee(),
               coalesce((select (p.limits ->> 'self_enrol_paystack_cover_kes')::integer
                           from public.plans as p where p.code = 'school_pass'), 0));
$$;

-- The self-enrolment fee a learner pays on a school's pass: none when the
-- school brought them (an invite, pending or lapsed, as settle_payment takes
-- it up; an enrolment the school made; or a self-joined learner the school
-- has since enrolled as its own), otherwise the plan's fee.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, pass_school_by_code, my_pass_offers
create or replace function private.self_enrol_fee_for(
  p_school_id uuid,
  p_user_id uuid,
  p_email extensions.citext
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (
           select 1 from public.school_student_links as l
            where l.school_id = p_school_id
              and ((l.status = 'active' and l.user_id = p_user_id
                    and (l.source <> 'school_code' or l.school_enrolled_at is not null))
                   or (l.status = 'pending'
                       and (l.user_id = p_user_id or l.email = p_email)))
         ) then 0
         else private.self_enrol_fee() end;
$$;

-- The schools a learner can join on /pass, found by name or code as they
-- type: only schools that are public and take payments, at most 8, the
-- exact code first, then names that start with the words, then the rest.
-- Nothing typed yet lists the first of them by name (owner, 2026-12-05:
-- the dropdown shows schools as it opens), and one letter already searches.
-- No price (it shows once they pick one, fee included).
--
-- Access:  authenticated (any signed-in learner)
-- Guard:   public (a paying school's name, code, towns and logo, nothing else)
-- Callers: /api/pass-schools (server, learner session)
create or replace function private.pass_school_search(p_query text)
returns table (
  school_id uuid,
  school_name text,
  code text,
  towns text[],
  logo text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_like text;
begin
  if char_length(v_q) > 60 then
    return;
  end if;
  v_like := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select s.id, s.name, ps.code::text,
           coalesce((select array_agg(distinct b.town order by b.town)
                       from public.school_branches as b
                      where b.school_id = s.id and b.is_active and b.town is not null), '{}'::text[]),
           p.logo ->> 'path'
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id and s.status = 'active'
      left join public.school_profiles as p on p.school_id = s.id
     where ps.is_active
       and ps.paystack_subaccount_code is not null
       and (ps.code::text ilike v_like || '%' or s.name ilike '%' || v_like || '%')
       and private.is_active_school(s.id)
       -- A school whose owner has not accepted its deal in force takes no
       -- new students (owner, 2026-12-11): not offered.
       and private.school_deal_accepted(s.id)
     order by upper(ps.code::text) = upper(v_q) desc,
              s.name ilike v_like || '%' desc,
              s.name
     limit 8;
end;
$$;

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
  perform private.assert_school_takes_students(v_link.school_id);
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

-- Access:  authenticated (any signed-in learner)
-- Guard:   public (the private body returns only paying schools' public details)
-- Callers: /api/pass-schools (server, learner session)
create or replace function public.pass_school_search(p_query text)
returns table (
  school_id uuid,
  school_name text,
  code text,
  towns text[],
  logo text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.pass_school_search(p_query);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_enrol_self_joined(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_enrol_self_joined(p_link_id);
$$;

revoke all on function private.self_enrol_fee() from public;
revoke all on function private.self_enrol_cover() from public;
revoke all on function private.self_enrol_fee_for(uuid, uuid, extensions.citext) from public;
revoke all on function private.pass_school_search(text) from public;
revoke all on function public.pass_school_search(text) from public;
revoke all on function private.school_enrol_self_joined(uuid) from public;
revoke all on function public.school_enrol_self_joined(uuid) from public;
grant execute on function private.self_enrol_fee() to service_role;
grant execute on function private.self_enrol_cover() to service_role;
grant execute on function private.self_enrol_fee_for(uuid, uuid, extensions.citext) to service_role;
grant execute on function private.pass_school_search(text) to service_role;
grant execute on function public.pass_school_search(text) to service_role;
grant execute on function private.school_enrol_self_joined(uuid) to service_role;
grant execute on function public.school_enrol_self_joined(uuid) to service_role;

comment on function private.self_enrol_fee() is
  'The self-enrolment fee on a school pass the school did not bring (school_pass plan limits).';
comment on function private.self_enrol_cover() is
  'The part of the self-enrolment fee left with the school for Paystack''s fee on it.';
comment on function private.self_enrol_fee_for(uuid, uuid, extensions.citext) is
  'The self-enrolment fee a learner pays on a school''s pass: none if the school invited or enrolled them.';
comment on function private.pass_school_search(text) is
  'Learner: schools that take payments, by name or code, at most 8 (name, code, towns, logo).';
comment on function public.pass_school_search(text) is
  'Learner: schools that take payments, by name or code, at most 8 (name, code, towns, logo).';
comment on function private.school_enrol_self_joined(uuid) is
  'School: takes a self-joined learner on as its own student; their next pass has no self-enrolment fee.';
comment on function public.school_enrol_self_joined(uuid) is
  'School: takes a self-joined learner on as its own student; their next pass has no self-enrolment fee.';
