# Live classes: overview

This page is for anyone, technical or not. It says what live classes are,
who they are for, how a class goes from start to finish, and what we are
not building. The words in **bold** are defined in [the glossary](#glossary)
at the end.

## Why

Driving schools across Kenya teach the Model Town Board the same way: a
painted board on a table, toy cars, an instructor moving them by hand while a
group of learners watches. Schools have told us there is a lot of demand to do
this online, so learners who cannot get to the yard (work, distance, cost of
transport) still get the board lesson, and so one instructor can reach far
more learners than fit round a table.

DriveRush already has the hard part: the real board in 3D
(`app/components/board/table/`), its rules (`packages/board-core/src/road-rules.ts`), a
referee that calls faults (`packages/board-core/src/referee.ts`), cars in each school's
paint, a drive that is recorded and replayed (`app/lib/board/replay.ts`), and
the schools platform with students, passes and payments
([schools/overview.md](../schools/overview.md)). Live classes join those to a
video call.

What it gives each side:

- **Schools** teach more learners with the same instructors, keep learners
  who would otherwise drop out, and earn more because every learner in a class
  holds the school's pass.
- **Learners** get their own school's instructor live, on their phone, for a
  fraction of the data a video call usually costs, and can take the wheel.
- **DriveRush** earns a higher cut from every school that opts in
  ([economics.md](economics.md)), and live classes give learners a reason to
  buy the school's pass.

## Who takes part

| Who             | What they do in live classes                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| School owner    | Opts the school in (accepts the live deal), schedules classes, runs them, sees attendance and the hours left            |
| School admin    | Schedules and runs classes, sees attendance                                                                             |
| **Instructor**  | A new school role (proposed, see [open-questions.md](open-questions.md)): runs the classes they are given, nothing else |
| **Co-host**     | A second staff member in a class: helps run it, takes over if the host drops                                            |
| Learner         | Joins their school's classes, listens, answers polls, asks to drive, drives, chats, raises a hand                       |
| DriveRush staff | Support: can join a class visibly as "DriveRush support" when a school asks for help; set up schools as today           |
| DriveRush su    | Sets the live settings (the extra cut, the share spent on hours, the cost per learner-hour) in the console              |

## A class from start to finish

1. **The school opts in.** The owner asks for live classes (or staff offer
   them). Staff set a live deal on the console's Payments tab; the owner gets
   the DealNotice and presses "I accept". From then on, every pass the school
   sells carries the extra cut, and the school has a **weekly allowance** of
   hours. See [economics.md](economics.md).
2. **Someone schedules a class** on the school dashboard: a title ("Roundabouts
   and lane choice"), a day and time, how long, which instructor, and who is
   invited (the whole school, one branch, or a list). The form shows how much
   of the week's hours it can use. Repeating classes (every Tuesday and
   Thursday at 6 pm for four weeks) are one form.
3. **Learners hear about it**: an email when it is scheduled, the bell, a card
   on `/home`, a reminder a day before and fifteen minutes before.
4. **The instructor opens the class** at live.driverush.ke a few minutes early.
   The **green room** checks their camera, mic and speakers, offers background
   blur and a branded background, and loads the board. They can set the board
   up (load a saved **scene**, place cars) before anyone is let in.
5. **Learners join** from the email, the card or the account menu. Their own
   green room is short: speakers, "Join". They wait in the **waiting room**
   until the instructor starts the class, watching the board.
6. **The class runs.** The instructor talks on camera, places and moves cars,
   draws, sets a start and an end, drives, replays the last few seconds, runs
   polls ("Who goes first?"), and hands the wheel to learners who ask. A
   learner driving talks the class through it ("mirror, signal, manoeuvre").
   The referee calls faults for everyone to see.
7. **The class ends.** The instructor ends it; everyone sees a short summary
   (how long, who drove). Attendance is saved: each learner's minutes, turns
   driven, polls answered. The minutes come off the school's weekly hours.
8. **Afterwards**, if the class was recorded, the replay plays the whole class
   back on the real 3D board with the audio, for the class to rewatch (kept
   for a set number of days).

## What makes this different from a Google Meet with a board

- **The board is not a video.** Everyone's phone draws the real 3D table
  itself. Only small messages travel: where each car is, what was placed,
  what was drawn. A class costs a learner about 20 MB an hour without video,
  and the board is sharp at any size.
- **The board is shared and controlled.** The instructor (and whoever they
  give it to) changes it; everyone sees the same board within a fraction of a
  second; anyone joining late gets the board as it is.
- **Learners drive.** Control passes to a learner, whose phone runs the car's
  physics, and back again, with the instructor able to take it back at once
  (the **brake**, like a school car's dual controls).
- **Recording is data.** A recorded class is its audio plus the board's history,
  replayed on the real board, a few MB instead of gigabytes of video.

## In scope

Everything in [classroom.md](classroom.md) and [media.md](media.md): the
scheduling, the green room and waiting room, video and audio for the
instructor and co-hosts, mic for learners who are given it, the shared board
and every teaching tool on it, control handover, polls, chat, reactions,
raised hands, attendance, the weekly hours, recording and replay.

## Out of scope (for now)

| Not building                     | Why                                                                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Learners' cameras                | Cost, data, and privacy for minors (proposed; [open-questions.md](open-questions.md)). Learners have a mic when given one. |
| Breakout rooms                   | One board per class keeps it simple; a school runs two classes instead                                                     |
| Theory lessons live              | The board is what schools asked for; theory already plays block by block in the app                                        |
| Native phone apps                | The live app is a web app like the rest of DriveRush; it works in the phone's browser and as the installed app             |
| Live streaming to YouTube/TikTok | Possible later through the same media, not needed by schools                                                               |
| Classes over 200 learners        | The cap is a decision; a bigger school runs more than one class                                                            |
| Paying for a class on its own    | Classes come with the school's pass; there is no ticket per class                                                          |

## Glossary

| Word             | Meaning                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Class            | One scheduled live session of one school, with one host, at most 200 learners                                                                                           |
| Host             | The staff member running the class: their camera and mic, full control of the board                                                                                     |
| Co-host          | Another staff member with the host's powers, except ending the class                                                                                                    |
| Instructor       | A proposed school role that runs classes and nothing else                                                                                                               |
| Learner          | A student of the school with a running pass on that school's track                                                                                                      |
| Green room       | The check before joining: camera, mic, speakers, background                                                                                                             |
| Waiting room     | Where learners wait, watching the board, until the host starts the class                                                                                                |
| Driver           | Whoever holds control of the car right now: the host, a co-host or one learner                                                                                          |
| Control          | The right to drive the car. One driver at a time                                                                                                                        |
| Brake            | The host's button that takes control back at once from a learner                                                                                                        |
| Board state      | Everything placed on the board: pieces, start, end, route, ink, labels, world settings                                                                                  |
| Piece            | Anything placed on the board: a car, a flipped car, a broken-down car with its triangle, a cone                                                                         |
| Scene            | A saved board state the school can load again (a lesson plan)                                                                                                           |
| Pose             | Where a moving car is: position, heading, steering, speed and lights                                                                                                    |
| Ink              | Drawing on the board's surface that stays until cleared                                                                                                                 |
| Pointer          | The host's laser pointer: visible while held, gone when let go                                                                                                          |
| SFU              | Selective Forwarding Unit: the server that takes each sender's audio, video and data and passes them on to everyone who asked for them. Ours is Cloudflare Realtime SFU |
| Durable Object   | A small server program on Cloudflare that one class gets for itself: it holds the board and the rules of the class                                                      |
| Learner-hour     | One learner in a class for one hour: the unit a class costs us                                                                                                          |
| Weekly allowance | How many hours of class a school may run in a week, from [economics.md](economics.md)                                                                                   |
| Live deal        | The school deal with live classes on: the school's usual percentage plus the extra live percentage                                                                      |
