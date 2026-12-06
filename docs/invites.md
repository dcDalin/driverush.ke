# Learner invites

Owner, 2026-12-03: learners "need to be able to know what's up", and the
free ones are nudged to invite their friends. The reward: "when an invited
friend buys a pass, the inviter gets 7 free days". It is paid only on a real
purchase, so it cannot be gamed.

## The rules

| Rule              | What it means                                                                                                                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every account     | Has an invite code (`profiles.invite_code`): 8 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0, O, 1, I or L), unique, made at sign-up, never changed                                                                                                                        |
| The link          | `driverush.ke/i/<code>`. Any case works                                                                                                                                                                                                                                              |
| Who counts        | A new account: the friend opens the link and makes an account within 24 hours of it being made. An older account clicking a link is not recorded                                                                                                                                     |
| Recorded once     | `profiles.referred_by`, set once by `claim_referral`, never the learner themselves nor someone they invited, never changed (a trigger), never written by a client                                                                                                                    |
| The reward        | When that friend's payment settles (any pass: their own, a month or three, or a school's), the inviter gets 7 days of the full course. Once per friend, ever. A pass bought at an offer price (the KES 10 launch month) earns nothing; the friend's next pass at the full price does |
| Where the days go | A pass on the inviter's own track (`learner_subscriptions`, source `referral`, plan `referral_days`): it starts when the passes running there end, or now (free time adds after what runs; owner, 2026-12-06)                                                                        |
| The track chosen  | If the inviter's chosen track has no pass running, their own one is chosen, as a new pass is                                                                                                                                                                                         |
| A refund          | The friend's payment refunded: the reward is marked reversed (`reversed_at`, `reason`), days not started are cancelled, days running end now                                                                                                                                         |
| Told              | The inviter gets `referral_rewarded` on the bell and by email: "Otieno got a pass: you earned 7 free days"                                                                                                                                                                           |
| Privacy           | A friend is shown as the leaderboards name them ("Mark K.", or the name they wrote). Never an email or an id. The friend sees the inviter's name the same way, once                                                                                                                  |

The constants are mirrored in `app/lib/invites/code.ts` (`INVITE_ALPHABET`,
`REWARD_DAYS`, `CLAIM_HOURS`); `test/db/referrals.test.ts` checks they match
the database's.

## Where it lives

The database, `supabase/schemas/`:

- `_private/invite_codes.sql`: the alphabet, `new_invite_code()` (the
  column's default), the claim window and the reward days.
- `profiles/tables/profiles.sql`: `invite_code`, `referred_by`,
  `referred_at`.
- `referrals/tables/referral_rewards.sql`: one row per friend who paid
  (inviter, friend, payment, the pass it made, days, granted, reversed and
  why). Append-only (`referral_rewards_append_only`); rows go only with the
  inviter's account.
- `referrals/functions/referrals.sql`:

| Function                     | Who              | What                                                                                |
| ---------------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| `claim_referral(code)`       | the new learner  | records who invited them; answers the inviter's name; refusals below                |
| `reward_referral(payment)`   | `settle_payment` | the 7 days, once per friend, in the payment's own transaction                       |
| `reverse_referral(payment)`  | `refund_payment` | the reward reversed, unused days taken back                                         |
| `my_referrals()`             | the learner      | their code, friends joined, friends paid, days earned, each friend's name and dates |
| `admin_referral_stats(days)` | DriveRush staff  | joined through a link, then paid, days given, taken back, how many learners invited |

Refusals of a claim (`app/database/result.ts` has their sentences):
`invite_unknown` (no such code), `invite_self` (their own link, or someone
they invited), `invite_already` (a different inviter is recorded),
`invite_too_late` (the account is older than 24 hours). Each is final: the
cookies are cleared.

## The journey

```text
learner A: /account/invites ──copy / WhatsApp / share──▶ friend B
B opens /i/<code> ──▶ dr_ref (httpOnly, 30 days) + dr_ref_pending ──▶ /?invited=1
          "A friend invited you" (InviteWelcome), invite_opened
B makes an account (Google, or email and password with the code)
          ReferralClaim sees dr_ref_pending ──▶ POST /api/me/referral
          claim_referral(code from dr_ref) ──▶ referred_by = A, cookies cleared
          referral_claimed
B buys a pass ──▶ settle_payment ──▶ reward_referral ──▶ A: 7 days, referral_rewarded
```

- `app/routes/invite-link.ts` (`/i/:code`): public, no database, no
  session. A code that cannot be one goes home with nothing set. The service
  worker and robots leave `/i/` alone.
- `app/lib/invites/cookies.server.ts`: the two cookies. The code is
  httpOnly; `dr_ref_pending` holds only "1", so the browser knows to ask
  once after sign-in and never otherwise.
- `app/components/account/referral-claim.tsx`: `InviteWelcome` and
  `ReferralClaim`, mounted once in the shell (`root.tsx`).
- `app/routes/api/me.referral.ts`: the claim. A fault (not a refusal) keeps
  the cookies for the next page.

## What the learner sees

- **`/account/invites`** (`app/routes/account-invites.tsx`, account menu
  "Invite friends"): the link with Copy link, Send on WhatsApp and the
  phone's Share; the reward in one line; Joined, Got a pass, Days earned;
  each friend with "Got a pass: +7 days" or "No pass yet"; how it works.
- **The session's one card** (`lib/pass/offer.ts`, `pickCard`): on home and
  the course map, a signed-in learner without a pass who has practised gets
  "Learning with a friend?" when no pass offer applies. It takes the
  session's one card (`claimOffer`, surface `invite`), so a learner never
  sees both.
- **End cards**: after a three-star level or lesson, a learner without a
  pass gets one line, "Invite a friend: when they get a pass, you get 7 days
  free", at most once a session (`claimInviteLine`). A line, not a card: it
  does not take the session's offer.
- **The signs' daily limit** card: "Or invite a friend: when they get a
  pass, you get 7 days free."
- **Console, Insights**: "Friends invited" over the period
  (`admin_referral_stats`).

Learners with a pass see no nudge, only the menu entry and the page.

## Analytics

`invite_shared` (`channel`: `copy`, `whatsapp`, `native`; `surface`),
`invite_opened` (on landing from `/i/`; registers `arrived_via_invite`),
`referral_claimed` (`status`, `reason`). The nudge card reports as
`offer_shown` / `offer_clicked` with surface `invite`. See
[analytics.md](analytics.md).

## Seeds

`supabase/seeds/local_demo.sql`: `dan@learner.test` invited
`esther@learner.test` (free, no pass) and `fatma@learner.test`, whose Top
Gear pass earned him 7 days after his own pass. The full demo
(`npm run db:seed`) loads the same fixture.

## Tests

- pgTAP `supabase/tests/database/referrals.test.sql`: codes (alphabet,
  unique, never changed), the claim's refusals and once-only rule, rewards
  only on a settled payment, once per friend, extending a running pass,
  refunds (cancelled or ended now), append-only, who reads the rows, no
  email in `my_referrals`, account removal. The guards are in
  `security_function_guards.test.sql`, the manifest rows in
  `000_security_manifest.test.sql`.
- `test/db/referrals.test.ts`: parity with the app's constants, a school's
  pass and an own pass through the real settle path, a refund.
- `test/routes/invites.test.ts`: `/i/:code`'s cookies, the claim after
  sign-up and its refusals, the `/account/invites` loader.
- Unit: `app/lib/invites/code.test.ts`, `cookies.server.test.ts`, and the
  one-card rule in `app/lib/pass/offer.test.ts`.

## Changing it

- The days or the window: `private.referral_reward_days()` or
  `private.referral_claim_window()` and the constant in
  `app/lib/invites/code.ts` together (the parity test fails otherwise), then
  the words that say "7 days" come from `REWARD_DAYS`.
- Paying the friend too would be a new reward row kind; nothing gives the
  friend days today.
