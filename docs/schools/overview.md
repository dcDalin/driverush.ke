# The schools platform: an overview

DriveRush is a free trainer for the Kenyan driving test: the Model Town Board
and the road signs, on a phone. The schools platform lets the country's
driving schools use it with their own learners. A school gets its learners on
DriveRush in its own colours, can sell them a pass at its own price, and keeps
the money. DriveRush keeps a fixed share of each pass a school sells.

This page explains what the platform does and why, in plain English. It has no
code. [how-it-works.md](how-it-works.md) follows the same journey through the
files.

## The people

| Who                 | What they do                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Learner**         | Practises on the board and the signs. May belong to one driving school at a time, and may buy a pass.                                                                        |
| **School owner**    | Runs one school on DriveRush: its profile, branches, admins, students, price and bank. Sees the school's money.                                                              |
| **Branch admin**    | Works at one or more of a school's branches and adds and looks after the learners there. Sees nothing outside those branches.                                                |
| **DriveRush staff** | Set schools up, make and publish their liveries, check their banks and run DriveRush's books, from the console. Never add students, set a price or send a bank for a school. |
| **su**              | A staff member who can also make other staff.                                                                                                                                |

Accounts are optional for learners: the board and the signs work without one.
Signing in (Google first, or email and password) keeps progress across phones
and is needed to join a school or buy a pass.

## A school's journey

### 1. DriveRush sets the school up

Most driving schools are not tech savvy, so DriveRush staff do the first work
for them in the console:

- create the school, with or without its owner's email;
- fill in its profile (tagline, about, contacts, socials, colours) and logos;
- add its branches, with address, map pin, phone and hours;
- add its first admins, tied to their branches;
- make its **livery**, the school's own car paint, roof board, banner and
  posters on the board, and publish it;
- start its sponsorship, so its cars take turns on the board.

Until it is handed over, the school is in **set-up**: hidden from learners,
the board and the public pages, and it takes no students.

### 2. The owner takes over

Staff hand the school over to the owner's email. The owner gets an email
saying what is done and what is left; admins staff added are emailed too.
On the school's dashboard, "Get your school ready" leads the owner through
the rest: their bank first (a school can set its price once its payments are
set up), then their price.

A school appears on the public site and the board only when it is active and
has a logo, some words about itself and at least one open branch.

### 3. Branch admins add learners

An admin adds a learner by email at their branch. That is an invitation, not
a sign-up: the learner gets an email and says yes on DriveRush (or signs up
with that email, which says yes for them). Invitations lapse after 30 days
and can be sent again a few times; the school can withdraw one, move a
learner to another branch, or release them.

Someone two schools invite chooses one. A learner belongs to one school at a
time.

### 4. What a learner gets

- **With a school:** the board wears their school's paint, roof board and
  posters, every time.
- **With a pass:** the whole course opens. Levels 1 to 16 are free for
  everyone; a pass unlocks the rest and the second mock test, for 60 days.

A learner buys a pass either from DriveRush (KES 1,000) or through their
school, at the school's price.

### 5. The money

A school sets any price it likes, as long as it is at least DriveRush's share
plus a small minimum for the school (KES 300 + KES 50 today). There is no
ceiling.

When a learner pays a school's price through Paystack, Paystack splits the
payment: DriveRush's fixed share comes to DriveRush, the rest goes straight to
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

## Why it is built this way

- **Schools are data, not code.** Adding a school or changing its look needs
  no deploy: it is rows in the database and pictures in storage
  ([media.md](media.md)).
- **Cheap phones and costly data.** A school's pictures are small, named by
  their content and cached for a year, so a phone downloads each one once and
  keeps working offline.
- **The database guards itself.** Who may do what is enforced by the
  database (row level security and checked functions), not only by the pages,
  so a mistake in a page cannot let an admin see another branch.
- **Free stays free.** No ads; schools' sponsorship and passes pay for
  DriveRush.
- **Live dashboards.** When an admin adds a learner or a payment lands, the
  owner's dashboard and the console update without a reload.

## Where next

- Using the console or the dashboard: [console.md](console.md).
- How it works in the code: [how-it-works.md](how-it-works.md).
- Words you meet: [glossary.md](glossary.md).
