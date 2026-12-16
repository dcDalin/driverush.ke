# The schools platform: an overview

DriveRush is a free trainer for the Kenyan driving test: the Model Town Board
and the road signs, on a phone. The schools platform lets the country's
driving schools use it with their own learners. A school gets its learners on
DriveRush in its own colours, can sell them a pass at its own price, and keeps
the money. DriveRush keeps a percentage of each pass a school sells.

This page explains what the platform does and why, in plain English. It has no
code. [how-it-works.md](how-it-works.md) follows the same journey through the
files, and [the business model](../business-model.md) puts the prices, the
split, passes and every edge case on one page.

## The people

| Who                 | What they do                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Learner**         | Practises on the board and the signs. Joins a driving school by paying its pass, may hold several passes at once (their own, and one per school) and chooses which one to play. |
| **School owner**    | Runs a school on DriveRush: its profile, branches, admins, students, price and bank. Sees the school's money.                                                                   |
| **Branch admin**    | Adds and looks after the school's learners, in every branch. Assigned to a branch, which is only where their forms start. Reads the team and the branches; changes neither.     |
| **DriveRush staff** | Set schools up, make and publish their liveries, check their banks and run DriveRush's books, from the console. Never add students, set a price or send a bank for a school.    |
| **su**              | A staff member who can also make other staff.                                                                                                                                   |

Accounts are optional for learners: the board and the signs work without one.
Signing in (Google first, or email and password) keeps progress across phones
and is needed to buy a pass, which is also how a learner joins a school.

## A school's journey

### 1. DriveRush sets the school up

Most driving schools are not tech savvy, so DriveRush staff do the first work
for them in the console:

- create the school, with or without its owner's email;
- fill in its profile (tagline, about, contacts, socials, colours) and logos;
- add its branches, with address, map pin, phone and hours;
- invite its first admins, each with a default branch;
- make its **livery**, the school's own car paint, roof board, banner and
  posters on the board, and publish it;
- start its sponsorship, so the site names it among the board's schools.

Until it is handed over, the school is in **set-up**: hidden from learners,
the board and the public pages, and it takes no students.

### 2. The owner takes over

Staff hand the school over to the owner's email. The owner gets an email
saying what is done and what is left, and takes the school when they accept
the invitation; admins staff invited are emailed too. No one joins a
school's team without saying yes (owner, 2026-11-30), and someone may run
several schools: a switcher in the dashboard's top bar moves between them.
On the school's dashboard, "Get your school ready" leads the owner through
the rest: their bank first (a school can set its price once its payments are
set up), then their price.

A school appears on the public site and the board only when it is active and
has a logo, some words about itself and at least one open branch.

### 3. Branch admins add learners

An admin or the owner adds a learner by email at one of the school's
branches. That is an invitation, not a sign-up. The learner joins by paying the school's pass on DriveRush: the
email's button and the invite in their account both open the school's
checkout (owner, 2026-11-30). Signing up alone joins nothing, and the school
sees no progress until the learner pays. A "no thanks" stays private: to the
school the invitation just goes unanswered. Invitations lapse after 7 days
and can be sent again a few times; the school can withdraw one, move a
learner to another branch, or release them.

A learner may join several schools, each with its own pass. A learner can
also find a school and pay its pass with the school's code, with no
invitation: the roster says "Joined by themselves".

The dashboard shows the school's current students. Thirty days after a
learner's pass ends (or an invitation lapses) they move to "Past students",
so a school's everyday lists stay short as years go by.

### What everyone hears

Everything done in a school is recorded: who did it, as they were then
([audit trail](../audit.md)). The owner reads all of it on the Activity
page, an admin what they did. The same record tells the people it concerns:
a bell in the app, live, and an email for what matters most. Each person
chooses what they hear, per kind and per school
([notifications](../notifications.md)).

### 4. What a learner gets

- **A pass:** the whole course opens. Levels 1 to 16 are free for everyone;
  a pass unlocks the rest and the second mock test, for one calendar month
  (owner, 2026-12-06). A learner buys one from DriveRush (KES 1,200 a month,
  or three months at once, at the su's offer price when one runs) or through
  a school, a month at the school's price. Paying a school's pass is how
  they join it. One pass at a time on each: the learner renews once it
  ends.
- **One progress per pass.** Each pass keeps its own board progress. A
  school's pass starts as a copy of where the learner was, so nothing is
  lost. Passes with different schools run at the same time; the learner
  chooses which one the app loads, and its school's paint, roof board and
  posters come with it.
- **When a pass ends,** its progress stays to look at but cannot change.
  The learner can renew it or go back to their own progress. The school
  keeps seeing them, marked "Pass ended (view only)".
- **What a school sees:** only the progress on its own pass, never another
  school's or which pass the learner is playing.

### 5. The money

A school sets any price it likes, as long as it is at least KES 100, the
same lowest price for every school (owner, 2026-12-06). There is no ceiling.

What DriveRush keeps is the school's deal (owner, 2026-12-03): set by
DriveRush staff when they create the school, a percentage of the school's
price from 10% to 50% (25% unless agreed otherwise; owner, 2026-12-06), for
a term (6 months by default), and subject to change. At 25% and a price of
KES 700, DriveRush keeps KES 175 and the school KES 525, less Paystack's fee.
The owner gets it by email with the agreement as a PDF, reads it on the
dashboard's Agreement page and accepts it (until they do, the school takes
no new students); every change is a new deal, told the same way.

When a learner pays a school's price through Paystack, Paystack splits the
payment: DriveRush's percentage comes to DriveRush, the rest goes straight to
the school's bank, and Paystack's fee comes out of the school's part. The
school never pays DriveRush anything else.

The owner sends their bank details; DriveRush staff check them before any
money goes there. Until a bank is approved, the school cannot sell passes.

DriveRush keeps double-entry books for itself and for each school, closes them
month by month, and shows each owner their own statement. The details are in
[payments.md](payments.md).

### 6. On the public site

Every driving school DriveRush has researched has its own page under
`/driving-schools-kenya`: its published fees (or a note that it publishes
none), its courses, contacts and a map of its branches. A school on the
platform adds its own words and logo beside those facts, and its own branches
replace the researched ones.

A school on the platform that is fully set up (owner, 2026-12-16: public,
taking payments, its deal accepted and a livery live;
`private.school_has_public_page`) gets a page there by itself, researched or
not, named after it (`/driving-schools-kenya/acini-driving-school`): its own
words, branches on a map, its cars on the board in its livery (each to turn
round in 3D) with its roof board and classroom pictures, and how its learners
join it. The page, the guide's list, the sitemap and `/llms.txt` read one
list (`app/lib/school-pages.ts`); a school that stops being fully set up
drops out within the manifest's few minutes.

## Why it is built this way

- **Schools are data, not code.** Adding a school or changing its look needs
  no deploy: it is rows in the database and pictures in storage
  ([media.md](media.md)).
- **Cheap phones and costly data.** A school's pictures are small, named by
  their content and cached for a year, so a phone downloads each one once and
  keeps working offline.
- **The database guards itself.** Who may do what is enforced by the
  database (row level security and checked functions), not only by the pages,
  so a mistake in a page cannot let an admin see another school.
- **Free stays free.** No ads; schools' sponsorship and passes pay for
  DriveRush.
- **Live dashboards.** When an admin adds a learner or a payment lands, the
  owner's dashboard and the console update without a reload.

## Where next

- Using the console or the dashboard: [console.md](console.md).
- How it works in the code: [how-it-works.md](how-it-works.md).
- Words you meet: [glossary.md](glossary.md).
