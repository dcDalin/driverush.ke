-- ===================================================
-- pgTAP: tracks, passes and enrolment at the edges (owner, 2026-11-30)
-- ===================================================
-- The rules of several passes at once, one progress track each, and
-- joining a school by paying, pushed at their edges: what a new track
-- copies and when, which track a pass lands on, the extension, checkout
-- refusals, a refund, leaving and coming back, a suspended school, what
-- each school sees of a learner enrolled at two, and deleting an account.
-- now() is fixed inside the transaction, so dates compare exactly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(66);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.email(p_user uuid) returns text
  language sql as $$ select email::text from auth.users where id = p_user $$;
create function pg_temp.ent(p_user uuid, p_col text) returns text
  language sql as $$ select tests.value_as(p_user::text, format('select %I::text from public.my_entitlement()', p_col)) $$;
create function pg_temp.track(p_user uuid, p_school text) returns uuid
  language sql as $$ select id from public.learner_tracks
                      where user_id = p_user and school_id is not distinct from pg_temp.w(p_school)::uuid $$;
create function pg_temp.own(p_user uuid) returns uuid
  language sql as $$ select id from public.learner_tracks where user_id = p_user and school_id is null $$;
create function pg_temp.board(p_track uuid) returns text
  language sql as $$ select data ->> 'at' from public.learner_progress where track_id = p_track and store = 'board' $$;
-- Starts a checkout as the learner; returns our reference (or the error's SQLSTATE).
create function pg_temp.checkout(p_user uuid, p_plan text, p_code text default null,
                                 p_branch text default null, p_link uuid default null)
returns text language sql as $$
  select tests.run_as(p_user::text, format('select reference from public.start_pass_checkout(%L, %L, %L, %L)',
    p_plan, p_code, p_branch, p_link))
$$;
create function pg_temp.refused(p_user uuid, p_plan text, p_code text default null,
                                p_branch text default null, p_link uuid default null)
returns text language sql as $$
  select tests.sqlstate_as(p_user::text, format('select * from public.start_pass_checkout(%L, %L, %L, %L)',
    p_plan, p_code, p_branch, p_link))
$$;
create function pg_temp.settle(p_ref text) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, 10.5, ''{}'')',
    p_ref, (select amount_kes from public.payments where provider_ref = p_ref)))
$$;
-- Checkout and settle in one go, as a paid Paystack return.
create function pg_temp.pay(p_user uuid, p_plan text, p_code text default null,
                            p_branch text default null, p_link uuid default null)
returns text language sql as $$
  select pg_temp.settle(pg_temp.checkout(p_user, p_plan, p_code, p_branch, p_link))
$$;
create function pg_temp.person(p_label text) returns uuid language sql as $$
  select tests.make_persona(p_label, null, true, p_label || '@tracks.test')
$$;
create function pg_temp.invite(p_owner text, p_branch text, p_email text) returns uuid language sql as $$
  select tests.run_as(pg_temp.w(p_owner), format('select public.school_add_student(%L, %L)', pg_temp.w(p_branch), p_email))::uuid
$$;

-- Both schools are public and take payments: A at KES 700, B at KES 600.
insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'TRKA', 700, 'ACCT_trk_a', 'Equity ••1111'),
  (pg_temp.w('school_b')::uuid, 'TRKB', 600, 'ACCT_trk_b', 'KCB ••2222');
select tests.make_ready(pg_temp.w('school_a')::uuid);
select tests.make_ready(pg_temp.w('school_b')::uuid);

-- ── An account's own track ─────────────────────────────────────────────
create temp table p (k text primary key, id uuid);
insert into p values ('nia', pg_temp.person('nia'));
create function pg_temp.p(k text) returns uuid language sql as $$ select id from p where p.k = $1 $$;

select is((select count(*)::int from public.learner_tracks where user_id = pg_temp.p('nia')), 1,
  'a new account has exactly one track: its own');
select is(pg_temp.ent(pg_temp.p('nia'), 'chosen_track_id'), pg_temp.own(pg_temp.p('nia'))::text,
  'and it is the one in use');
select is(private.ensure_own_track(pg_temp.p('nia')), pg_temp.own(pg_temp.p('nia')),
  'asking for the own track again never makes a second one');
select is(pg_temp.ent(pg_temp.p('nia'), 'writable'), 'true', 'the own track can always be saved, even with no pass');
select is(pg_temp.ent(pg_temp.p('nia'), 'other_running'), 'false', 'and no other pass runs');

-- ── The first school payment copies the board, and only the board ──────
insert into public.learner_progress (user_id, track_id, store, data) values
  (pg_temp.p('nia'), pg_temp.own(pg_temp.p('nia')), 'board', '{"at": "own level 12"}'),
  (pg_temp.p('nia'), pg_temp.own(pg_temp.p('nia')), 'streak', '{"at": "own streak"}');
create temp table inv as select pg_temp.invite('owner_a', 'a1', pg_temp.email(pg_temp.p('nia'))) as id;
select isnt(pg_temp.pay(pg_temp.p('nia'), 'school_pass', null, null, (select id from inv)), '',
  'Nia pays school A from its invite');
select is(pg_temp.board(pg_temp.track(pg_temp.p('nia'), 'school_a')), 'own level 12',
  'the new school track starts from the board she was on');
select is((select count(*)::int from public.learner_progress
            where track_id = pg_temp.track(pg_temp.p('nia'), 'school_a') and store <> 'board'), 0,
  'shared stores are never copied: they stay on her own track');
select is((select copied_from from public.learner_tracks where id = pg_temp.track(pg_temp.p('nia'), 'school_a')),
  pg_temp.own(pg_temp.p('nia')), 'the track remembers where it was copied from');
select is(pg_temp.ent(pg_temp.p('nia'), 'chosen_track_id'), pg_temp.track(pg_temp.p('nia'), 'school_a')::text,
  'the new pass is the one in use');

-- She practises on A, then pays A again: same track, nothing copied again.
update public.learner_progress set data = '{"at": "school A level 30", "json": {"state": {"learned": ["lv:kerbs", "lv:stops", "lv:parking-zone"]}}}'
 where track_id = pg_temp.track(pg_temp.p('nia'), 'school_a') and store = 'board';
-- One pass at a time per track (owner, 2026-12-06): she renews once it ends.
select is(pg_temp.refused(pg_temp.p('nia'), 'school_pass', 'TRKA', pg_temp.w('a1')), 'P0001',
  'she cannot renew school A while its pass runs (pass_running)');
update public.learner_subscriptions set starts_at = now() - interval '2 months', ends_at = now() - interval '1 day'
 where track_id = pg_temp.track(pg_temp.p('nia'), 'school_a');
select isnt(pg_temp.pay(pg_temp.p('nia'), 'school_pass', 'TRKA', pg_temp.w('a1')), '', 'once it has ended she renews school A by its code');
select is((select count(*)::int from public.learner_tracks where user_id = pg_temp.p('nia') and school_id is not null), 1,
  'renewing keeps one track per school');
select is(pg_temp.board(pg_temp.track(pg_temp.p('nia'), 'school_a')), 'school A level 30',
  'and her progress there is untouched (no second copy)');
select is((select max(ends_at) from public.learner_subscriptions where track_id = pg_temp.track(pg_temp.p('nia'), 'school_a')),
  now() + interval '1 month', 'the renewal runs a calendar month from today');

-- She pays school B while A is in use: B copies A's board.
select isnt(pg_temp.pay(pg_temp.p('nia'), 'school_pass', 'TRKB', pg_temp.w('b1')), '', 'she pays school B too');
select is(pg_temp.board(pg_temp.track(pg_temp.p('nia'), 'school_b')), 'school A level 30',
  'a new track copies the board of the track in use, not her own');
select is((select min(starts_at) from public.learner_subscriptions where track_id = pg_temp.track(pg_temp.p('nia'), 'school_b')),
  now(), 'and its pass starts now, alongside A''s');
select is((select count(*)::int from public.school_student_links where user_id = pg_temp.p('nia') and status = 'active'), 2,
  'she is enrolled with both schools');

-- ── Each school sees only its own track ────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select levels_done from public.school_student_progress(%L) where user_id = %L$$,
  pg_temp.w('school_a'), pg_temp.p('nia'))), '3', 'school A sees her board on A''s track');
update public.learner_progress set data = '{"at": "school B level 31", "json": {"state": {"learned": ["lv:kerbs", "lv:stops", "lv:parking-zone", "lv:changing-lanes"]}}}'
 where track_id = pg_temp.track(pg_temp.p('nia'), 'school_b') and store = 'board';
select is(tests.value_as(pg_temp.w('owner_b'), format(
  $$select levels_done from public.school_student_progress(%L) where user_id = %L$$,
  pg_temp.w('school_b'), pg_temp.p('nia'))), '4', 'school B sees only hers on B''s track (A''s stays at 3)');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select (pass_ends_at = now() + interval '1 month')::text from public.school_student_progress(%L) where user_id = %L$$,
  pg_temp.w('school_a'), pg_temp.p('nia'))), 'true', 'each school sees the end of its own pass, not the other''s');
insert into public.learner_progress (user_id, track_id, store, data)
values (pg_temp.p('nia'), pg_temp.own(pg_temp.p('nia')), 'test', '{"json": {"date": "2026-12-20"}}');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select test_date::text from public.school_student_progress(%L) where user_id = %L$$,
  pg_temp.w('school_a'), pg_temp.p('nia'))), '2026-12-20', 'and both see the shared stores from her own track');

-- ── Her own pass lands on her own track ────────────────────────────────
select isnt(pg_temp.pay(pg_temp.p('nia'), 'learner_pass'), '', 'she buys her own pass while on school B');
select is((select count(*)::int from public.learner_subscriptions where track_id = pg_temp.own(pg_temp.p('nia'))), 1,
  'it goes on her own track');
select is(pg_temp.board(pg_temp.own(pg_temp.p('nia'))), 'own level 12',
  'which carries on as it was (no copy from the school track)');
select is(pg_temp.ent(pg_temp.p('nia'), 'tier'), 'paid', 'and is in use now: her own pass, sponsor cars');
select is(pg_temp.ent(pg_temp.p('nia'), 'other_running'), 'true', 'with her school passes still running');

-- ── The 3-month pass; no extension (owner, 2026-12-06) ─────────────────
insert into p values ('obi', pg_temp.person('obi'));
select pg_temp.pay(pg_temp.p('obi'), 'school_pass', 'TRKA', pg_temp.w('a2'));
select is(pg_temp.refused(pg_temp.p('nia'), 'learner_extension'), 'P0001',
  'the 30-day extension is no longer sold (unknown_plan)');
select isnt(pg_temp.pay(pg_temp.p('obi'), 'learner_pass_3m'), '', 'with a school pass running, Obi buys three months of his own');
select is((select max(ends_at) from public.learner_subscriptions where track_id = pg_temp.own(pg_temp.p('obi'))),
  now() + interval '3 months', 'three calendar months, on his own track');

-- ── Checkout refusals ──────────────────────────────────────────────────
insert into p values ('pia', pg_temp.person('pia'));
create temp table pia_inv as select pg_temp.invite('owner_a', 'a1', pg_temp.email(pg_temp.p('pia'))) as id;
update public.school_student_links set expires_at = now() - interval '1 second' where id = (select id from pia_inv);
select is(pg_temp.refused(pg_temp.p('pia'), 'school_pass', null, null, (select id from pia_inv)), 'P0001',
  'a lapsed invite cannot be paid (bad_invite)');
update public.school_student_links set expires_at = now() + interval '30 days' where id = (select id from pia_inv);
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_cancel_student_invite(%L)', (select id from pia_inv)));
select is(pg_temp.refused(pg_temp.p('pia'), 'school_pass', null, null, (select id from pia_inv)), 'P0001',
  'nor a withdrawn one');
select is(pg_temp.refused(pg_temp.p('pia'), 'school_pass'), 'P0001',
  'a school pass must name its school: an invite or a code (bad_code)');

update public.school_profiles set logo = null where school_id = pg_temp.w('school_b')::uuid;
select is(pg_temp.refused(pg_temp.p('pia'), 'school_pass', 'TRKB', pg_temp.w('b1')), 'P0001',
  'a school that is not public sells nothing (bad_code)');
select is(tests.value_as(pg_temp.p('pia')::text, $$select count(*) from public.pass_school_by_code('TRKB')$$), '0',
  'and its code finds nothing');
select tests.make_ready(pg_temp.w('school_b')::uuid);
update public.school_payment_settings set is_active = false where school_id = pg_temp.w('school_b')::uuid;
select is(pg_temp.refused(pg_temp.p('pia'), 'school_pass', 'TRKB', pg_temp.w('b1')), 'P0001',
  'nor one whose payments are switched off');
update public.school_payment_settings set is_active = true where school_id = pg_temp.w('school_b')::uuid;

create temp table again as select pg_temp.checkout(pg_temp.p('pia'), 'school_pass', 'TRKB', pg_temp.w('b1')) as ref;
-- Paystack gave the try its page (the server keeps it on the payment).
update public.payments set checkout_url = 'https://checkout.paystack.com/try1' where provider_ref = (select ref from again);
select is(pg_temp.checkout(pg_temp.p('pia'), 'school_pass', 'TRKB', pg_temp.w('b1')), (select ref from again),
  'asking again within 30 minutes returns the same try and its page, not a new payment');
insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, school_share_kes, provider, provider_ref)
select pg_temp.p('pia'), pl.id, 1200, 1200, 0, 'paystack', 'dr_flood_' || g
  from generate_series(1, 10) as g, public.plans as pl where pl.code = 'learner_pass';
select is(pg_temp.refused(pg_temp.p('pia'), 'learner_pass'), 'P0001',
  'ten tries in an hour is the limit (too_many_tries)');

create temp table unconfirmed as select tests.make_persona('unconfirmed', null, false, 'unconfirmed@tracks.test') as id;
select is(pg_temp.refused((select id from unconfirmed), 'learner_pass'), 'P0001',
  'an unconfirmed email cannot pay (email_unconfirmed)');

-- ── A no, then a yes by paying ─────────────────────────────────────────
insert into p values ('rae', pg_temp.person('rae'));
create temp table rae_inv as select pg_temp.invite('owner_b', 'b1', pg_temp.email(pg_temp.p('rae'))) as id;
select tests.run_as(pg_temp.p('rae')::text, format('select public.learner_decline_school_link(%L)', (select id from rae_inv)));
select is(tests.value_as(pg_temp.p('rae')::text, 'select count(*) from public.my_pass_offers()'), '0',
  'a declined invite is not offered');
select isnt(pg_temp.pay(pg_temp.p('rae'), 'school_pass', null, null, (select id from rae_inv)), '',
  'but she changes her mind and pays it from the invite link');
select is((select status::text from public.school_student_links where id = (select id from rae_inv)), 'active',
  'paying enrols her');
select is((select count(*)::int from public.school_invite_declines where link_id = (select id from rae_inv)), 0,
  'and her old no is gone');

-- ── Offers ─────────────────────────────────────────────────────────────
insert into p values ('sol', pg_temp.person('sol'));
select pg_temp.invite('owner_a', 'a1', pg_temp.email(pg_temp.p('sol')));
create temp table sol_b as select pg_temp.invite('owner_b', 'b1', pg_temp.email(pg_temp.p('sol'))) as id;
update public.school_student_links set expires_at = now() - interval '1 second' where id = (select id from sol_b);
select is(tests.value_as(pg_temp.p('sol')::text, 'select string_agg(code, '','') from public.my_pass_offers()'), 'TRKA',
  'a lapsed invite is not offered; a live one is');
select is(tests.value_as(pg_temp.p('nia')::text, $$select string_agg(code || ':' || linked, ',' order by code) from public.my_pass_offers()$$),
  'TRKA:true,TRKB:true', 'an enrolled learner is offered both her schools, to renew');
select is(tests.value_as(pg_temp.p('nia')::text,
  $$select (track_ends_at = now() + interval '1 month')::text from public.my_pass_offers() where code = 'TRKA'$$), 'true',
  'with when her pass there ends, so the renewal says from when');

-- ── A refund ───────────────────────────────────────────────────────────
insert into p values ('tam', pg_temp.person('tam'));
create temp table tam_ref as select pg_temp.checkout(pg_temp.p('tam'), 'school_pass', 'TRKB', pg_temp.w('b1')) as ref;
select pg_temp.settle((select ref from tam_ref));
select tests.run_as('service', format($$select public.refund_payment(%L, '{}')$$, (select ref from tam_ref)));
select is(pg_temp.ent(pg_temp.p('tam'), 'writable'), 'false', 'a refunded school pass leaves its track read-only');
select is(pg_temp.ent(pg_temp.p('tam'), 'full_access'), 'false', 'and opens nothing');
select is((select status::text from public.school_student_links where user_id = pg_temp.p('tam')), 'active',
  'the enrolment stays, so the school sees the pass ended');
select is(tests.value_as(pg_temp.w('owner_b'), format(
  'select pass_running::text from public.school_student_progress(%L) where user_id = %L', pg_temp.w('school_b'), pg_temp.p('tam'))),
  'false', 'the school sees no pass running');

-- ── Leaving, released, and paying again ────────────────────────────────
select pg_temp.pay(pg_temp.p('obi'), 'school_pass', 'TRKB', pg_temp.w('b1'));
select tests.run_as(pg_temp.w('owner_b'), format('select public.school_release_student(%L)',
  (select id from public.school_student_links
    where user_id = pg_temp.p('obi') and status = 'active' and school_id = pg_temp.w('school_b')::uuid)));
select is((select count(*)::int from public.school_student_links where user_id = pg_temp.p('obi') and status = 'active'), 1,
  'releasing at one school leaves Obi''s other enrolments alone');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_release_student(%L)',
  (select id from public.school_student_links where user_id = pg_temp.p('obi') and status = 'active')));
select is(pg_temp.ent(pg_temp.p('obi'), 'tier'), 'school', 'released, he keeps his pass and the school''s cars until it ends');
select is(tests.value_as(pg_temp.p('obi')::text, 'select count(*) from public.my_tracks() where school_id is not null and not enrolled and branch_name is null'),
  '2', 'his tracks say he is no longer enrolled at either school');
update public.learner_subscriptions set starts_at = now() - interval '2 months', ends_at = now() - interval '1 day'
 where user_id = pg_temp.p('obi') and track_id in (select id from public.learner_tracks where school_id = pg_temp.w('school_a')::uuid);
select isnt(pg_temp.pay(pg_temp.p('obi'), 'school_pass', 'TRKA', pg_temp.w('a2')), '', 'once that pass ends he pays school A again by its code');
select is((select count(*)::int from public.school_student_links where user_id = pg_temp.p('obi') and status = 'active'), 1,
  'paying again enrols him again');
select is((select count(*)::int from public.learner_tracks where user_id = pg_temp.p('obi') and school_id = pg_temp.w('school_a')::uuid), 1,
  'on the same track as before');

-- ── A suspended school ─────────────────────────────────────────────────
update public.schools set status = 'suspended' where id = pg_temp.w('school_b')::uuid;
select tests.run_as(pg_temp.p('rae')::text, format('select public.choose_track(%L)', pg_temp.track(pg_temp.p('rae'), 'school_b')));
select is(pg_temp.ent(pg_temp.p('rae'), 'tier'), 'free', 'a suspended school''s cars come off its learners'' boards');
select is(pg_temp.ent(pg_temp.p('rae'), 'full_access'), 'true', 'but the pass they paid for still opens the course');
update public.schools set status = 'active' where id = pg_temp.w('school_b')::uuid;

-- ── Counts and an ended track ──────────────────────────────────────────
select is(tests.value_as(pg_temp.w('staff'), format(
  'select students::text from public.admin_list_schools(null, null, null, null, 100, 0) where id = %L', pg_temp.w('school_b'))),
  (select count(*)::text from public.school_student_links as l
     join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
    where l.school_id = pg_temp.w('school_b')::uuid and l.status = 'active' and private.track_running(t.id)),
  'the console counts only students whose pass runs');
select tests.run_as(pg_temp.p('tam')::text, format('select public.choose_track(%L)', pg_temp.own(pg_temp.p('tam'))));
select is(tests.value_as(pg_temp.p('tam')::text, 'select count(*) from public.my_tracks() where not writable'), '1',
  'an ended track is listed as view only');
select is(tests.value_as(pg_temp.p('tam')::text, 'select string_agg(coalesce(school_name, ''own''), '','') from public.my_tracks()'),
  'own,Test School B', 'the own track comes first');

-- ── An account made before tracks, and deleting an account ─────────────
insert into p values ('uma', pg_temp.person('uma'));
delete from public.learner_tracks where user_id = pg_temp.p('uma');
select is(pg_temp.ent(pg_temp.p('uma'), 'writable'), 'true', 'an account with no track yet is answered, not an error');
select isnt(pg_temp.pay(pg_temp.p('uma'), 'learner_pass'), '', 'and its first own pass makes the own track');
select is((select count(*)::int from public.learner_tracks where user_id = pg_temp.p('uma') and school_id is null), 1,
  'exactly one');
delete from auth.users where id = pg_temp.p('nia');
select is((select count(*)::int from public.learner_tracks where user_id = pg_temp.p('nia'))
          + (select count(*)::int from public.learner_progress where user_id = pg_temp.p('nia')), 0,
  'deleting an account takes its tracks and progress with it');

select * from finish();
rollback;
