# Streaks and where a nudge lands

The streak is the daily habit the nudges protect (owner, 2026-12-12;
[notifications.md](notifications.md#nudges)). This guide covers what the
learner sees of it, and the `/go` routes every nudge's button opens.

## The streak

Days in a row a learner practised, kept on the phone
(`app/lib/practice-streak.ts`, localStorage `driverush:streak`) and synced
as the `streak` progress store. Any grade in any trainer or lesson counts.

- **Freezes.** Every 7 days in a row earns one, 2 at most (`FREEZE_EVERY`,
  `MAX_FREEZES`). A missed day is covered by a freeze, spent when the
  learner next practises, so a busy day does not end a long streak. The
  database copies the freezes saved (`learner_track_summary.blob_streak_freezes`)
  so the nudges never say a streak ends tonight when a freeze would keep it.
- **The days themselves.** The store keeps the last 14 days practised
  (`recent`) and the last days a freeze covered (`frozenOn`), for the week
  strip. A streak saved before these were kept is read back from its length
  (`recentDays`).
- **Milestones.** 3, 7, 14 and 30 days (`STREAK_MILESTONES`): the sheet's
  bar, the proud-share moment, and the nudge the day before one.

## The chip and the sheet

| Part       | File                                          | What it does                                                                                                                                                                                                                                                            |
| ---------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chip       | `app/components/streak/streak-chip.tsx`       | In the site's top bar (`site-nav.tsx`), signed in only: a flame and the days. Lit once today is kept, grey until then, glowing (`dr-ember`) after 18:00 when the day is still to save. Never on `/school` or `/console` (their bars are `DashShell`'s).                 |
| Sheet      | `app/components/streak/streak-sheet.tsx`      | A bottom sheet: the days and the best, this week Monday to Sunday (done, a freeze, missed, today still to fill), the freezes saved and when the next comes, the next milestone, and one button: "Keep it going" to `/go/drive`, or "Drive one more" once today is kept. |
| Words      | `app/components/streak/streak-words.ts`       | What the sheet says, tested (`streak-words.test.ts`).                                                                                                                                                                                                                   |
| Opening it | `app/components/streak/streak-sheet-store.ts` | `openStreakSheet(surface)`. The chip owns the one sheet; theory's Today card (its flame) and the levels page ("Days in a row") open it too.                                                                                                                             |

Nothing here asks the server: the chip and the sheet read the phone's
streak store (on a learner page, the account's copy until the phone holds
it, `useStoreString`).

## Notifications on the phone (the push opt-in)

Owner, 2026-12-12. "Want a heads-up before your streak dies or someone
overtakes you?" with Allow and Not now (`app/components/push/push-opt-in.tsx`).
Never on a first visit, and the browser's own prompt only after Allow:

| Where                                         | When                                                                        |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `/home`, under Today                          | three days in a row or more                                                 |
| `/leaderboard`, above the tabs                | every visit, the weekly race being the reason                               |
| The streak sheet, a row                       | always: says where this phone stands (off, on, blocked, add to home screen) |
| `/account/notifications/settings`, at the top | always, with "Turn off here"; each kind has a Push switch beside Email      |

The cards hide for 14 days after Not now (`askedRecently`). On an iPhone in
Safari outside the installed app the card says to add DriveRush to the home
screen first: Apple sends pushes only to the installed app. What the
browser can do is `app/lib/push/push.ts` (`pushState`: unsupported,
install-first, blocked, off, on); a phone allowed is saved through
`/api/me/push`, again once a day while signed in (`keepPushFresh`), and
unsubscribed at sign-out (`forgetPush`), so the next person on a shared
phone hears nothing of the last account. How a push is sent:
[notifications.md](notifications.md#web-push).

## Where a nudge's button lands: `/go`

Nudge emails link to `/go/drive` or `/go/redo` (`notify_nudges`), never to a
fixed level: the route decides at the tap, from the learner's progress
(`app/lib/nudges/go.ts`), so a link sent at 19:00 is still right after a
drive at 20:00. Both sit behind the wall (`signed-in-app`), so a guest signs
in and comes back.

- **`/go/drive`**: the next level of the board course, the one the Start
  button opens. If that level needs a pass the learner has not got (or their
  pass ended), today's drive instead: free for everyone, and a nudge never
  lands on a paywall. With every level done and a pass, the mock test.
- **`/go/redo`**: the driven level with the most points still to win (a
  task's points rise only by beating its best), so a redo climbs the
  leaderboard. `?id=<level>` pins the level an email named, when it is open.
  With nothing to redo, the drive.

From an email (a new page) the server answers with the redirect in one
request, from the account's snapshot. From inside the app (the sheet's
button) the phone's snapshot decides, with no request.

### Counting the opens

A nudge's link carries `?nudge=<kind>`, and the email adds `ch=email`. The
`/go` routes pass both on to the page they land on; the root's
`useNudgeOpened` (`app/lib/nudges/use-nudge-opened.ts`) sends
`nudge_opened {kind, channel, path}` once and takes the two off the address,
so a reload or a share does not count again. Links straight to a page
(`/pass?nudge=offer_ending`, `/home?nudge=ready_set_date`) are counted the
same way. `nudge_opened` by `kind` is how a nudge earns its place.

## Tests

- `app/lib/practice-streak.test.ts`: freezes, the days kept, the week strip,
  an old streak read from its length, milestones.
- `app/lib/push/push.test.ts`: the VAPID key's bytes, Not now for 14 days,
  what `/api/me/push` accepts.
- `app/lib/nudges/go.test.ts`: the next level, today's drive in place of a
  locked level or an ended pass, the mock, the redo pick, a pinned level,
  the parameters riding through and coming off.
