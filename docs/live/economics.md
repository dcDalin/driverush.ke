# Live classes: costs, the live deal and the weekly hours

What a class costs DriveRush, how schools pay for live classes (they opt in
and DriveRush's cut goes up), and the formula for each school's weekly hours.
The aim, in the owner's words: good profits none the less. Every number here
that is a setting lives in one place, `live_settings`
([data-model.md](data-model.md#tables)), set by the su; this page shows the
starting values and works examples with them.

Money is in Kenyan shillings at **KES 129 to the US dollar** (Cloudflare bills
in dollars). Where a figure is an estimate, it says so; the spike measures the
real ones ([roadmap.md](roadmap.md#the-spike)).

## What a class costs

### Cloudflare's prices

| Item                    | Price                                                                 |
| ----------------------- | --------------------------------------------------------------------- |
| Realtime SFU (and TURN) | $0.05 per GB sent out to browsers; the first 1,000 GB each month free |
| Data coming in          | Free                                                                  |
| Workers Paid plan       | $5 a month (needed for Durable Objects); includes 10 million requests |
| Durable Objects         | Requests and running time; a class of 200 costs well under KES 1      |
| R2 (recordings)         | 10 GB free, then $0.015 per GB a month; nothing for reading it back   |

There is **no charge per minute** on the SFU. Cost follows data, and data
follows what each learner receives.

### Per learner-hour

A **learner-hour** is one learner in a class for one hour. From the sizes in
[realtime-protocol.md](realtime-protocol.md#sizes-and-rates-all-together):

| A learner receiving                                    | GB per hour (estimate) | Cost per learner-hour             |
| ------------------------------------------------------ | ---------------------- | --------------------------------- |
| Board, audio and the instructor's video (mixed layers) | 0.15                   | 0.15 × $0.05 × 129 = **KES 0.97** |
| Board and audio (data saver)                           | 0.02                   | **KES 0.13**                      |

The host's upload is free (it comes in). A class's cost is close to:

```
class cost = learners × hours × c
```

where **c** is the cost of one learner-hour. We plan with **c = KES 1.5**:
the KES 0.97 estimate plus a 50% margin, until the spike measures it.

A full class (200 learners, one hour, everyone on video) is 30 GB: about
KES 194 at list price, KES 300 at our planning c. The first 1,000 GB each
month (about 6,600 learner-hours with video, or 33 full classes) cost nothing.

### What we chose not to pay

For comparison, the same learner-hour on LiveKit Cloud is about KES 6 with
video and KES 4 without (per-minute charges plus data), and on Cloudflare
RealtimeKit about KES 15 (KES 0.26 a minute). That gap is why we chose the
plain SFU ([architecture.md](architecture.md#why-cloudflare)).

## The live deal

Decided by the owner on 2026-12-18: **no SaaS plan for schools.** Schools pay
nothing to DriveRush, as today ([business-model.md](../business-model.md)).
A school that wants live classes **opts in**, and its deal changes: DriveRush's
cut of every school pass goes up by the **live percentage**. DriveRush pays the
video bill out of that extra.

| Setting        | Starting value                                                   | Status                                  |
| -------------- | ---------------------------------------------------------------- | --------------------------------------- |
| `live_percent` | **10 percentage points** (a school on 40% goes to 50%)           | Owner: "say 10 or something"; not final |
| Ceiling        | The school's percentage plus the live percentage at most **60%** | Proposed: deals stop at 50% today       |

How it fits the deals that exist ([schools/payments.md](../schools/payments.md)):

- **Opting in is a new deal.** `school_deals` is append-only; opting in adds a
  deal with the same `driverush_percent` and a `live_percent`. The owner gets
  the DealNotice with the agreement (which gains a live classes section) and
  presses "I accept" (`private.school_deal_accepted`). Live classes switch on
  when the live deal is accepted and in force.
- **Opting out is another new deal** without `live_percent`. Scheduled classes
  are cancelled (learners are emailed); hours already paid for remain until the
  passes that paid them end.
- **Each payment keeps its cut.** The checkout fixes the live part in
  shillings beside the deal's cut, rounded down like `private.deal_cut_kes`
  (`payments.live_percent`, `payments.live_share_kes`). A later change never
  alters a payment.
- **Paystack.** `private.paystack_expected` gives the subaccount the total
  percentage (deal plus live) as `percentage_charge`, and the checkout's exact
  `transaction_charge` is the deal's cut plus the live cut (plus the
  self-enrolment part, unchanged). The school's part still pays Paystack's fee.
- **The books.** The live part is DriveRush's revenue like the cut. As built
  (2026-12-19) it is booked with the cut as the platform fee (4020), and its
  own line is read from `payments.live_share_kes`; a revenue account of its
  own is a later change ([status.md](status.md)).
- **Who sees the numbers.** The school's dashboard, its agreement and the
  DealNotice show its live percentage. **Public pages never state it**, nor
  the cut (owner, 2026-12-10): the help guide says only "Live classes change
  your deal: see your agreement".

What the school gives up: on a KES 700 pass at 40%, the school's part goes from
KES 420 to KES 350. A school may raise its price to make that back; the price
is its own.

## The weekly hours formula

Decided by the owner on 2026-12-18: each school gets a **weekly allowance** of
hours, from its active students and DriveRush's cut, and the formula must leave
good profit.

### The variables

| Symbol      | Meaning                                                                                 | Where it comes from                                |
| ----------- | --------------------------------------------------------------------------------------- | -------------------------------------------------- |
| W           | A week: Monday 00:00 to the next Monday 00:00, Nairobi time                             |                                                    |
| p           | A school pass of this school that ran during W (succeeded, not refunded)                | `learner_subscriptions` with its `payments` row    |
| live_cut(p) | The live part of that pass, in KES                                                      | `payments.live_share_kes`                          |
| days(p, W)  | How much of W the pass ran, as a fraction of the pass's own length                      | `starts_at`, `ends_at`                             |
| N           | Active students: distinct learners with a school pass running on the school's track now | `learner_subscriptions`                            |
| s           | The share of the live money spent on hours                                              | `live_settings.spend_share`, **50%** to start      |
| c           | The cost of one learner-hour, KES                                                       | `live_settings.learner_hour_kes`, **1.5** to start |
| cap         | The largest class                                                                       | `live_settings.max_learners`, **200**              |

### The formula

```
Live money this week     L(W) = Σ over passes p of  live_cut(p) × days(p, W)

Budget this week         B(W) = s × L(W)                       (KES)

Learner-hours this week  S(W) = B(W) ÷ c

Class-hours shown        H(W) = S(W) ÷ min(N, cap)
```

`days(p, W)` spreads each pass's live part over the days it runs, so a month's
pass gives about a quarter of its live part to each week it covers, a pass sold
on Thursday adds its share from Thursday, and the total over the pass's life is
exactly its live part. Nothing jumps when a pass ends mid-week.

**The school spends learner-hours, not class-hours.** The Durable Object counts
every learner's connected seconds while a class is live, and only those come off
the budget. H is the same budget shown as "hours of class if every active
student came", which is the number a school can plan with. At 70% attendance a
school gets about 1.4 times H in real hours of class, at the same cost to us.

### The short form

If every pass is the same price P, the live percentage is u and N is at most
200, then L(W) ≈ N × u × P ÷ 4.345 (4.345 weeks in a month) and **N cancels**:

```
H ≈ s × u × P ÷ (4.345 × c)
```

With s = 50%, u = 10% and c = KES 1.5:

```
H ≈ P ÷ 130
```

The hours do not depend on how many students the school has, because each
student's pass pays for their own seat. A school with more than 200 active
students gets N ÷ 200 times as many hours, because it needs more than one class
to fit everyone.

### Worked examples

Class-hours a week (rounded down to the half hour), and what DriveRush keeps
per student per month in the worst case (every student at every hour), for a
school on a 40% deal before opting in:

| School's price P | Class-hours a week | Deal's cut (kept in full) | Live part | Most spent on video | DriveRush keeps at least | School's part (was) |
| ---------------- | ------------------ | ------------------------- | --------- | ------------------- | ------------------------ | ------------------- |
| KES 300          | 2                  | 120                       | 30        | 15                  | **135**                  | 150 (180)           |
| KES 500          | 3.5                | 200                       | 50        | 25                  | **225**                  | 250 (300)           |
| KES 700          | 5                  | 280                       | 70        | 35                  | **315**                  | 350 (420)           |
| KES 1,000        | 7.5                | 400                       | 100       | 50                  | **450**                  | 500 (600)           |
| KES 1,500        | 11.5               | 600                       | 150       | 75                  | **675**                  | 750 (900)           |
| KES 3,000        | 23                 | 1,200                     | 300       | 150                 | **1,350**                | 1,500 (1,800)       |

A school with 60 students on a KES 700 pass:

1. L(W) = 60 × 70 ÷ 4.345 = KES 967 of live money a week.
2. B(W) = 50% × 967 = KES 483.
3. S(W) = 483 ÷ 1.5 = 322 learner-hours.
4. H(W) = 322 ÷ 60 = 5.4, shown as **5 hours** of class this week.
5. Worst case, DriveRush spends KES 483 and keeps KES 484 of the live money, on
   top of the KES 3,866 a week of its usual cut from those students.

A school with 350 students on a KES 1,000 pass: H = (350 × 100 ÷ 4.345 × 50% ÷
1.5) ÷ 200 = 13.4, shown as 13 hours: two classes of 175 can run 6.5 hours
each, or one class of 200 for 13.

### Why the real profit is higher than the table

- **Attendance is below 100%.** Only learners actually in a class are counted.
- **c has a 50% margin** until it is measured. At the estimated KES 0.97, the
  same budget buys about 50% more than we give.
- **The first 1,000 GB a month are free.** Until live classes pass about 6,600
  learner-hours a month in total, the video bill is zero, and the whole live
  part is profit.
- **Live classes sell passes.** A learner needs the school's pass to join its
  classes. Each pass sold raises DriveRush's usual cut as well as the live part.

### A month for the whole business, as an example

Twenty schools opt in, 50 students each on a KES 700 pass, and every school uses
every hour with every student present (a ceiling, not a forecast):

| Line                                                                              | KES a month |
| --------------------------------------------------------------------------------- | ----------- |
| Live money (20 × 50 × 70)                                                         | 70,000      |
| Budget for hours (50%)                                                            | 35,000      |
| Learner-hours that budget allows (÷ 1.5)                                          | 23,333      |
| Real data: 23,333 × 0.15 GB = 3,500 GB, less 1,000 free, × $0.05 × 129            | 16,125      |
| Workers Paid                                                                      | 645         |
| R2 for recordings (about 440 classes at about 20 MB: 9 GB, inside the free 10 GB) | 0           |
| **Real cost of live classes**                                                     | **16,770**  |
| **Profit on the live part**                                                       | **53,230**  |

DriveRush's usual cut from those 1,000 students (KES 280,000 a month) is
untouched.

## Rules around the formula

| Rule                      | Detail                                                                                                                                                                                                                                                                                                                                             |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The week                  | Monday 00:00 Nairobi time. Hours unused at the end of a week are gone; they do not carry over                                                                                                                                                                                                                                                      |
| The minimum               | At least **1 class-hour** a week (that is, min(N, cap) learner-hours) once the school has one running pass with a live part. Less is too short to teach. Even at the cheapest pass the minimum costs less than the live part it comes from                                                                                                         |
| Never cut off mid-class   | A live class always finishes. The host is warned at 15 minutes left. Any overrun comes off the next week's budget                                                                                                                                                                                                                                  |
| Starting needs hours      | A host cannot start a class when the week's budget is used up (overrun included); the dashboard says when it comes back                                                                                                                                                                                                                            |
| Scheduling                | The form shows "This class uses up to X of your Y hours left this week", from the class's length and how many are invited                                                                                                                                                                                                                          |
| The first month           | For the first 4 weeks after the live deal starts, every running pass of the school counts as if it carried the live part, and DriveRush pays (proposed: passes sold before opting in pay no live part, and a school would otherwise have almost no hours until its students renew). Worst case for a school of 60 on KES 700: about KES 2,100 once |
| Free passes               | Tester passes and free time (`admin_grant_time`, `free_pass_invites`) have no live part: those learners may join, and add nothing to L                                                                                                                                                                                                             |
| Refunds                   | A refunded pass's live part leaves L for the weeks not yet over; learner-hours already used stay used                                                                                                                                                                                                                                              |
| Who counts as using hours | Learners only, from the moment the class starts to the moment they leave or it ends. Hosts, co-hosts, support and the waiting room do not count                                                                                                                                                                                                    |
| Data saver learners       | Count the same as anyone (simple, and it errs in our favour)                                                                                                                                                                                                                                                                                       |
| Several classes at once   | They share the one weekly budget                                                                                                                                                                                                                                                                                                                   |
| Rounding                  | H is shown rounded down to the half hour; the minutes left are shown exactly                                                                                                                                                                                                                                                                       |

## Where the formula lives

- **One source of truth**: `private.live_allowance(school_id, week_start)` in
  the database ([data-model.md](data-model.md#functions)), answering L, B, S,
  the learner-hours used, the overrun carried, and H.
- **A mirror for the screens**: `apps/web/app/lib/live/allowance.ts`
  (`liveHours`, `weeklyHoursAt` for the su's table), kept in step with
  `private.live_hours` by `apps/web/test/db/live-allowance.test.ts`. It moves
  to a package when the live app's scheduling form needs it.
- **The settings** (`s`, `c`, the live percentage's default and range, the
  ceiling, the minimum, the first-month weeks, the cap) are the su's, in
  `/console/live`, every change recorded in `platform_audit_events`, like the
  prices ([schools/payments.md](../schools/payments.md)).

## Measuring c

1. **The spike** measures the GB per learner-hour on real phones
   ([roadmap.md](roadmap.md#the-spike)) and sets c to that × $0.05 × 129 × 1.5.
2. **Every month** for the first three months, then every quarter, the su's
   live page in the console shows: GB sent (from Cloudflare's analytics),
   learner-hours (from attendance), the real cost per learner-hour (ignoring the
   free 1,000 GB, so it is never flattering) and the gap to c.
3. Lower c to the measured cost × 1.25 when it has held for a month. Raise it at
   once if the measured cost passes it.
4. The dollar rate is reviewed with c.

## What would change the plan

| If                                                                 | Then                                                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| The spike measures far more data per learner-hour                  | Lower the video layers learners get by default, or raise c; the formula still caps the spend                        |
| Schools want classes for learners who pay them in cash, not passes | The school buys passes in bulk for its students (proposed, [open-questions.md](open-questions.md)); no subscription |
| Cheap schools find their hours too few                             | Raise s for them, or set a minimum live part in shillings                                                           |
| Cloudflare's prices change                                         | c moves; the formula keeps the same share of profit                                                                 |
