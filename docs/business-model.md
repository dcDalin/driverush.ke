# The business model, and how it all works

**Audience: the owner, anyone deciding a price or a rule, and a developer who
needs the why before the how.** This is the whole picture in one place: who
pays, how much, where the money goes, what a learner gets, how a driving
school joins and earns, and what happens at every edge. The details live in
[schools/payments.md](schools/payments.md) (money and books),
[schools/how-it-works.md](schools/how-it-works.md) (the code, step by step)
and [schools/reference.md](schools/reference.md) (every table, function and
limit). Dates are the owner's decisions.

## 1. In one paragraph

DriveRush is a Model Town Board and road-signs trainer for Kenyan learner
drivers, free to start and free of ads. Learners pay for a pass that opens
the whole course for a calendar month (or three). They can buy it on their
own, at a price the DriveRush su sets and can put on offer (KES 10 for the
December launch), or through their driving school at a price the school
chooses. When a learner pays through a
school, Paystack splits the money at the moment of payment: DriveRush keeps a
percentage of the school's price set in the school's deal (40% unless agreed
otherwise; owner, 2026-12-10) and the rest goes straight to the school's bank. Schools pay DriveRush nothing, ever. A school that sells passes gets its learners' board
progress on its dashboard and its own cars and logo on their board. A
learner can hold several passes at once (their own, and one per school),
each with its own board progress, and chooses which one to play, but only
one at a time on each progress: they renew once it ends.

## The model, and the launch (owner, 2026-12-06)

DriveRush launches in December 2026 with no learners and no schools.
Schools take time to sign, so the first learners come straight from Meta and
TikTok ads (at most KES 10k a month) and organic TikTok, and every one of
them commits by paying something: KES 10 for their first month, a price
offer the su runs and changes from the console without a release.

| Who pays                        | For what                                  | Price                                       | DriveRush gets                                   |
| ------------------------------- | ----------------------------------------- | ------------------------------------------- | ------------------------------------------------ |
| A learner on their own          | A month, or three months, of the course   | List KES 1,200 a month; launch offer KES 10 | All of it, less Paystack's fee (1.5% by M-Pesa)  |
| A learner a school brought      | The school's month                        | The school owner's price                    | The school's deal, 10% to 50% of the price (40%) |
| A learner who found a school    | The school's month plus a fee             | The school's price + KES 200                | The deal's cut + KES 194                         |
| A school                        | Nothing: dashboard, cars, progress, money | Free, always                                | A partner that brings learners, not a payer      |
| A sponsor (school, Faras, Yego) | Its cars and messages on the board        | Agreed outside the app                      | The promotion's fee                              |

**Why a month.** A Class B learner trains about 4 weeks to 2 months at a
school that charges around KES 10,000 to 15,000, plus about KES 5,500 to
5,900 in government fees. A month matches a course; three months cover the
slow ones and a retest. KES 1,200 is under a tenth of what they already
spend.

**Schools are the customers DriveRush serves, never competes with.** A
school's price is its owner's and is never discounted; an invite link shows
only that school's pass. Joining a school by yourself is the fallback:
`/pass` leads with the learner's own pass, and "I go to a driving school"
says to ask the school to add you (no fee) before it offers the search, then
shows the whole total with the self-enrolment fee.

**The phases.**

1. **Launch (December):** the own month at KES 10, ads that send people to
   `/start`, the offer bar across the site. KES 10 measures intent, not
   willingness to pay.
2. **Price discovery (January on):** the su stops or changes the offer. The
   share of December's buyers who renew at the new price is the real signal.
3. **Schools:** staff sign schools up; schools invite their learners at
   their own price; DriveRush earns its deal on every learner-month.

**What to watch** (the console's Growth page): cost per sign-up and per
payer by ad and campaign (targets on KES 10k a month: under KES 50 a
sign-up, under KES 200 a payer), sign-up to paid, active days in the first
month, renewal at full price, schools live and learners per school. With
this budget the pixels should optimise on sign-ups: purchases are too few a
week for the networks to learn from. The ratios themselves (LTV:CAC at least
6, CAC 50% to 75% of ACV, payback, churn), for learners and schools apart,
are on the su's Unit economics page (`/console/economics`, owner
2026-12-10), with the spend the su types in.

**Risks.** The KES 10 learners may not renew at KES 1,200 (the su can step
the price down); Paystack must accept a KES 10 charge (prove it on
driverush.ke by M-Pesa and card); production takes real money on the
owner's approved Paystack business "Gonasi" (1556840), handed over to
DriveRush, while DriveRush's own business (2142058) awaits approval. Gonasi
is a Starter Business: at most KES 600,000 without registration documents,
and every school's subaccount is made again on DriveRush's business when it
moves (owner, 2026-12-08).

## 2. The people

| Who             | What they do                                                                                      | Pays?           |
| --------------- | ------------------------------------------------------------------------------------------------- | --------------- |
| Learner         | Practises the board and signs; buys passes; joins schools by paying them                          | Yes, for a pass |
| School owner    | Runs a school's dashboard: profile, branches, admins, the price, the bank, students; earns        | Never           |
| Branch admin    | Invites and looks after the school's students, in every branch; reads the team and branches       | Never           |
| DriveRush staff | Set schools up, hand them over, check banks, look after the books, never touch students or prices | Not applicable  |
| Paystack        | Takes M-PESA and card payments, splits each school pass, pays each bank out                       | Takes its fee   |

## 3. What is free and what is paid

| Free for everyone, no account needed                                                              | Needs a pass (a month)             |
| ------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Model Town Board units 1 and 2, and the first level of every other                                | The other 43 levels                |
| One try at the mock test                                                                          | Every further mock test            |
| Free drive, today's drive, learn mode                                                             | A task link to a locked level      |
| Theory chapters 1 to 3, and the first lesson of every chapter                                     | The other lessons and road tests   |
| The road-sign trainers and the theory drill, 3 rounds a day each; the 145 sign pages, every guide | Unlimited trainer and drill rounds |

The locks are `app/lib/board/paywall.ts` (`levelFree`),
`app/lib/lesson/theory-paywall.ts` and `app/lib/signs/limits.ts` (owner,
2026-12-03). They apply wherever the build has accounts: there is no launch
switch, seeds and real sign-ins stand in for the real world. The compare
card (`app/components/pass/compare.tsx`) says the same in the app.

Accounts are required (owner, 2026-12-04): nobody practises signed out,
and progress always lives on the account, on every phone. The public pages
(the landing page, the guides, the signs' pages, the blog) bring people to
sign up ([accounts.md](accounts.md)).

## 4. The passes

| Pass          | Price                                                                                     | Length                | Money goes to                                                                                                                              | Who can buy                                                             |
| ------------- | ----------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Own, 1 month  | List KES 1,200, or the su's live offer (KES 10 at launch)                                 | A calendar month      | All DriveRush                                                                                                                              | Any signed-in learner with a confirmed email                            |
| Own, 3 months | Set by the su (KES 3,000 to start), offers too                                            | Three calendar months | All DriveRush                                                                                                                              | The same                                                                |
| School pass   | The school's price, at least KES 100; KES 200 more for a learner the school did not bring | A calendar month      | The deal's percentage of the price to DriveRush (10% to 50%, usually 40%), the rest the school's bank; the self-enrolment fee to DriveRush | A learner the school invited, or anyone who finds the school on `/pass` |

- Every pass is one payment, never a subscription that renews by itself
  (owner, 2026-11-25), and a calendar month: 6 December to 6 January, 31
  January to 28 February (owner, 2026-12-06).
- **One pass at a time on each progress** (owner, 2026-12-06): while a pass
  runs on a track, no new one can be bought on it; the learner renews once
  it ends. Other tracks are not affected: a learner on their own pass can
  still pay to join their school. Should two checkouts both be paid (two
  tabs), the money is never refused: the second starts when the first ends
  and the su sees it in DriveRush's audit trail.
- The amount, the length and any offer are fixed by the database the moment
  a checkout starts (`start_pass_checkout`), never by the browser. A later
  price change never changes a payment already started.
- The 30-day extension is gone (owner, 2026-12-06): renewing is buying
  another month.
- **Prices are the su's** (owner, 2026-12-06): `/console/pricing` sets the
  own passes' list prices, runs price offers on them (never on a school's
  pass), sets the school pass's terms (the self-enrolment fee, a new
  school's deal, the lowest school price) and records every change in
  `platform_audit_events`. The reference plans migration,
  `supabase/migrations/20261124080100_reference_plans.sql`, holds only the
  first values. The su also gives learners free time from their console
  page (never a sale). What DriveRush keeps of each school's pass is that
  school's deal (section 5).

## 5. A school's deal, its price and the split

**The deal** (owner, 2026-12-03). What DriveRush keeps of each pass a learner
buys through a school is a deal DriveRush staff set when they create the
school's account: a percentage of the school's price, from 10% to 50%, 40%
unless agreed otherwise (owner, 2026-12-06, 40% since 2026-12-10; it was a fixed KES amount
before), for a term (6 months by default), and subject to change. The
school is told by email, with the agreement attached as a PDF, and the deal
lives on its dashboard (Agreement), where the owner accepts it: until they
do, the school takes no new students.
Every change is a new deal, told the same way. A deal past its end carries
on until a new one is set; the owner and staff hear 30 days before it ends.
How it works: [payments](schools/payments.md#the-deal-owner-2026-12-03).

A school sets any whole-shilling price it likes, with no ceiling, as long as
it is at least **KES 100**, the same for every school
(`private.school_min_price(school)`, the `school_pass` plan's
`min_school_price_kes`, set by the su; owner, 2026-12-06). Since DriveRush
keeps only a part of the price, the school's part can always cover
Paystack's fee. Should the su raise the floor above a school's price, its
sales stop until the owner sets a new price; the owner's dashboard and the
console say so.

Each school pass is split by Paystack at the moment of payment
(`bearer: "subaccount"`, `transaction_charge` = DriveRush's cut C, worked
out at checkout from the deal's percentage, rounded down to the shilling:
any part of a shilling stays with the school):

```text
learner pays the school's price P; the deal keeps R%
  ├── DriveRush receives      KES C = P × R / 100, rounded down (never touched by fees)
  └── the school receives     P − C − Paystack's fee, paid to its bank by Paystack
```

Worked examples. Paystack's fee depends on the channel and is whatever
Paystack charges on the day; the books record the real fee of each payment.
KES 10.50 is the fee the local tests and seed use. On the usual deal
(R = 25%):

| School's price | DriveRush keeps | Paystack's fee (example) | School receives |
| -------------- | --------------- | ------------------------ | --------------- |
| KES 350        | KES 87          | KES 10.50                | KES 252.50      |
| KES 700        | KES 175         | KES 10.50                | KES 514.50      |
| KES 1,000      | KES 250         | KES 10.50                | KES 739.50      |
| KES 2,500      | KES 625         | KES 10.50                | KES 1,864.50    |

At the lowest price, KES 100, DriveRush keeps KES 25 and the school KES 75
less the fee.

DriveRush never holds a school's money: Paystack pays the school's share to
the school's bank itself (a Paystack subaccount), usually within about two
working days. A school can only sell passes once its bank is live:

1. The owner sends the bank on their dashboard (never staff).
2. DriveRush staff check it (a phone call and the bank letter) and approve or
   turn it down in the console.
3. While a new bank waits, the old one keeps being paid; a replaced or refused
   bank is switched off at Paystack.

Today a school's bank must be a bank account: Paystack's Kenyan mobile-money
accounts are left out of the list (`supabase/functions/_shared/paystack/client.ts`).

## 6. How DriveRush earns

| Source                  | Per sale                                                 | Notes                                                                                                                                       |
| ----------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| School pass             | The school's deal (10% to 50% of the price, usually 40%) | The school sets its price and keeps the rest                                                                                                |
| Self-enrolment fee      | KES 194 of KES 200 on each pass                          | A learner who joins a school by themselves (owner, 2026-12-05); the other KES 6 stays with the school for Paystack's fee on it              |
| Own pass                | Its price (list or offer) less the fee                   | Paystack's fee is DriveRush's cost; KES 10 a month during the launch offer                                                                  |
| School sponsorship      | Agreed with the school                                   | A period when a school's cars take turns on the board for guests and free learners; its price is agreed outside the app (owner, 2026-11-21) |
| Ads                     | None                                                     | DriveRush shows no ads (owner, 2026-11-11)                                                                                                  |
| Fees charged to schools | None                                                     | No setup fee, no prepay, no invoices (owner, 2026-11-25)                                                                                    |

**The books.** DriveRush keeps double-entry books on accrual (owner,
2026-11-28): a pass is service owed until its days pass, so a sale is
unearned revenue and becomes revenue a little each night
(`ledger_recognise`). Each school also gets its own statement: its sales,
DriveRush's fee, Paystack's fees and what was paid to its bank. VAT is off
until DriveRush registers. See [schools/payments.md](schools/payments.md#the-books-owner-2026-11-28).

## 7. Joining a school is paying it (owner, 2026-11-30)

A school's add is only ever an **invite**:

1. An owner or branch admin adds the learner's email to a branch. The school
   sees "Waiting for them". It never learns whether that email already has a
   DriveRush account or a pass.
2. The learner gets an email whose button is the school's checkout
   (`/pass?invite=<link>`). The same invite shows in their account menu and on
   `/account/schools`, with **Join** (the checkout) and **No thanks**.
3. Paying the school's pass **enrols** them: the school now sees them as
   "Paid until …", sees their progress on that pass, and their board wears the
   school's cars.
4. "No thanks" is kept where the school cannot read it: to the school the
   invite stays "Waiting" until it lapses (7 days after it was last sent),
   and sending it again sends no email.

Nothing starts by itself: a new sign-up with an invite waiting is asked too.

**Why:** a school sees a learner only after the learner's own paid yes, and a
school earns from every learner it brings (owner: "if user consents, then
user pays and they are enrolled").

A school can also hand out its **code** (`driverush.ke/pass?code=HELTZ`), and
any learner can find a school that takes payments on `/pass` by its name or
code: they pay through it without an invite, and are enrolled at the branch
they pick. A learner the school did not bring pays a **self-enrolment fee**
of KES 200 to DriveRush on top of the school's price, on every pass, until
the school enrols them as its own student (owner, 2026-12-05): finding a
cheaper school is fine, but the school did not bring them. The school's
share is untouched, and it sees that they joined by themselves.
[Payments](schools/payments.md#self-enrolment-owner-2026-12-05).

## 8. Several passes, one progress each (owner, 2026-11-30)

A learner can hold several passes at once: their own, and one per school,
but one at a time on each (owner, 2026-12-06).
Each is a **track**:

- **The own track** exists from sign-up. Every progress store lives here: the
  signs trainers, streak, today's drive, the NTSA test date, share moments,
  and the board.
- **A school track** is made the first time the learner pays that school. It
  holds only the **board** (its levels and mock tests), copied from the track
  the learner was using, so nobody redoes levels. That school sees this track
  and nothing else.
- **Passes on different tracks run side by side** from the day they were
  bought. On the same track a new pass can be bought only once the running
  one has ended (a renewal); free time adds after what runs.
- **The learner chooses which track the app loads** ("Playing on: …" above
  the levels, or "Your passes" in the account menu). A new pass is chosen at
  once. The chosen track decides the board's progress, the cars (the school's,
  or sponsors taking turns on their own pass) and whether the course is open.
- **When a pass ends, its track is read-only.** The learner can look at it;
  the board's levels are walled with "Renew it" or "Use my own progress"
  (where levels 1 to 16 and one mock test stay free). The school keeps seeing
  that progress as "Pass ended (view only)".

A worked timeline for one learner, Amina:

| Day | What happens                                                                 | Her tracks                                             | In use |
| --- | ---------------------------------------------------------------------------- | ------------------------------------------------------ | ------ |
| 0   | Signs up, plays levels 1 to 12 free                                          | own (board at 12)                                      | own    |
| 3   | Buys her own month (KES 10 at launch)                                        | own (pass to day 33)                                   | own    |
| 10  | Heltz invites her; `/pass` shows only Heltz's pass; she pays Heltz's KES 700 | own; Heltz (copy at 20, pass to day 40)                | Heltz  |
| 20  | Switches to her own track to try a level alone                               | own (board at 25); Heltz (board at 34)                 | own    |
| 33  | Her own pass ends                                                            | own (free levels only; nothing is lost); Heltz running | own    |
| 40  | Heltz's pass ends; she renews it from `/pass` that day                       | Heltz (pass to day 70, same progress)                  | Heltz  |

Heltz saw her Heltz board the whole time (levels 20 to 34 and on) and never
her own track, never which track she was using, and never her own pass.

## 9. The journeys

### A school, from nothing to its first payout

1. **Staff create it** in the console, usually with no owner yet: it starts in
   set-up, hidden everywhere. Its first deal is made with it (what DriveRush
   keeps of each pass, 40% of its price unless agreed otherwise, for 6
   months).
2. **Staff set it up** for schools that are not tech savvy (owner,
   2026-11-28): profile and logo, branches, admins (held, not emailed yet),
   its livery (its cars), a sponsorship if it sponsors.
3. **Hand-over** to the owner's email. The owner and the held admins are
   emailed; the owner's email lists what is done and what is left, and a
   second email brings the school's deal with the agreement as a PDF.
4. **The owner gets it ready**: "Get your school ready" on their overview.
   A school is public (on the site, on the board, able to sell) only when it
   is active with a logo, a tagline or about text, and an open branch
   (`private.is_active_school`).
5. **The owner sends the bank; staff approve it.** The school's code and
   price (KES 700 suggested, any price from KES 100)
   are now live.
6. **Branch admins invite learners** (one, or up to 200 pasted at once; at
   most 500 new invites a day per school).
7. **Learners pay to join.** Each payment splits at Paystack.
8. **Paystack pays the school's share to its bank**; DriveRush's daily payouts job
   brings each payout into the books and checks it against its sales.

### A learner a school invites

| They are…                            | What they see                                                                 | What the school sees           |
| ------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------ |
| New to DriveRush                     | The email; sign up with that address; the invite waits on their account       | Waiting for them               |
| Signed in, no pass                   | Join, then the school's price on `/pass`                                      | Waiting for them               |
| Signed in with their own pass        | The school's pass only (from the invite link); their own runs alongside       | Waiting for them               |
| Signed in with another school's pass | The same notice, naming that school                                           | Waiting for them               |
| Paid                                 | The school's cars; "Playing on: School"; the switcher if they have two passes | Paid until …, their progress   |
| Said no thanks                       | The invite is gone from their account                                         | Waiting for them, then expired |

### Ending

| What happens                                       | The learner                                                 | The school             |
| -------------------------------------------------- | ----------------------------------------------------------- | ---------------------- |
| Their pass ends                                    | That track read-only; renew it or use their own progress    | Pass ended (view only) |
| They renew (once it has ended)                     | A month on the same track, from that day                    | Paid until the new end |
| The school releases them                           | Keeps the pass and the school's cars until it ends          | Stops seeing them      |
| They leave the school                              | The same                                                    | The same               |
| The school invites them back while their pass runs | Rejoins free from `/pass`                                   | Sees them again        |
| …after it ended                                    | Pays again; same track, same progress                       | Paid until …           |
| Paystack refunds them                              | That pass stops; its track read-only                        | Pass ended             |
| The school is suspended                            | Its cars leave their board; the pass still opens the course | (suspended)            |

## 10. Edge cases and what happens

Every row is enforced by the database or the server, and tested
(`supabase/tests/database/tracks.test.sql` unless a file is named).

| Case                                                        | What happens                                                                                                               |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| An invite for an email that already has an account          | Still only an invite with no account on it; the school cannot tell (`student_links.test.sql`)                              |
| A new sign-up with one invite waiting                       | Nothing starts; they are asked (`student_links.test.sql`)                                                                  |
| "Join" without paying                                       | Refused, `payment_required`                                                                                                |
| Paying someone else's invite                                | Refused, `bad_invite` (`passes.test.sql`)                                                                                  |
| Paying a lapsed or withdrawn invite                         | Refused, `bad_invite`                                                                                                      |
| A school pass with neither invite nor code                  | Refused, `bad_code`                                                                                                        |
| A school that is not public, or whose payments are off      | Sells nothing; its code finds nothing                                                                                      |
| A school with two branches, paid by code                    | The branch is optional: picked, or the first open one, and the school sees which (`self_enrolment.test.sql`)               |
| Joining a school by yourself (search or code, no invite)    | KES 200 self-enrolment fee on every pass, until the school enrols you (`self_enrolment.test.sql`)                          |
| A lapsed invite, then paying by the code                    | No fee: the school brought them, and paying takes the invite up                                                            |
| An invite sent between checkout and payment                 | The invite is taken up; the fee already paid stays paid                                                                    |
| Saying no, then paying the invite anyway                    | Enrolled; the no is removed                                                                                                |
| A declined invite sent again                                | Counted as sent, but no email goes (`test/routes/school-invites.test.ts`)                                                  |
| Paying while another track's pass runs                      | A second pass on its own track, a month from today                                                                         |
| Paying again while that track's pass runs                   | Refused, `pass_running` (`passes.test.sql`); they renew once it ends                                                       |
| Two checkouts on one track both paid                        | Both kept: the second starts when the first ends, audited as `settled_while_running`                                       |
| Paying the same school again, once ended                    | A renewal on the same track, from that day; no new copy                                                                    |
| Paying a second school while on the first                   | The new track copies the first school's board, not the own one                                                             |
| Buying their own pass while on a school track               | Goes on the own track, which carries on as it was                                                                          |
| The retired 30-day extension                                | Refused, `unknown_plan`                                                                                                    |
| An offer on a school's pass                                 | Refused, `unknown_plan`: a school's price is its owner's (`pricing.test.sql`)                                              |
| The checkout started twice within 30 minutes                | The same try and the same Paystack page, not a second payment                                                              |
| More than 10 checkouts in an hour                           | Refused, `too_many_tries`                                                                                                  |
| An unconfirmed email paying                                 | Refused, `email_unconfirmed`                                                                                               |
| Paystack's webhook and the return page both arrive          | One pass; settling twice changes nothing (`passes.test.sql`)                                                               |
| Paystack's amount differs from the payment's                | Not settled; logged for staff; the webhook does not retry (`amount_mismatch`)                                              |
| Paystack could not be asked, or the database was busy       | The webhook answers 500 and Paystack sends it again                                                                        |
| A webhook that never arrives                                | The return page asks Paystack; the reconcile job asks again from half an hour on, then 2 h, then daily                     |
| A refund                                                    | Only after Paystack confirms it; that pass stops; enrolment stays (`ledger.test.sql`)                                      |
| Saving progress on an ended track                           | Refused by the database (`security_rls_matrix.test.sql`)                                                                   |
| Saving a shared store (streak) on a school track            | Refused: shared stores live only on the own track                                                                          |
| Writing on another learner's track, or choosing it          | Refused (`security_rls_matrix.test.sql`, `security_function_guards.test.sql`)                                              |
| A school reading another school's track of the same learner | Never: each sees only its own                                                                                              |
| A learner enrolled at two schools, released by one          | The other enrolment is untouched                                                                                           |
| A school suspended                                          | Cars off the board; the pass still opens the course                                                                        |
| A refunded payment settled again                            | Refused (`passes.test.sql`)                                                                                                |
| An account deleted                                          | Its tracks and progress go with it                                                                                         |
| An account from before tracks                               | Answered normally; its first payment makes its own track                                                                   |
| A school's price below a floor the su raised                | Its checkout is refused until the school sets a new price (`price_below_min`); the owner sees it (`school_deals.test.sql`) |
| A deal set under 10% or over 50% of the price               | Refused, `percent_out_of_range` (`school_deals.test.sql`)                                                                  |
| A deal set with a start in the past                         | Refused, `deal_backdated` (`school_deals.test.sql`)                                                                        |
| A deal past its end with no new one                         | It carries on; the owner and staff were told 30 days before (`deal_ending`)                                                |
| A school invites more than 500 new students in a day        | Refused, `invite_limit` (`invite_limits.test.sql`)                                                                         |
| An invite sent a sixth time, or twice in 10 minutes         | Refused (`invite_limits.test.sql`)                                                                                         |

## 11. The numbers

| What                             | Value                                                    | Where                                                           |
| -------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------- |
| Own pass                         | list KES 1,200, a calendar month                         | `plans`, set by the su (`/console/pricing`)                     |
| Own pass, 3 months               | KES 3,000 to start, three months                         | `plans`, set by the su                                          |
| Launch offer                     | KES 10 for the month, December                           | `price_offers`, run by the su                                   |
| School pass                      | the school's price, a calendar month                     | `school_payment_settings.price_kes`                             |
| DriveRush's cut of a school pass | the school's deal, 10% to 50% of the price, rounded down | `school_deals` (`private.deal_percent`, `private.deal_cut_kes`) |
| A new school's first deal        | 40% for 6 months                                         | the school pass's terms, set by the su (`default_percent`)      |
| Lowest school price              | KES 100, the same for every school                       | `private.school_min_price(school)` (`min_school_price_kes`)     |
| Suggested school price           | KES 700                                                  | `school_request_bank`                                           |
| One pass at a time               | per track; renew once it ends                            | `start_pass_checkout` (`pass_running`)                          |
| Self-enrolment fee               | KES 200 a pass, KES 6 of it to the school                | the school pass's terms, set by the su (`self_enrol_fee_kes`)   |
| Free levels                      | 1 to 16, one mock test                                   | `app/lib/board/paywall.ts`                                      |
| Progress kept per pass           | the board                                                | `private.track_stores()`                                        |
| An invite lapses                 | 7 days after it was last sent                            | `school_student_links.expires_at`                               |
| Sending an invite                | 5 times, 10 minutes apart                                | `private.invite_resend`                                         |
| New invites per school per day   | 500                                                      | `private.student_invite_daily_cap()`                            |
| Checkouts per learner per hour   | 10                                                       | `private.checkout_hourly_cap()`                                 |
| A started checkout is reused for | 30 minutes                                               | `start_pass_checkout`                                           |
| Admins per school                | 50, pending invites included                             | `private.assert_admin_room`                                     |

## 12. Decisions, in order

| Date       | Decision                                                                                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-11 | No ads, ever                                                                                                                                                                                                                                                                                                                                |
| 2026-11-21 | Schools can sponsor the board (their cars and logos), sold directly                                                                                                                                                                                                                                                                         |
| 2026-11-25 | Learners pay 60-day passes through Paystack (a month since 2026-12-06); schools pay nothing; free through level 16                                                                                                                                                                                                                          |
| 2026-11-26 | A school sets any price from DriveRush's share plus KES 50; the school's share pays Paystack's fee; the owner sends the bank and staff approve it                                                                                                                                                                                           |
| 2026-11-28 | Accrual books for DriveRush and each school; staff set schools up but never touch students, price or bank                                                                                                                                                                                                                                   |
| 2026-11-30 | Pay to join; several passes at once, one progress each; the learner chooses; an ended pass is read-only; deploys from GitHub                                                                                                                                                                                                                |
| 2026-12-03 | Own pass KES 1,200; DriveRush's share is a deal per school (KES 50 to 800, 6 months, emailed with the agreement); the paywall is always on (no switch); board free for units 1 and 2 and each later unit to its first drive; 3 sign rounds a day; leaderboards ("First L. · School", opt out); a friend's paid pass gives 7 days            |
| 2026-12-06 | Every pass a calendar month; a 3-month own pass; the extension dropped; one pass at a time per track; the su runs prices, offers (KES 10 launch month) and free time from the console; school prices never discounted, self-enrolment the fallback; Meta and TikTok ads with pixels behind a consent bar, first-touch attribution, `/start` |
| 2026-12-06 | DriveRush's cut of a school pass is a percentage of the school's price, 10% to 50% per school deal (25% by default), rounded down to the shilling; the lowest school price is a flat KES 100                                                                                                                                                |
| 2026-12-08 | One live environment: no staging and no CI; `main` is driverush.ke, deployed by Netlify's and Supabase's own integrations; tests run before every push; production takes real money on the live key of the owner's approved Paystack business "Gonasi" until DriveRush's own is approved                                                    |

## 13. Open questions

- **Paystack, for real.** No payment has gone through real Paystack yet.
  Test mode on driverush.ke must show the split, the fee coming out of the
  school's share, and payouts read in the right units, before the live key
  goes in ([launch-checklist.md](launch-checklist.md#3-go-live)).
- **Schools paid by M-PESA.** Only bank accounts can receive a school's share
  today.
- **Sponsorship's price** is agreed outside the app, and the privacy policy
  wording for it is not approved yet.
- **Defaults to confirm** (taken 2026-11-30 without an explicit answer): the
  a pass that ends stays the one in
  use until the learner switches; a released learner keeps the school's cars
  until their pass ends.
- **Hosting.** Netlify's Personal plan, about USD 9 a month (2026-12-13).
