/**
 * Unit economics in the demo (owner, 2026-12-10), so `/console/economics`
 * means something locally. On top of the six months of history:
 *
 *   renewals      some own passes renewed when they ended (a few for three
 *                 months), some of those again; the rest lapsed
 *   how they came Meta and TikTok ads (with their click ids) and tagged
 *                 links for a share of direct learners, paying or not
 *   spend         six months of it at every cadence: monthly ads, school
 *                 visits and hosting, a week of brand events, weekly
 *                 creators, a day of email
 *
 * Written as it would have been left (as history.ts): each renewal settled
 * on its day, its pass from that day.
 */
import { sql } from "../local";

/** Renews about 2 in 5 of the own passes that have ended, twice over. */
async function renew(source: "history" | "economics", every: number[]) {
  const rows = await sql`
    with ended as (
      select s.user_id, s.track_id, s.ends_at,
             row_number() over (order by s.starts_at, s.user_id) as n
        from public.learner_subscriptions as s
        join public.payments as p on p.id = s.payment_id
       where p.school_id is null
         and p.raw ->> 'seed' = ${source}
         and s.ends_at < now() - interval '3 days'
         and not exists (select 1 from public.learner_subscriptions as later
                          where later.track_id = s.track_id and later.starts_at >= s.ends_at)
    ),
    picked as (
      select e.*, (e.ends_at + make_interval(days => (e.n % 3)::int)) as at,
             case when e.n % 7 = 0 then 'learner_pass_3m' else 'learner_pass' end as code
        from ended as e
       where (e.n % 5) = any(${every}::int[])
    ),
    paid as (
      insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, fee_kes,
                                   list_price_kes, provider, provider_ref, status, raw, created_at, settled_at)
      select k.user_id, pl.id, pl.price_kes, pl.price_kes, round(pl.price_kes * 0.015, 2), pl.price_kes,
             'paystack', 'dr_econ_' || replace(gen_random_uuid()::text, '-', ''), 'succeeded',
             jsonb_build_object('seed', 'economics', 'track', k.track_id),
             k.at - interval '6 minutes', k.at
        from picked as k
        join public.plans as pl on pl.code = k.code
       where k.at < now()
      returning id, payer_user_id, plan_id, settled_at, raw
    )
    insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source, payment_id)
    select p.payer_user_id, (p.raw ->> 'track')::uuid, p.plan_id, p.settled_at, p.settled_at + pl.period,
           'payment', p.id
      from paid as p
      join public.plans as pl on pl.id = p.plan_id
    returning 1`;
  return rows.length;
}

export async function seedEconomics() {
  const renewed =
    (await renew("history", [0, 2])) + (await renew("economics", [1, 3, 4]));

  // How direct learners first came: a share by ad, a share by tagged link.
  const tagged = await sql`
    insert into public.learner_acquisition (user_id, utm_source, utm_medium, utm_campaign, click_id,
                                            landing_path, first_seen_at)
    select u.id,
           case u.n % 5 when 0 then 'facebook' when 1 then 'tiktok' else 'whatsapp' end,
           case u.n % 5 when 2 then 'social' else 'paid' end,
           case u.n % 5 when 0 then 'board-december' when 1 then 'board-tiktok' else 'school-groups' end,
           case u.n % 5 when 0 then 'fbclid' when 1 then 'ttclid' end,
           '/start', u.created_at
      from (select a.id, a.created_at, row_number() over (order by a.created_at, a.id) as n
              from auth.users as a
              join public.profiles as pr on pr.id = a.id
             where pr.referred_by is null
               and not exists (select 1 from public.user_roles as r
                                where r.user_id = a.id and r.role in ('driverush_su', 'driverush_admin'))
               and not exists (select 1 from public.payments as p
                                where p.payer_user_id = a.id and p.school_id is not null)) as u
     where u.n % 5 in (0, 1, 2) or u.n % 9 = 0
    on conflict (user_id) do nothing
    returning 1`;

  // Six months of spend, at every cadence the su uses.
  const spend = await sql`
    with su as (
      select r.user_id from public.user_roles as r where r.role = 'driverush_su'
       order by r.user_id limit 1
    ),
    months as (
      select (date_trunc('month', (now() at time zone 'Africa/Nairobi')::date) - make_interval(months => m))::date as first
        from generate_series(0, 5) as m
    ),
    cat as (select id, name from public.cost_categories),
    rows as (
      -- Monthly: ads, school visits, hosting.
      select c.id, m.first as starts_on, (m.first + interval '1 month' - interval '1 day')::date as ends_on,
             v.kes, v.campaign
        from months as m
        cross join (values ('Meta ads', 18000, 'board-december'), ('TikTok ads', 11000, 'board-tiktok'),
                           ('School sales and visits', 15000, null), ('Hosting (Netlify)', 1200, null)) as v (name, kes, campaign)
        join cat as c on c.name = v.name
      union all
      -- Weekly: creators, the last six weeks.
      select c.id, d::date, (d + interval '6 days')::date, 4000, 'school-groups'
        from generate_series((now() at time zone 'Africa/Nairobi')::date - 48,
                             (now() at time zone 'Africa/Nairobi')::date - 7, interval '7 days') as d
        join cat as c on c.name = 'Influencers and creators'
      union all
      -- A week of brand events, two months ago.
      select c.id, (m.first + 10), (m.first + 16), 25000, null
        from months as m join cat as c on c.name = 'Brand and events'
       where m.first = (select min(first) from months) + interval '3 months'
      union all
      -- A day: the email plan.
      select c.id, m.first, m.first, 1500, null
        from months as m join cat as c on c.name = 'Email (Resend)'
    )
    insert into public.cost_entries (category_id, starts_on, ends_on, amount_kes, utm_campaign, note,
                                     created_by, updated_by)
    select r.id, r.starts_on, r.ends_on, r.kes, r.campaign, 'Demo spend', su.user_id, su.user_id
      from rows as r left join su on true
    returning 1`;

  return { renewed, tagged: tagged.length, spend: spend.length };
}
