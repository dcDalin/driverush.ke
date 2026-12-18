# Schools platform glossary

**Audience: everyone.** Every term the school dashboard, the console, the
code and these docs use, in alphabetical order. Values (how many, how long,
how much) are left out on purpose: they live in
[reference.md](reference.md#4-limits) and [payments.md](payments.md).

- **Accept (team invite):** How someone joins a school's team (owner,
  2026-11-30): every owner and admin invite waits for the person's yes on
  `/school` or the school switcher (`school_accept_member_invite`), whether or
  not they have an account. Signing up joins nothing.
- **Agreement:** A school's deal with DriveRush written out: the dashboard's
  Agreement page (`/school/:schoolId/agreement`), the PDF
  (`agreement.pdf`) and the DealNotice email say the same words
  (`deal-words.ts`). [Payments](payments.md#the-deal-owner-2026-12-03).
- **Active (school):** The status of a school that invites learners and whose
  owner and admins can work. It is public only once it is also ready (see
  _Readiness_). [Reference](reference.md#31-school-status).
- **Add many:** The dashboard's way to invite a whole class to one branch at
  once, by pasting emails or picking a CSV (`school_add_students`). Each email
  gets its own answer: invited, or why not.
- **Activity:** The school's audit trail on its dashboard
  (`/school/:schoolId/activity`) and the console's school Activity tab. The
  owner reads all of it, an admin what they did. See _Audit trail_.
- **Adjusting entry:** A journal entry a su posts by hand in the console's
  Finance, Journal tab, with a reason. It must balance and is never dated in a
  closed month (`admin_post_adjustment`).
- **Admin (school admin, branch admin):** Someone the owner invites to run
  the school's students. They work in every branch of the school (owner,
  2026-11-30): their assigned branch is only where forms start (see _Default
  branch_). They read the team and the branches, never change them, and
  never see the bank, the price, the profile or the Money page. They can be
  an admin of several schools, and can leave. A school has a capped number,
  waiting invites included. [Reference](reference.md#23-school-roles-and-learners).
- **Archived:** A school put away: off the site and the board, listed under
  Archived in the console. It cannot be handed over.
- **Audit trail:** One row per change in a school, by whom, as they were
  then (`school_audit_events`, written by `private.audit`). Append-only for
  everyone. [Audit trail](../audit.md).
- **Bank request:** The bank an owner sends from the Passes page. The server
  makes a Paystack subaccount and stores it as waiting
  (`school_request_bank`); staff approve or turn it down
  (`admin_review_bank`). The live bank keeps being paid meanwhile.
  [Payments](payments.md#a-schools-bank).
- **Bearer:** Who pays Paystack's fee on a payment. On a school pass it is the
  school's share (`bearer: "subaccount"`), so DriveRush always receives its
  cut whole. [Payments](payments.md).
- **Board still:** The site's one picture of the 3D board, plain cars, in
  `public/og/` with its blur. Schools' liveries had their own until
  2026-12-05. [Media](media.md#the-sites-board-picture-owner-2026-12-05).
- **Book:** One set of accounts in the ledger: DriveRush's own, and one per
  school that is the school's statement with DriveRush and Paystack
  (`ledger_books`). [Payments](payments.md#the-books-owner-2026-11-28).
- **Branch:** One of a school's places. Every student link and every admin
  belongs to branches, and a closed branch takes no new students
  (`school_branches`).
- **Branch details:** A branch's address, map pin, phone and opening hours,
  shown on the school's public page and its map
  (`school_update_branch_details`).
- **Branch map:** The map of a school's open branches on its public page,
  loaded only as it scrolls near (`app/components/school/branch-map.tsx`).
- **Chargeback:** Money taken back from a payment through a dispute. On a
  school pass it is a loss on DriveRush's share and comes off what the school
  is due, flagged for staff (`journal_kind` `chargeback`).
- **Checkout:** A learner starting to pay for a pass. The database fixes the
  amounts, shares, today's price and the pass's length
  (`start_pass_checkout`), never the browser, and Paystack takes the money
  on its own page. Refused (`pass_running`) while a pass runs on that
  track. [Payments](payments.md).
- **Chosen pass (chosen track):** The track the app loads for a learner:
  its board progress, its livery, its pass. The latest `chosen_at` in
  `learner_tracks` wins; a new pass is chosen at once. The learner switches
  from the account menu (`MyPasses`) or the "Playing on" chip above the
  levels (`choose_track`, `/api/me/tracks`). Owner, 2026-11-30.
- **Closed month:** An accounting month a su has closed: no entry may be dated
  inside it, and a late event goes in the open month. See _Period close_.
- **Current student:** A student the dashboard still shows: an invite until
  30 days after it lapsed, an enrolment until 30 days after its pass ended
  (`private.link_is_current`). The rest are _Past students_.
- **Console:** DriveRush staff's dashboard at `/console`: schools, payments,
  finance and staff. [Console guide](console.md).
- **Declined:** A learner's invite they said no to. The "no thanks" is theirs
  alone (`school_invite_declines`): to the school the invite stays pending
  until it lapses, and "Email again" sends nothing. A team invite declined is
  different: the school sees it, as "Declined" on the Team page for 30 days.
- **Deal:** What DriveRush keeps of each pass a learner buys through a school
  (owner, 2026-12-03): a percentage of the school's price, 10% to 50% (40%
  unless agreed otherwise; owner, 2026-12-06, 40% since 2026-12-10), rounded down to the shilling
  at checkout (`private.deal_cut_kes`), set by staff per school for a term
  (6 months), never edited (a change is a new deal, `school_deals`). The one
  in force is the latest that has started; the owner says they read it.
  [Payments](payments.md#the-deal-owner-2026-12-03).
- **Default branch:** The branch an admin was assigned. Forms that add or
  move a student start there (`defaultBranchId` in
  `app/lib/school/branches.ts`); it limits nothing.
- **Draft (livery):** A livery staff have uploaded but not published. Only
  staff see it, by preview (`?livery=` on the board).
- **DriveRush pass:** The pass a learner buys on their own: a month
  (`learner_pass`) or three months (`learner_pass_3m`), at the su's list
  price or a live offer. All of it goes to DriveRush. Compare _School pass_.
- **Email again:** Sending a waiting invite again, which renews it. Limited in
  number and spacing (see _Resend limit_). One tap, with no modal.
- **End reason:** Why an enrolment ended: `released` (the school) or `left`
  (the learner). [Reference](reference.md#32-student-link-status-and-end-reason).
- **Ended:** An enrolment the school released or the learner left; its end
  reason says which. A pass running out ends no link: see _Read-only track_.
- **Enrolled:** A learner who paid a school's pass: their link is `active`.
  It stays so after the pass ends, so the school keeps a view.
- **Enrolment source:** How a learner came to a school
  (`school_student_links.source`): `invite`, `bulk` (with a class) or
  `school_code` (they found the school and paid on their own; the roster
  says "Joined by themselves"). `added_by` is who invited them.
- **Branch choice:** How a learner who joined by themselves got their
  branch (`school_student_links.branch_choice`): `picked` on `/pass`, or
  `assigned` (they left it, so the school's first open branch). The school
  sees which; moving them clears it.
- **Enrolled by the school:** A learner who joined by themselves whom the
  school has since taken on as its own ("Enrol as your student",
  `school_enrol_self_joined`; `school_enrolled_at`, `school_enrolled_by`).
  Their next pass is the school's price, with no self-enrolment fee.
- **Entitlement:** What a learner gets now, from `my_entitlement()`, for the
  track they chose: their tier, whether its pass runs, and whether its
  progress may be saved (`writable`). [Database access](../database-access.md).
- **Expired:** An invite past its `expires_at` ("Invite expired" on the
  students list). See _Lapsed_. A pass that ran out shows as "Pass ended";
  see _Read-only track_.
- **Extension (retired):** "30 more days" (`learner_extension`), switched
  off by the owner on 2026-12-06: checkout answers `unknown_plan`. A learner
  renews with another month.
- **Frame:** The dashboard shell (side menu, top bar) that reads everything
  once, with one page per section under it: `app/routes/layouts/school-layout.tsx`
  and `app/routes/layouts/console-layout.tsx`.
- **Free time:** Days of the full course DriveRush gives without money: an
  inviter's 7 days (source `referral`) or the su's grant ("Give free time",
  `admin_grant_time`, source `grant`, plan `staff_grant`). Added on the own
  track after what runs.
- **Free pass:** Months of free time the su emails to one person trying
  DriveRush (`free_pass_invites`, `/console/free-passes`); only an account
  with that confirmed email starts it, at `/free-pass/:inviteId`. A learner
  who started one is a tester.
- **Free tier:** A signed-in learner whose chosen track has no pass running.
  The exclusive liveries (promotions) take turns on their board.
- **Full access:** Whether a pass is running on the chosen track. It is the
  one gate for locked content (`hasFullAccess`), and only bites when the
  build has passes on.
- **Get your school ready:** The owner's guided list on their overview:
  profile, logo, a first branch, a bank, first students. The first three make
  the school public.
- **Guard:** The check inside a SQL function that refuses the wrong caller
  (`forbidden`), as opposed to the grant that decides who may call it at all.
  The rules are in `supabase/schemas/README.md`.
- **Hand-over:** Staff give a school to its owner by email
  (`admin_hand_over_school`). The owner is invited and takes the school when
  they accept. A school in set-up goes live and its held admin invites are
  emailed; for a live school it is a change of owner.
  [How it works](how-it-works.md).
- **Held invite:** An admin invite staff added while the school is in set-up.
  Nobody is emailed until the hand-over (`admin_hand_over_school` queues their invites).
- **Hi and lo (wraps):** The two sizes of each car's paint in a livery. The
  board picks by quality tier; the line-up always wears lo.
  [Media](media.md#graphics-memory).
- **Idempotency key:** The key every journal entry carries so the same event
  posts once, however many times it is reported.
- **Invite:** A school's add of an email: a student link that waits as
  `pending` until the learner pays the school's pass, or a member invite that
  waits until the person accepts or declines it. It lapses if not sent again. [Database access](../database-access.md#school-links-school_student_links).
- **Journal entry:** One event in a book (a sale, a day's earnings, a payout,
  a refund, a chargeback, an adjustment, a reversal), with two or more lines
  that balance (`journal_entries`, `journal_lines`).
- **Keep the previous owner:** A hand-over option: the owner being replaced
  stays on as an admin of every open branch.
- **Lapsed:** An invite past its `expires_at`. It stays `pending` but nothing
  takes it up, offers it or counts it until it is sent again.
- **Ledger:** DriveRush's double-entry books on accrual, in
  `supabase/schemas/ledger/`. Clients never write to it: `private.post_entry`
  is the one way in. [Payments](payments.md#the-books-owner-2026-11-28).
- **Left:** The end reason when a learner leaves a school themselves. They
  keep the pass until it ends.
- **Line-up:** The row of cars in a lane options lesson. They all wear one
  school's paint per lesson visit, at the lo size.
- **Link (student link):** A school's tie to a learner's email in one branch
  (`school_student_links`). It starts as an invite and becomes an enrolment
  once the learner pays the school's pass. History is kept: re-adding makes
  a new row.
- **Live (livery):** The school's one shown livery. Publishing another retires
  it (`admin_publish_livery`).
- **Livery:** A school's look on the board, made by DriveRush: car wraps, roof
  board, banner, posters, marks, thumbnails and stills, all paths in the
  school-media bucket (`school_liveries`). [Media](media.md).
- **Manifest (`board_schools`):** The one list the app reads of every public
  school: profile, open branches, whether it sponsors today, and its live
  livery. Cached by the server and the CDN. [Media](media.md#how-it-reaches-phones-and-stays-cheap).
- **Min price:** The lowest price a school may set, `private.school_min_price(school)`:
  KES 100, the same for every school (`min_school_price_kes`, set by the su;
  owner, 2026-12-06). There is no ceiling. [Payments](payments.md).
- **Modal route:** A change drawn as a modal over its page, with its own
  address (`/school/:schoolId/team/add`), never a dialog kept in state.
  [Console guide](console.md).
- **Money page:** The owner's monthly statement at `/school/:schoolId/money`,
  read from the school's book. Owner only.
- **Nightly job:** `/api/cron/nightly`: Paystack payouts and the day's
  revenue. [Reference](reference.md#12-the-nightly-job).
- **Notification:** A message to one person, in the app (the bell) and by
  email if they want it, made by the database when something happens
  (`notifications`). Each kind is switched on or off per person.
  [Notifications](../notifications.md).
- **Notification scope:** How much of a school a person hears: `all`,
  `mine` (their branches and the students they added) or `none`. Owners
  start on all, admins on mine (`notification_scopes`).
- **Owner:** The school's one su, invited by DriveRush staff at creation or
  hand-over. Runs branches, team, profile, price and bank; sees every branch.
- **Paid tier:** A learner on their own track with its pass running.
- **Offer:** A price the su runs on a DriveRush pass for a while, below its
  list price (`price_offers`; the launch's KES 10 month). Checkout charges it
  while it is live (`private.current_price`). Never on a school's pass.
  [Payments](payments.md#prices-the-su-runs-owner-2026-12-06).
- **Pass:** A calendar month of the full course (or three, on the
  three-month DriveRush pass), bought through Paystack
  (`learner_subscriptions`; the plans are in [payments.md](payments.md)).
  Each pass belongs to a track: passes on different tracks run at once, on
  one track one at a time (owner, 2026-12-06). An invite opens nothing; paying the school's pass
  is how a learner joins it.
- **Pass code:** The short code a school hands out (HELTZ), made from its
  short name. `driverush.ke/pass?code=` opens its school pass.
- **Pay to join:** How a learner joins a school (owner, 2026-11-30): the
  invite's Join, in the account menu, on `/account/schools` and in the email,
  opens the school's checkout (`/pass?invite=`), and `settle_payment` enrols
  them. A school sees a learner's progress only after it. Signing up joins
  nothing by itself.
- **Past student:** A student no longer current (see _Current student_):
  on the roster's "Past students" (`when=past`) and nowhere else on the
  dashboard.
- **Payout:** Paystack sending money to a bank: DriveRush's, or a school's
  through its subaccount. Imported each night (`paystack_settlements`) and
  posted as a journal entry. [Payments](payments.md#payouts).
- **Pending:** A student link not paid yet, or a member invite still waiting
  for a yes; a payment started and not paid.
- **Period close:** A su closing an accounting month that is over
  (`admin_close_period`). It can be reopened with a reason
  (`admin_reopen_period`).
- **Persona:** One of the demo accounts the tests and the seed share. Who is
  who: `seed/README.md`.
- **Platform audit trail:** DriveRush's own append-only record of what
  belongs to no school: a price, an offer, the school pass's terms, free
  time, a payment settled while a pass ran (`platform_audit_events`,
  `private.platform_audit`). The su reads it on the console's Pricing page.
- **Platform role:** `driverush_su`, `driverush_admin` or `user`
  (`user_roles`). School rights are separate, in `school_members`.
- **Read-only track:** A track whose pass has ended (`writable` false). Its
  progress stays to look at but cannot be saved, and every level is walled
  there; the learner can renew it or go back to their own progress. The
  school sees "Pass ended (view only)".
- **Readiness:** Whether an active school is public: a logo, a tagline or about
  text, and an open branch (`private.is_active_school`, mirrored by
  `app/database/schools/readiness.ts`). Until then it is on no page and no
  board.
- **Realtime topic:** A private broadcast channel a dashboard listens on
  (`school:<id>`, `console`). The message names only the table that changed;
  the page re-reads its loaders. [Reference](reference.md#11-realtime).
- **Recognition:** Earning a pass's DriveRush share day by day, moved from
  unearned to revenue each night (`ledger_recognise`).
- **Rejoin:** A learner coming back to a school that released them (or that
  they left) and invited them again, while their pass with it still runs:
  no payment (`learner_accept_school_link`, "Rejoin" on `/pass`).
- **Release:** A school ending a learner's enrolment now
  (`school_release_student`; end reason `released`). The learner is emailed,
  and keeps the pass and its livery until it ends; the school stops seeing
  them.
- **Renew:** The learner buying the same pass again (a school's at its
  price, or their own) once it has ended (one pass at a time on a track).
  It goes on the same track. `/pass` says "runs to <date>, you can renew
  from that day" until then.
- **Resend limit:** An invite is sent a capped number of times, with a minimum
  gap between sends (`private.invite_resend`). After the last, withdraw it and
  add the person again. [Reference](reference.md#4-limits).
- **Retired:** A livery taken off the board. It can be published again or
  deleted; its files stay.
- **Reversal:** The one way to correct a journal entry: the same lines on the
  other side, dated today (`admin_reverse_entry`). Entries are never changed.
- **Roof board:** The sign on a school car's roof, part of its livery
  (`school_liveries.top_board`, with its size in metres). Optional: a
  livery for cars with none (a ride-hailing partner's, some schools') has no
  `topboard.webp` and a null `top_board`.
- **`saveCrisp`:** The encoder every livery picture goes through
  (`scripts/sponsor-art/encode.mjs`): it keeps the smallest of three
  near-lossless or lossless WebP encodings. [Media](media.md#formats-owner-2026-11-29).
- **School pass:** A month bought through a school (`school_pass`), at the
  school's own price, never discounted. Paystack splits it: DriveRush's cut (the deal's percentage of the price) to DriveRush, the
  rest less Paystack's fee to the school's bank. Compare _DriveRush pass_.
- **School tier:** A learner whose chosen track is a school's, with its pass
  running and the school active. Their board shows that school's live
  livery.
- **School switcher:** The menu in the dashboard's top bar that lists the
  schools a person runs, each with its unread notifications, and how many
  invitations wait for their answer
  (`app/components/school/school-switcher.tsx`).
- **School-media bucket:** The public Supabase Storage bucket for logos and
  livery files, named by content and cached a year. Only staff write livery
  files; logos go through the server. [Media](media.md#the-bucket).
- **Security manifest:** `supabase/tests/database/000_security_manifest.test.sql`:
  the declared access of every function, table and policy, checked by pgTAP.
- **Self-enrolment fee:** What a learner pays DriveRush on top of a school's
  price when they join it by themselves, without its invite (owner,
  2026-12-05): KES 200 on each pass (`self_enrol_fee_kes` of the
  `school_pass` plan), until the school enrols them as its own. DriveRush
  keeps KES 194 and leaves KES 6 with the school for Paystack's fee on it
  (`self_enrol_paystack_cover_kes`), so the school's share is unchanged.
  [Payments](payments.md#self-enrolment-owner-2026-12-05).
- **Set-up (status `setup`):** A school created with no owner. Staff prepare
  its profile, branches, team and livery while it is hidden from everyone and
  nobody is emailed. It leaves set-up only by a hand-over.
- **Settle:** Marking a verified payment paid, adding its pass to its track,
  enrolling the learner for a school pass and posting its entries, in one
  transaction (`settle_payment`). Settling twice changes nothing.
- **Signed in for staff:** A password or Google session. A console role counts
  only on one; an emailed code plays as a plain learner
  (`private.signed_in_for_staff`). [Reference](reference.md#22-the-staff-session-rule).
- **Split:** Paystack dividing a school pass at source between DriveRush's
  balance and the school's subaccount, so DriveRush never holds a school's
  money. [Payments](payments.md).
- **Sponsorship:** A period (Kenyan dates) in which the site names a school,
  with a live livery, among the board's driving schools: its logo in their
  row (footer, home, About, the board page) and "sponsor" on its page
  (`school_sponsorships`). Its cars still show only to its own learners;
  everyone else sees promotions. "End today" stops it from tomorrow.
- **Staff:** DriveRush su and admin together, the console's people. They set
  schools up, never touch students, the price or the bank, and never enter a
  school's own dashboard.
- **`STAFF_INTENTS`:** The dashboard intents staff may post from the console:
  branches, team, profile and logos (`app/lib/school/action.server.ts`).
  [Reference](reference.md#9-action-intents).
- **Statement:** A school's book: what Paystack owed it, each pass, DriveRush's
  and Paystack's fees, payouts. Read on the Money page and in the console's
  Finance with `?book=`.
- **su:** `driverush_su`, the platform's super-user: everything staff may, plus
  staff roles, setting a bank directly, refunding DriveRush's own passes and
  changing the books. A
  school's owner is sometimes called its "school su".
- **Subaccount:** A school's Paystack account (`ACCT_...`) that receives its
  share of a school pass and settles to its bank. Made by the server from the
  owner's bank; switched off when replaced.
- **Suspended:** A school taken off the site and the board. Its owner and
  admins read but change nothing until DriveRush opens it again.
- **Tier:** What a learner gets on the chosen track: `school` (that school's
  cars), `paid` or `free` (the exclusive liveries take turns; guests see
  what free learners see). Separate from full access.
- **Track:** One line of a learner's progress (`learner_tracks`, owner,
  2026-11-30): their own, made at sign-up, and one per school they paid,
  made at the first payment as a copy of the board they were on. Only the
  board course is kept per track; every other store stays on the own track.
- **Trial balance:** Every account's debits, credits and balance in a book on a
  day (`ledger_trial_balance`).
- **Unearned revenue:** A pass's DriveRush share not yet earned: service still
  owed, a liability until the pass's days pass.
- **Withdraw:** A school taking back an invite nobody has taken up: a student
  link (`cancelled`) or an admin invite. The person is told if it was sent.
