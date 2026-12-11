-- The bell's "(school) invites you" opens the school's pay page,
-- /pass?invite=<link>, as the invite email's button does (owner,
-- 2026-12-11); it opened /account/schools. Only the link changes.

-- ── supabase/schemas/notifications/functions/notify.sql
create or replace function private.route_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school text;
  v_link public.school_student_links;
  v_student text;
  v_branch text;
  v_actor text;
  v_subject text;
  v_params jsonb;
  -- What a learner (or someone invited onto a team) is told: never who in
  -- the school did it, whose name may be their email (owner, 2026-12-01).
  v_learner_params jsonb;
  v_base text := '/school/' || new.school_id::text;
  v_dedupe text := 'ev:' || new.id::text;
  v_kind text;
  v_learner uuid;
  v_school_people public.school_role[] := array['owner', 'admin']::public.school_role[];
begin
  select s.name into v_school from public.schools as s where s.id = new.school_id;
  if new.student_link_id is not null then
    select * into v_link from public.school_student_links where id = new.student_link_id;
    v_student := coalesce(private.person_name(v_link.user_id), v_link.email::text);
  end if;
  select b.name into v_branch from public.school_branches as b where b.id = new.branch_id;
  v_actor := case when new.actor_role = 'staff' then 'DriveRush'
                  else private.person_name(new.actor_id) end;
  v_subject := coalesce(private.person_name(new.subject_user_id), new.detail ->> 'email');
  v_params := jsonb_strip_nulls(jsonb_build_object(
    'school', v_school, 'student', v_student, 'branch', v_branch, 'actor', v_actor,
    'admin', v_subject, 'ends', new.detail ->> 'ends_at',
    'price', (new.detail ->> 'price_kes')::integer, 'role', new.detail ->> 'role',
    'fee', nullif((new.detail ->> 'self_enrol_fee_kes')::integer, 0),
    -- A self-joined learner who left the branch: given the school's first.
    'assigned', nullif(new.detail ->> 'branch_choice' = 'assigned', false)));
  v_learner_params := v_params - 'actor';

  case new.action
    when 'student_invited' then
      perform private.notify(p.user_id, 'student_invited', new.school_id, v_params,
                             v_base || '/students?tab=manage',
                             coalesce('bulk:' || (new.detail ->> 'bulk'), v_dedupe),
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      -- A learner who already has an account with that email hears in the
      -- app too (they get the invite email in any case). Like the email, it
      -- opens the school's pay page (owner, 2026-12-11).
      select u.id into v_learner from auth.users as u
       where u.email::extensions.citext = v_link.email and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'school_invited_you', null, v_learner_params,
                             '/pass?invite=' || new.student_link_id::text,
                             'invite:' || new.student_link_id::text,
                             null, new.id, new.student_link_id);
    when 'learner_joined', 'pass_renewed' then
      v_kind := case when new.action = 'pass_renewed' then 'pass_renewed'
                     when new.detail ->> 'source' = 'school_code' then 'learner_self_joined'
                     else 'learner_joined' end;
      perform private.notify(p.user_id, v_kind, new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'pass_started', null, v_learner_params,
                             '/model-town-board/levels', v_dedupe, null, new.id, new.student_link_id);
    when 'student_enrolled' then
      -- A learner who joined by themselves, taken on as the school's own
      -- (owner, 2026-12-05): their next pass has no self-enrolment fee.
      perform private.notify(new.subject_user_id, 'enrolled_by_school', null, v_learner_params,
                             '/pass', v_dedupe, null, new.id, new.student_link_id);
    when 'student_moved' then
      perform private.notify(p.user_id, 'student_moved', new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'moved_branch', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'student_released' then
      perform private.notify(p.user_id, 'student_released', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'released_by_school', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'learner_left' then
      perform private.notify(p.user_id, 'learner_left', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
    when 'admin_invited' then
      -- Someone with an account sees the invite on the bell too.
      select u.id into v_learner from auth.users as u
       where u.email::text = new.detail ->> 'email' and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'team_invite', null,
                             v_learner_params || jsonb_build_object('role', 'admin'),
                             '/school?all', v_dedupe, null, new.id);
    when 'admin_joined', 'admin_declined', 'admin_left' then
      perform private.notify(p.user_id, new.action::text, new.school_id, v_params,
                             v_base || '/team', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'owner_changed' then
      perform private.notify(s.user_id, 'school_handed_over', new.school_id, v_params,
                             '/console/schools/' || new.school_id::text, v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_sent' then
      perform private.notify(s.user_id, 'bank_to_check', new.school_id, v_params,
                             '/console/payments', v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_reviewed' then
      perform private.notify(p.user_id,
                             case when (new.detail ->> 'approved')::boolean then 'bank_approved' else 'bank_refused' end,
                             new.school_id, v_params, v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'deal_set' then
      -- DriveRush set what it keeps of each pass (owner, 2026-12-03; a
      -- percentage since 2026-12-06): the owner hears, and reads it on the
      -- Agreement page.
      perform private.notify(p.user_id, 'deal_changed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               'percent', (new.detail ->> 'percent')::integer,
                               'starts', new.detail ->> 'starts_on', 'ends', new.detail ->> 'ends_on')),
                             v_base || '/agreement', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'price_changed' then
      perform private.notify(p.user_id, 'price_changed', new.school_id, v_params,
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    when 'branch_created', 'branch_updated' then
      perform private.notify(p.user_id, 'branch_changed', new.school_id, v_params,
                             v_base || '/branches', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    else
      null;
  end case;
  return null;
end;
$$;
