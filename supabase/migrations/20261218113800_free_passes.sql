SET local check_function_bodies = off;

ALTER TABLE "public"."outbound_emails"
  DROP CONSTRAINT "outbound_emails_kind_check";

CREATE TABLE "public"."free_pass_invites" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "email"           extensions.citext        NOT NULL,
  "full_name"       text,
  "months"          integer                  NOT NULL DEFAULT 3,
  "note"            text                     NOT NULL,
  "status"          public.invite_status     NOT NULL DEFAULT 'pending'::public.invite_status,
  "invited_by"      uuid,
  "sent_count"      smallint                 NOT NULL DEFAULT 1,
  "last_sent_at"    timestamp with time zone NOT NULL DEFAULT now(),
  "created_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "closed_at"       timestamp with time zone,
  "accepted_by"     uuid,
  "subscription_id" uuid,
  CONSTRAINT "free_pass_invites_check" CHECK (((status = 'pending'::public.invite_status) = (closed_at IS NULL))),
  CONSTRAINT "free_pass_invites_email_check" CHECK (((email)::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)),
  CONSTRAINT "free_pass_invites_full_name_check" CHECK (((full_name IS NULL) OR ((char_length(full_name) >= 1) AND (char_length(full_name) <= 80)))),
  CONSTRAINT "free_pass_invites_months_check" CHECK (((months >= 1) AND (months <= 12))),
  CONSTRAINT "free_pass_invites_note_check" CHECK (((char_length(note) >= 2) AND (char_length(note) <= 200))),
  CONSTRAINT "free_pass_invites_pkey" PRIMARY KEY (id),
  CONSTRAINT "free_pass_invites_sent_count_check" CHECK (((sent_count >= 1) AND (sent_count <= 5))),
  CONSTRAINT "free_pass_invites_status_check" CHECK ((status <> 'declined'::public.invite_status)),
  "expires_at"      timestamp with time zone NOT NULL DEFAULT (now() + private.invite_lifetime())
);

ALTER TABLE "public"."free_pass_invites"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."free_pass_invites" FROM "anon", "authenticated";

CREATE OR REPLACE FUNCTION private.accept_free_pass (
  p_invite_id uuid
)
  RETURNS TABLE (
    subscription_id uuid,
    starts_at       timestamp with time zone,
    ends_at         timestamp with time zone
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_uid uuid := auth.uid();
  v_invite public.free_pass_invites;
  v_sub public.learner_subscriptions;
  v_id uuid;
begin
  select * into v_invite from public.free_pass_invites where id = p_invite_id for update;
  if v_uid is null or v_invite.id is null
     or v_invite.email is distinct from private.my_confirmed_email() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;

  v_id := private.add_free_time(v_uid, v_invite.months, 0);
  select * into v_sub from public.learner_subscriptions where id = v_id;
  update public.free_pass_invites
     set status = 'accepted', closed_at = now(), accepted_by = v_uid, subscription_id = v_sub.id
   where id = p_invite_id;

  perform private.platform_audit('free_pass_accepted', jsonb_build_object(
    'invite_id', p_invite_id, 'subscription_id', v_sub.id, 'months', v_invite.months,
    'starts_at', v_sub.starts_at, 'ends_at', v_sub.ends_at), v_uid);
  return query select v_sub.id, v_sub.starts_at, v_sub.ends_at;
end;
$function$;

CREATE OR REPLACE FUNCTION private.add_free_time (
  p_user_id uuid,
  p_months  integer,
  p_days    integer
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_track uuid;
  v_chosen uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_sub uuid;
begin
  v_track := private.ensure_own_track(p_user_id);
  -- One grant at a time per track queues behind what runs.
  perform 1 from public.learner_tracks where id = v_track for update;
  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track and s.status = 'active' and s.ends_at > now();
  v_end := v_start + make_interval(months => coalesce(p_months, 0), days => coalesce(p_days, 0));

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select p_user_id, v_track, p.id, v_start, v_end, 'grant'
    from public.plans as p where p.code = 'staff_grant'
  returning id into v_sub;
  if v_sub is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  v_chosen := private.chosen_track_id(p_user_id);
  if v_chosen is distinct from v_track and not private.track_running(v_chosen) then
    update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track;
  end if;
  return v_sub;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_free_passes()
  RETURNS TABLE (
    invite_id        uuid,
    email            text,
    full_name        text,
    months           integer,
    note             text,
    state            text,
    sent_count       integer,
    last_sent_at     timestamp with time zone,
    expires_at       timestamp with time zone,
    created_at       timestamp with time zone,
    closed_at        timestamp with time zone,
    invited_by_name  text,
    accepted_by      uuid,
    accepted_by_name text,
    pass_ends_at     timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select i.id, i.email::text, i.full_name, i.months, i.note,
           case when i.status = 'accepted' then 'accepted'
                when i.status = 'cancelled' then 'withdrawn'
                when i.expires_at <= now() then 'expired'
                else 'waiting' end,
           i.sent_count::integer, i.last_sent_at, i.expires_at, i.created_at, i.closed_at,
           nullif(btrim(ip.full_name), ''),
           i.accepted_by, nullif(btrim(ap.full_name), ''),
           s.ends_at
      from public.free_pass_invites as i
      left join public.profiles as ip on ip.id = i.invited_by
      left join public.profiles as ap on ap.id = i.accepted_by
      left join public.learner_subscriptions as s on s.id = i.subscription_id
     order by i.created_at desc
     limit 500;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_grant_time (
  p_user_id uuid,
  p_months  integer,
  p_days    integer,
  p_note    text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_note text := btrim(p_note);
  v_sub public.learner_subscriptions;
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_months, 0) not between 0 and 12 or coalesce(p_days, 0) not between 0 and 90
     or coalesce(p_months, 0) + coalesce(p_days, 0) = 0 then
    raise exception 'bad_length' using errcode = 'P0001';
  end if;
  if v_note is null or char_length(v_note) not between 2 and 200 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles as p where p.id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_id := private.add_free_time(p_user_id, p_months, p_days);
  select * into v_sub from public.learner_subscriptions where id = v_id;

  perform private.platform_audit('time_granted', jsonb_build_object(
    'subscription_id', v_sub.id, 'months', coalesce(p_months, 0), 'days', coalesce(p_days, 0),
    'starts_at', v_sub.starts_at, 'ends_at', v_sub.ends_at, 'note', v_note), p_user_id);
  return v_sub.id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_learner_detail (
  p_user_id uuid
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_own uuid;
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select id into v_own from public.learner_tracks where user_id = p_user_id and school_id is null;
  if v_own is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'learner', (select jsonb_build_object('user_id', p.id, 'email', p.email, 'full_name', p.full_name,
                                          'username', p.username, 'is_private', p.is_private,
                                          'onboarded_at', p.onboarded_at,
                                          'joined_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at)
                  from public.profiles as p join auth.users as u on u.id = p.id where p.id = p_user_id),
    'chosen_track_id', private.chosen_track_id(p_user_id),
    'tracks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'track_id', t.id, 'school_id', t.school_id, 'school_name', sc.name,
               'pass_running', coalesce(private.track_running(t.id), false),
               'pass_ends_at', private.track_pass_ends_at(t.id),
               'joined_at', l.starts_at,
               'summary', private.track_figures(t.id, v_own),
               'detail', private.track_detail(t.id, v_own, l.starts_at))
             order by t.school_id nulls first, sc.name)
        from public.learner_tracks as t
        left join public.schools as sc on sc.id = t.school_id
        left join public.school_student_links as l
          on l.user_id = t.user_id and l.school_id = t.school_id and l.status = 'active'
       where t.user_id = p_user_id), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('id', py.id, 'amount_kes', py.amount_kes, 'status', py.status,
                                          'school_name', sc.name, 'created_at', py.created_at,
                                          'settled_at', py.settled_at)
             order by py.created_at desc)
        from public.payments as py left join public.schools as sc on sc.id = py.school_id
       where py.payer_user_id = p_user_id), '[]'::jsonb),
    -- The free passes they took up (owner, 2026-12-18): a tester's tag.
    'free_passes', coalesce((
      select jsonb_agg(jsonb_build_object('invite_id', i.id, 'months', i.months, 'note', i.note,
                                          'sent_at', i.created_at, 'accepted_at', i.closed_at)
             order by i.closed_at desc)
        from public.free_pass_invites as i
       where i.accepted_by = p_user_id and i.status = 'accepted'), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_resend_free_pass (
  p_invite_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_invite public.free_pass_invites;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_invite from public.free_pass_invites where id = p_invite_id for update;
  if v_invite.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_invite.last_sent_at, v_invite.sent_count);
  update public.free_pass_invites
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_invite_id;
  perform private.email_free_pass(p_invite_id);
  perform private.platform_audit('free_pass_resent', jsonb_build_object('invite_id', p_invite_id));
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_send_free_pass (
  p_email     text,
  p_full_name text,
  p_months    integer,
  p_note      text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
  v_note text := btrim(p_note);
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'bad_email' using errcode = 'P0001';
  end if;
  if coalesce(p_months, 0) not between 1 and 12 then
    raise exception 'bad_length' using errcode = 'P0001';
  end if;
  if v_note is null or char_length(v_note) not between 2 and 200 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if v_name is not null and char_length(v_name) > 80 then
    raise exception 'bad_full_name' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.free_pass_invites
              where email = v_email::extensions.citext and status = 'pending') then
    raise exception 'already_invited' using errcode = 'P0001';
  end if;

  insert into public.free_pass_invites (email, full_name, months, note, invited_by)
  values (v_email::extensions.citext, v_name, p_months, v_note, auth.uid())
  returning id into v_id;

  perform private.email_free_pass(v_id);
  perform private.platform_audit('free_pass_sent', jsonb_build_object(
    'invite_id', v_id, 'months', p_months, 'note', v_note));
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_withdraw_free_pass (
  p_invite_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_invite public.free_pass_invites;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_invite from public.free_pass_invites where id = p_invite_id for update;
  if v_invite.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  update public.free_pass_invites
     set status = 'cancelled', closed_at = now()
   where id = p_invite_id;
  perform private.platform_audit('free_pass_withdrawn', jsonb_build_object('invite_id', p_invite_id));
end;
$function$;

CREATE OR REPLACE FUNCTION private.email_free_pass (
  p_invite_id uuid
)
  RETURNS uuid
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.queue_email(
    'free_pass_invite', i.email::text,
    jsonb_build_object('inviteId', i.id, 'fullName', i.full_name, 'months', i.months))
    from public.free_pass_invites as i
   where i.id = p_invite_id and i.status = 'pending';
$function$;

CREATE OR REPLACE FUNCTION private.free_pass_for_me (
  p_invite_id uuid
)
  RETURNS TABLE (
    for_me       boolean,
    email_hint   text,
    full_name    text,
    months       integer,
    state        text,
    expires_at   timestamp with time zone,
    pass_ends_at timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select m.mine,
         left(split_part(i.email::text, '@', 1), 1) || '****@' || split_part(i.email::text, '@', 2),
         case when m.mine then i.full_name end,
         i.months,
         case when i.status = 'accepted' then 'accepted'
              when i.status = 'cancelled' then 'withdrawn'
              when i.expires_at <= now() then 'expired'
              else 'waiting' end,
         i.expires_at,
         case when m.mine then s.ends_at end
    from public.free_pass_invites as i
    cross join lateral (
      select coalesce(i.email = private.my_confirmed_email(), false) as mine
    ) as m
    left join public.learner_subscriptions as s on s.id = i.subscription_id
   where i.id = p_invite_id and auth.uid() is not null;
$function$;

CREATE OR REPLACE FUNCTION public.accept_free_pass (
  p_invite_id uuid
)
  RETURNS TABLE (
    subscription_id uuid,
    starts_at       timestamp with time zone,
    ends_at         timestamp with time zone
  )
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select * from private.accept_free_pass(p_invite_id);
$function$;

REVOKE ALL ON FUNCTION "public"."accept_free_pass"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_free_passes()
  RETURNS TABLE (
    invite_id        uuid,
    email            text,
    full_name        text,
    months           integer,
    note             text,
    state            text,
    sent_count       integer,
    last_sent_at     timestamp with time zone,
    expires_at       timestamp with time zone,
    created_at       timestamp with time zone,
    closed_at        timestamp with time zone,
    invited_by_name  text,
    accepted_by      uuid,
    accepted_by_name text,
    pass_ends_at     timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.admin_free_passes();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_free_passes"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_resend_free_pass (
  p_invite_id uuid
)
  RETURNS void
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_resend_free_pass(p_invite_id);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_resend_free_pass"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_send_free_pass (
  p_email     text,
  p_full_name text,
  p_months    integer,
  p_note      text
)
  RETURNS uuid
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_send_free_pass(p_email, p_full_name, p_months, p_note);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_send_free_pass"(text, text, integer, text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_withdraw_free_pass (
  p_invite_id uuid
)
  RETURNS void
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_withdraw_free_pass(p_invite_id);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_withdraw_free_pass"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.free_pass_for_me (
  p_invite_id uuid
)
  RETURNS TABLE (
    for_me       boolean,
    email_hint   text,
    full_name    text,
    months       integer,
    state        text,
    expires_at   timestamp with time zone,
    pass_ends_at timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.free_pass_for_me(p_invite_id);
$function$;

REVOKE ALL ON FUNCTION "public"."free_pass_for_me"(uuid) FROM PUBLIC, "anon";

ALTER TABLE "public"."free_pass_invites"
  ADD CONSTRAINT "free_pass_invites_accepted_by_fkey" FOREIGN KEY (accepted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."free_pass_invites"
  ADD CONSTRAINT "free_pass_invites_invited_by_fkey" FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."free_pass_invites"
  ADD CONSTRAINT "free_pass_invites_subscription_id_fkey" FOREIGN KEY (subscription_id) REFERENCES public.learner_subscriptions(id) ON DELETE SET NULL;

ALTER TABLE "public"."outbound_emails"
  ADD CONSTRAINT "outbound_emails_kind_check"
    CHECK
    ((kind = ANY (ARRAY['student_invite'::text, 'student_released'::text, 'invite_withdrawn'::text, 'admin_invite'::text, 'admin_removed'::text, 'owner_invite'::text,
    'bank_decision'::text, 'bank_change'::text, 'deal_notice'::text, 'welcome_learner'::text, 'welcome_owner'::text, 'welcome_admin'::text, 'free_pass_invite'::text])));

CREATE INDEX free_pass_invites_accepted_by_idx ON public.free_pass_invites USING btree (accepted_by);

CREATE INDEX free_pass_invites_created_idx ON public.free_pass_invites USING btree (created_at DESC);

CREATE INDEX free_pass_invites_invited_by_idx ON public.free_pass_invites USING btree (invited_by);

CREATE UNIQUE INDEX free_pass_invites_open_idx ON public.free_pass_invites USING btree (email)
  WHERE (status = 'pending'::public.invite_status);

CREATE INDEX free_pass_invites_subscription_idx ON public.free_pass_invites USING btree (subscription_id);

CREATE POLICY "free_pass_invites: clients no access" ON "public"."free_pass_invites"
  FOR ALL
  TO "anon", "authenticated"
  USING (false)
  WITH CHECK (false);

COMMENT ON FUNCTION "private"."accept_free_pass"(uuid) IS 'The caller takes up a free pass sent to their confirmed email: free time on their own track.';

COMMENT ON FUNCTION "private"."add_free_time"(uuid, integer, integer) IS 'Free time on a learner''s own track after what runs (a grant, never a sale); returns the pass.';

COMMENT ON FUNCTION "private"."admin_free_passes"() IS 'su: every free pass, newest first, with its state and who took it up.';

COMMENT ON FUNCTION "private"."admin_learner_detail"(uuid) IS 'Staff: one learner in full: tracks with figures and detail, payments, free passes taken up (guarded).';

COMMENT ON FUNCTION "private"."admin_resend_free_pass"(uuid) IS 'su: sends a waiting free pass again, open another 7 days.';

COMMENT ON FUNCTION "private"."admin_send_free_pass"(text, text, integer, text) IS 'su: emails one person a free pass (months of the whole course), with a note saying why.';

COMMENT ON FUNCTION "private"."admin_withdraw_free_pass"(uuid) IS 'su: withdraws a waiting free pass.';

COMMENT ON FUNCTION "private"."email_free_pass"(uuid) IS 'Queues a free pass''s email while it waits.';

COMMENT ON FUNCTION "private"."free_pass_for_me"(uuid) IS 'A free pass as its page shows it to the caller: theirs or not, months, state.';

COMMENT ON FUNCTION "public"."accept_free_pass"(uuid) IS 'The caller takes up a free pass sent to their confirmed email: free time on their own track.';

COMMENT ON FUNCTION "public"."admin_free_passes"() IS 'su: every free pass, newest first, with its state and who took it up.';

COMMENT ON FUNCTION "public"."admin_resend_free_pass"(uuid) IS 'su: sends a waiting free pass again, open another 7 days.';

COMMENT ON FUNCTION "public"."admin_send_free_pass"(text, text, integer, text) IS 'su: emails one person a free pass (months of the whole course), with a note saying why.';

COMMENT ON FUNCTION "public"."admin_withdraw_free_pass"(uuid) IS 'su: withdraws a waiting free pass.';

COMMENT ON FUNCTION "public"."free_pass_for_me"(uuid) IS 'A free pass as its page shows it to the caller: theirs or not, months, state.';

COMMENT ON TABLE "public"."free_pass_invites" IS 'A free pass the su emails to one person to try DriveRush; taken up only by that confirmed email, as free time on their own track.';

REVOKE ALL ON FUNCTION "private"."accept_free_pass"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."accept_free_pass"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."accept_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."accept_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."accept_free_pass"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."add_free_time"(uuid, integer, integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."add_free_time"(uuid, integer, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."add_free_time"(uuid, integer, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."add_free_time"(uuid, integer, integer) TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_free_passes"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_free_passes"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_free_passes"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_free_passes"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_free_passes"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_resend_free_pass"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_resend_free_pass"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_resend_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_resend_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_resend_free_pass"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_send_free_pass"(text, text, integer, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_send_free_pass"(text, text, integer, text) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_send_free_pass"(text, text, integer, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_send_free_pass"(text, text, integer, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_send_free_pass"(text, text, integer, text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_withdraw_free_pass"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_withdraw_free_pass"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_withdraw_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_withdraw_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_withdraw_free_pass"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."email_free_pass"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."email_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."email_free_pass"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."free_pass_for_me"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."free_pass_for_me"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."free_pass_for_me"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."free_pass_for_me"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."free_pass_for_me"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."accept_free_pass"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."accept_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."accept_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."accept_free_pass"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_free_passes"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_free_passes"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_free_passes"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_free_passes"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_resend_free_pass"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_resend_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_resend_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_resend_free_pass"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_send_free_pass"(text, text, integer, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_send_free_pass"(text, text, integer, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_send_free_pass"(text, text, integer, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_send_free_pass"(text, text, integer, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_withdraw_free_pass"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_withdraw_free_pass"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_withdraw_free_pass"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_withdraw_free_pass"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."free_pass_for_me"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."free_pass_for_me"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."free_pass_for_me"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."free_pass_for_me"(uuid) TO "service_role";

REVOKE ALL ON TABLE "public"."free_pass_invites" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."free_pass_invites" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."free_pass_invites" TO "service_role";
