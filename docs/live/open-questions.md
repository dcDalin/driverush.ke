# Live classes: open questions

Decisions still to make. Each has a **default**: what we build on until the
owner says otherwise. When the owner decides one, it moves to the decisions
table in [README.md](README.md#decisions-so-far) with the date, and the page
that uses it is updated.

## People and roles

| #   | Question                                                                                             | Default                                                                                                     | Affects                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1   | Who teaches? A new **instructor** school role, invited by owners and admins, that only runs classes? | Yes                                                                                                         | [data-model.md](data-model.md#school_role-instructors-proposed), [classroom.md](classroom.md#roles-and-permissions) |
| 2   | Who may join a class?                                                                                | Current students of the school with a running pass on the school's track, who are in the class's audience   | `live_join_check`, [classroom.md](classroom.md#joining)                                                             |
| 3   | Do learners ever send video?                                                                         | Never: mic only, when given **speak**. Cheaper, lighter on phones, and safer for minors                     | [media.md](media.md#who-sends-what)                                                                                 |
| 4   | May DriveRush staff join a school's class?                                                           | Only as visible "DriveRush support", and only when the school asks; the school sees it in its audit trail   | [classroom.md](classroom.md#roles-and-permissions)                                                                  |
| 5   | What do learners see of each other's names?                                                          | The usual rules: `@username`, or a lock and a masked name for a private profile; only a count, not the list | [classroom.md](classroom.md#names-and-privacy)                                                                      |
| 6   | Must hosts be on a laptop?                                                                           | Yes: placing, drawing and driving need a keyboard and mouse. Learners on any phone                          | [classroom.md](classroom.md#the-hosts-screen)                                                                       |

## The class

| #   | Question                                                         | Default                                                                                                            | Affects                                              |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| 7   | Are classes recorded?                                            | Yes by default (the host can turn it off when scheduling or in the class); everyone sees "Recording"               | [media.md](media.md#recording)                       |
| 8   | How long are recordings kept, and who may watch them?            | 30 days; the class's invited learners and the school's staff                                                       | `live_settings.recording_days`, `live_can_watch`     |
| 9   | Does driving in a class count toward the learner's own progress? | No: the board's progress is the learner's own practice. The class saves attendance, turns, faults and poll answers | [data-model.md](data-model.md#live_attendance)       |
| 10  | Can a school set a lower cap than 200 for a class?               | Yes, per class                                                                                                     | `live_classes.max_learners`                          |
| 11  | Is chat on by default?                                           | Yes, with slow mode off; the host can turn it off or to slow mode                                                  | [classroom.md](classroom.md#running-the-room)        |
| 12  | Does giving the wheel also give the mic?                         | Yes, for the turn (the host can turn this off)                                                                     | [realtime-protocol.md](realtime-protocol.md#control) |
| 13  | Which languages?                                                 | English first, like the app; Swahili when the main app has it                                                      | The live app's words                                 |

## Where things live

| #   | Question                                                                                       | Default                                                                                                   | Affects                                            |
| --- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 14  | Where are classes scheduled, and the hours and attendance shown?                               | On the school dashboard on driverush.ke; live.driverush.ke is only "My classes", the class and the replay | [architecture.md](architecture.md#the-browser-app) |
| 15  | Does DriveRush run its own classes (national masterclasses as marketing, open to any learner)? | Later, as a "DriveRush" school with its own deal                                                          | [roadmap.md](roadmap.md#later)                     |

## Money

| #   | Question                                                                                    | Default                               | Affects                                                 |
| --- | ------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------- |
| 16  | The live percentage: exactly how many points?                                               | 10 (the owner: "say 10 or something") | [economics.md](economics.md#the-live-deal)              |
| 17  | The share of the live money spent on hours (s)?                                             | 50%                                   | [economics.md](economics.md#the-weekly-hours-formula)   |
| 18  | The ceiling for deal plus live percentage?                                                  | 60% (deals stop at 50% today)         | `school_deals`                                          |
| 19  | The first month: count every running pass as if it carried the live part, DriveRush paying? | Yes, 4 weeks                          | [economics.md](economics.md#rules-around-the-formula)   |
| 20  | The minimum weekly hours?                                                                   | 1 class-hour                          | `live_settings.min_weekly_class_hours`                  |
| 21  | Schools that want to give classes to learners they charge in cash: buy passes in bulk?      | Yes, later; never a subscription      | [economics.md](economics.md#what-would-change-the-plan) |

## Outside the code

| #   | Question                                                                                        | Default                                                             |
| --- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 22  | Do schools need attendance as proof of hours (for NTSA or their own records), and in what form? | A CSV per class and per learner; a printable summary if schools ask |
| 23  | When do the schools asking for this want it?                                                    | Unknown: sets how much goes into phase 3                            |
| 24  | Which schools try it first?                                                                     | Two or three that asked, before opening it to all                   |
