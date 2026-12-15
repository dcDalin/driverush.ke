# A school's audit trail

**Audience: developers, staff and school owners.** Every change in a school
leaves one row saying who did what, as they were then (owner, 2026-11-30).
The owner reads their school's trail on the dashboard's Activity page, staff
read every school's in the console, and the same rows tell people what
happened ([notifications.md](notifications.md)).

## What is recorded

One row in `public.school_audit_events`
(`supabase/schemas/audit/tables/school_audit_events.sql`) per thing done:

| Column            | Holds                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------- |
| `school_id`       | the school                                                                                      |
| `branch_id`       | the branch it happened in, when there is one                                                    |
| `actor_id`        | who did it (null for the system)                                                                |
| `actor_role`      | what they were then (`public.audit_actor_role`): `owner`, `admin`, `staff`, `learner`, `system` |
| `action`          | what happened (`public.school_audit_action`, below)                                             |
| `student_link_id` | the student link it is about                                                                    |
| `member_id`       | the team member it is about                                                                     |
| `subject_user_id` | the person it is about (a learner who paid, an admin who left)                                  |
| `detail`          | ids and from/to values only, at most 1 KB, never text a client wrote                            |
| `occurred_at`     | the moment (`clock_timestamp()`, so a class added at once keeps its order)                      |

The actions (`supabase/schemas/audit/enums/audit_enums.sql`), and the
function that writes each:

| Group      | Actions                                                                                                                                                                                            | Written by                                                                                                                                                                                                                                                                                                                                          |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Students   | `student_invited`, `invite_resent`, `invite_withdrawn`, `student_moved`, `student_released`, `student_enrolled`                                                                                    | `supabase/schemas/students/functions/school_students.sql`, `supabase/schemas/students/functions/invite_resend.sql`, `supabase/schemas/billing/functions/self_enrolment.sql`                                                                                                                                                                         |
| Learners   | `learner_joined` (paid on an invite or with the code), `pass_renewed`, `learner_left`, `learner_rejoined`                                                                                          | `settle_payment` in `supabase/schemas/billing/functions/passes.sql`; `supabase/schemas/students/functions/student_months.sql`; `supabase/schemas/students/functions/learner_links.sql`                                                                                                                                                              |
| The team   | `admin_invited`, `admin_invite_withdrawn`, `admin_joined`, `admin_declined`, `admin_branches_changed`, `admin_removed`, `admin_left`, `owner_changed`                                              | `supabase/schemas/schools/functions/school_admins.sql`, `supabase/schemas/schools/functions/member_invites.sql`                                                                                                                                                                                                                                     |
| The school | `branch_created`, `branch_updated`, `profile_updated`, `logo_changed`, `price_changed`, `bank_sent`, `bank_reviewed`, `deal_set`, `deal_acknowledged`, `livery_published`, `school_status_changed` | `supabase/schemas/schools/functions/school_branches.sql`, `supabase/schemas/schools/functions/school_profiles.sql`, `supabase/schemas/billing/functions/school_passes.sql`, `supabase/schemas/billing/functions/school_deals.sql`, `supabase/schemas/schools/functions/school_liveries.sql`, `supabase/schemas/schools/functions/admin_schools.sql` |

A class added at once ("Add many") carries one batch id in each row's
`detail` (`bulk`), so it reads as one thing and makes one notification.

A new deal (`deal_set`) keeps `deal_id`, `percent` and `from_percent` (what
DriveRush keeps of each pass, a percentage of the school's price since
2026-12-06), `starts_on` and `ends_on`; the Activity page reads it as "set
DriveRush's cut to 25% of each pass".

## How a row is written

`private.audit(...)` (`supabase/schemas/audit/functions/audit.sql`) inserts
one row. The function that made the change calls it, in the same
transaction, so:

- a change that rolls back leaves no trace, and a refused change writes
  nothing;
- the row cannot be forged: no client can insert it, and `private.audit` is
  granted to the service role only.

The actor is the caller (`auth.uid()`) unless the caller names one: the
Paystack webhook settles a payment as the service role and names the
learner who paid. The role is worked out by `private.audit_role`: the
school's owner, one of its admins, DriveRush staff, anyone else signed in
(`learner`), or `system` when there is no actor.

## Append-only

Nobody changes or removes a row, the owner and staff included. The table
grants clients `select` only, and its one policy is a read policy
(`supabase/schemas/audit/rls/audit_rls.sql`). Rows are small and kept for
good. When a school, a branch or a person is deleted, the row stays and its
reference turns null (`on delete set null`), except that a deleted school
takes its trail with it.

## Who reads it

| Who                | Reads                             | Through                                                                        |
| ------------------ | --------------------------------- | ------------------------------------------------------------------------------ |
| The school's owner | every row of their school         | the Activity page (`app/routes/school/activity.tsx`)                           |
| An admin           | the rows they did themselves      | the same page ("What you have done in the school")                             |
| Anyone who runs it | everything done about one student | the student's page (`app/routes/school/student.tsx`), `school_student_history` |
| DriveRush staff    | every row of every school         | the console's school Activity tab (`app/routes/console/school-activity.tsx`)   |

The policy reads `actor_id = auth.uid()`, staff, or
`school_id in (select private.my_owned_school_ids())`, evaluated once per
query. The two functions apply the same rules and add names:

- `school_activity(p_school_id, p_actor_id, p_action, p_branch_id, p_limit, p_offset)`:
  newest first, filtered by what, branch and who, a page at a time, with the
  total. An admin's call returns only their own rows whatever they filter.
- `school_student_history(p_school_id, p_link_id)`: one student's rows,
  newest first (the latest 200), for the school's owner, any admin and staff.

In the app: `listSchoolActivity` and `getStudentHistory`
(`app/database/schools/activity.ts`), the words for each row in
`eventWords` and the filter's choices in `ACTIVITY_FILTERS`
(`app/lib/school/activity.ts`), drawn by `StreamedActivity`
(`app/components/school/activity-list.tsx`). The filters live in the address
(`awhat`, `abranch`, `awho`, `apage`; `activityParams` in
`app/schemas/school.ts`).

## How a learner joined

Next to the trail, each student link records how the learner came
(`school_student_links.source`, `public.enrolment_source`):

| Source        | Means                                                           |
| ------------- | --------------------------------------------------------------- |
| `invite`      | an owner or admin added them one at a time                      |
| `bulk`        | added with a class at once                                      |
| `school_code` | they found the school and paid with its code; no one added them |

A `school_code` learner pays DriveRush the self-enrolment fee on each pass
(owner, 2026-12-05; `learner_joined` and `pass_renewed` carry
`self_enrol_fee_kes` and `price_kes`) until the school enrols them as its
own: `student_enrolled`, which sets `school_enrolled_at` and
`school_enrolled_by` and keeps `source`.

`added_by` is who invited them (null for `school_code`). The roster shows
"Joined by themselves" and "added by ..." and filters on both ("Joined by
themselves", "Invited by the school"); the CSV has a "how they joined" and
an "added by" column (`app/lib/school/roster-csv.ts`); the console's Insights
compares self-joined learners per school (`app/routes/console/insights.tsx`).

## Adding an action

1. Add the value to `public.school_audit_action` in
   `supabase/schemas/audit/enums/audit_enums.sql`, together with the
   function that writes it.
2. In that function, after the change, call `private.audit` with the
   school, the action and what it is about (`p_branch_id`, `p_link_id`,
   `p_member_id`, `p_subject_user_id`, `p_detail`). Put ids and from/to
   values in `detail`, never free text.
3. `npm run db:diff -- <name>` (the migration), `npm run db:reset`,
   `npm run db:gen-types`. The
   app's `eventWords` (`app/lib/school/activity.ts`) then fails to compile
   until it has words for the new action; add a filter choice to
   `ACTIVITY_FILTERS` if people will look for it.
4. If someone should hear of it, give it a case in
   `private.route_audit_event` and a notification kind
   ([notifications.md](notifications.md#adding-a-kind)).
5. Tests: a case in `supabase/tests/database/audit.test.sql` (one row, the
   right actor and role, none when the change is refused), and the words in
   `app/lib/school/activity.test.ts`.
