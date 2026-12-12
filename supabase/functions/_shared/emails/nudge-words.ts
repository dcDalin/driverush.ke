/**
 * The nudges' email words (owner, 2026-12-12; `private.notify_nudges`):
 * cheeky trash talk about the driving, never about the person. One button,
 * straight into the drive (`/go/drive`, `/go/redo`), and a few wordings per
 * kind, picked by the job (`params.v`, from the learner and the day) so the
 * same nudge never reads the same twice running. No em dashes: they read as
 * written by a machine. Pure, like `follow-up-words.ts`, which hands these
 * kinds here.
 */
import type { NotificationParams } from "../notification-kinds.ts";
import { daySaid, kesSaid } from "./deal-words.ts";
import type { FollowUpWords } from "./follow-up-words.ts";

/** The kinds these words are for: every one `private.nudge_kinds()` lists. */
export const NUDGE_KINDS = [
  "test_pace",
  "ready_set_date",
  "test_result_ask",
  "graduated",
  "streak_at_risk",
  "streak_saved",
  "streak_lost",
  "streak_milestone_next",
  "overtaken",
  "overtaken_school",
  "friend_overtook",
  "so_close",
  "week_ending",
  "week_recap",
  "pass_last_day",
  "pass_idle",
  "offer_ending",
  "classmates_ahead",
  "class_ready",
  "stuck_level",
  "redo_for_points",
  "mock_ready",
  "unit_next",
  "fix_mistakes",
  "signs_progress",
  "other_course",
] as const;

export type NudgeKind = (typeof NUDGE_KINDS)[number];

export function isNudgeKind(kind: string): kind is NudgeKind {
  return (NUDGE_KINDS as readonly string[]).includes(kind);
}

const FOOTER =
  "You get these while you're getting ready for your NTSA test, at most one a day. We go quiet once you've passed.";

const HELP = {
  heading: "Something not working? Talk to us.",
  lines: [
    "We're a small team in Kenya and we read every message. A level that won't click, a payment, an idea: tell us.",
  ],
};

type Variant = {
  subject: string;
  kicker: string;
  heading: string;
  lines: string[];
  button: string;
};

/** One of the variants, by the job's pick; the first when it sent none. */
function pick(p: NotificationParams, variants: Variant[]): Variant {
  const i = Math.abs(Math.trunc(p.v ?? 0)) % variants.length;
  return variants[i] ?? variants[0]!;
}

/** "Wanjiku, " or nothing, at the start of a subject. */
function lead(name: string, text: string): string {
  return name
    ? `${name}, ${text.charAt(0).toLowerCase()}${text.slice(1)}`
    : text;
}

const n = (value: number | undefined, fallback: number) => value ?? fallback;

/** A nudge's words, or null for any other kind. */
export function nudgeWords(input: {
  kind: string;
  params: NotificationParams;
  name: string;
  href: string;
}): FollowUpWords | null {
  const { kind, params: p, name, href } = input;
  if (!isNudgeKind(kind)) return null;
  const v = words(kind, p, name);
  return {
    subject: v.subject,
    kicker: v.kicker,
    heading: v.heading,
    lines: v.lines,
    ...(v.stats ? { stats: v.stats } : {}),
    button: { label: v.button, href },
    help: HELP,
    footer: FOOTER,
  };
}

function words(
  kind: NudgeKind,
  p: NotificationParams,
  name: string,
): Variant & { stats?: { label: string; value: number }[] } {
  switch (kind) {
    case "test_pace": {
      const days = n(p.days, 7);
      const ready = n(p.readiness, 0);
      const per = n(p.perDay, 2);
      return {
        ...pick(p, [
          {
            subject: lead(
              name,
              `Your test is in ${days} days. You're ${ready}% ready`,
            ),
            kicker: "Test countdown",
            heading: `${days} days. ${ready}% ready. Do the maths.`,
            lines: [
              `To walk into the NTSA test ready, you need about ${per} level${per === 1 ? "" : "s"} a day from today.`,
              "The examiner doesn't grade on effort. Let's go.",
            ],
            button: `Drive ${per === 1 ? "today's level" : `today's ${per}`}`,
          },
          {
            subject: lead(name, `${days} days to your test and you're behind`),
            kicker: "Test countdown",
            heading: "You're behind. Not by much. Yet.",
            lines: [
              `Your test is in ${days} days and you're ${ready}% ready.`,
              `${per} level${per === 1 ? "" : "s"} a day and you're there. Skip today and it's ${per + 1}.`,
            ],
            button: "Catch up now",
          },
        ]),
        stats: [
          { label: "Days left", value: days },
          { label: "Ready %", value: ready },
          { label: "Levels a day", value: per },
        ],
      };
    }

    case "ready_set_date":
      return pick(p, [
        {
          subject: lead(name, "When's your NTSA test?"),
          kicker: "Your plan",
          heading: "No date, no plan.",
          lines: [
            "Tell us when your NTSA test is and we'll pace you to it: how many levels a day, and when to take a mock.",
            "It takes ten seconds. It's on your home page.",
          ],
          button: "Set my test date",
        },
        {
          subject: lead(name, "Are you even booked?"),
          kicker: "Your plan",
          heading: "Pick a date. Then we chase you.",
          lines: [
            'A date turns "someday" into a plan. Funny how deadlines work.',
          ],
          button: "Set my test date",
        },
      ]);

    case "test_result_ask":
      return {
        subject: lead(name, "So? How did the test go?"),
        kicker: "Your NTSA test",
        heading: "Well? Passed or not yet?",
        lines: [
          p.starts
            ? `Your test was on ${daySaid(p.starts)}. Tell us how it went on your home page.`
            : "Tell us how it went on your home page.",
          "Passed: we celebrate, then leave you alone. Not yet: we get you ready for the next one. No shame, the board is hard.",
        ],
        button: "Tell DriveRush",
      };

    case "graduated":
      return {
        subject: lead(name, "You passed. Legend."),
        kicker: "You did it",
        heading: "Licensed. Well, nearly.",
        lines: [
          "You passed the NTSA test. We're proud, and we'll stop nudging you now. Promise.",
          "One last thing: someone you know is still learning. Send them your link and get them through it too.",
        ],
        button: "Share my link",
      };

    case "streak_at_risk": {
      const days = n(p.days, 2);
      return pick(p, [
        {
          subject: `Your ${days}-day streak dies at midnight`,
          kicker: "Streak",
          heading: `${days} days. Gone at midnight.`,
          lines: ["One drive. Two minutes. Tuko?"],
          button: "Save my streak",
        },
        {
          subject: lead(name, `${days} days in a row and you're stopping now?`),
          kicker: "Streak",
          heading: "Don't let today beat you.",
          lines: [
            `You've practised ${days} days in a row. Tonight at midnight that becomes zero.`,
            "Level 1 still counts. Just saying.",
          ],
          button: "Save my streak",
        },
        {
          subject: `Your streak is on life support (${days} days)`,
          kicker: "Streak",
          heading: "Code red. Streak at risk.",
          lines: [`${days} days of work. One quick drive keeps it alive.`],
          button: "Keep it alive",
        },
      ]);
    }

    case "streak_saved":
      return {
        subject: `A freeze saved your ${n(p.days, 2)}-day streak`,
        kicker: "Streak",
        heading: "Lucky. A freeze covered you.",
        lines: [
          p.freezes
            ? "You missed a day and a freeze took the hit. Don't make it a habit."
            : "You missed a day and your last freeze took the hit. No freezes left: miss today and it's gone.",
        ],
        button: "Drive today",
      };

    case "streak_lost":
      return pick(p, [
        {
          subject: `RIP your ${n(p.days, 5)}-day streak`,
          kicker: "Streak",
          heading: "It's gone. Pole sana.",
          lines: [
            `Your ${n(p.days, 5)}-day streak ended last night. Your best still stands.`,
            "Day 1 starts with one drive. Beat your record.",
          ],
          button: "Start day 1",
        },
        {
          subject: lead(name, "your streak ended. It happens"),
          kicker: "Streak",
          heading: "Streaks end. Comebacks don't have to.",
          lines: [`${n(p.days, 5)} days was good. The next one can be longer.`],
          button: "Start day 1",
        },
      ]);

    case "streak_milestone_next": {
      const target = n(p.target, 7);
      return {
        subject: `Tomorrow is day ${target}`,
        kicker: "Streak",
        heading: `Day ${target} is one drive away.`,
        lines: [
          target === 7
            ? "Seven days in a row earns a freeze: one missed day, forgiven. Drive today, then tomorrow, and it's yours."
            : `Practise today and tomorrow you hit ${target} days in a row. Not many get there.`,
        ],
        button: "Keep it going",
      };
    }

    case "overtaken": {
      const rival = p.rival ?? "Someone";
      return {
        ...pick(p, [
          {
            subject: `${rival} just drove past you`,
            kicker: "This week's board",
            heading: `${rival} just drove past you.`,
            lines: [
              `You were #${n(p.was, 2)}. Now you're #${n(p.rank, 3)}. You're letting that slide?`,
            ],
            button: "Take it back",
          },
          {
            subject: lead(name, `you've been overtaken by ${rival}`),
            kicker: "This week's board",
            heading: "Overtaken. On the inside lane, too.",
            lines: [
              `${rival} is now ahead of you on this week's board. #${n(p.was, 2)} to #${n(p.rank, 3)}.`,
              "One clean drive and that's fixed.",
            ],
            button: "Take it back",
          },
          {
            subject: `#${n(p.was, 2)} to #${n(p.rank, 3)}. Thanks to ${rival}`,
            kicker: "This week's board",
            heading: `${rival} is celebrating. Should they be?`,
            lines: ["They practised. You didn't. The board noticed."],
            button: "Reclaim my spot",
          },
        ]),
        stats: [
          { label: "Was", value: n(p.was, 2) },
          { label: "Now", value: n(p.rank, 3) },
          { label: "Your points", value: n(p.points, 0) },
        ],
      };
    }

    case "overtaken_school": {
      const rival = p.rival ?? "A classmate";
      const school = p.school ?? "your school";
      return pick(p, [
        {
          subject: `${rival} overtook you at ${school}`,
          kicker: `${school} this week`,
          heading: `${rival} overtook you.`,
          lines: [
            `You were #${n(p.was, 2)} at ${school}. Now you're #${n(p.rank, 3)}. Your instructor will hear about this.`,
          ],
          button: "Reclaim my spot",
        },
        {
          subject: lead(name, `${rival} is ahead of you at ${school}`),
          kicker: `${school} this week`,
          heading: "Your classmate is showing off.",
          lines: [
            `${rival} just passed you on ${school}'s board. Same instructor, same board. Show them.`,
          ],
          button: "Take it back",
        },
      ]);
    }

    case "friend_overtook": {
      const friend = p.friend ?? "Your friend";
      const was = n(p.was, 2);
      const rank = n(p.rank, was + 1);
      return pick(p, [
        {
          subject: p.invited
            ? `${friend}, who YOU invited, just overtook you`
            : `${friend} just overtook you`,
          kicker: "This week's board",
          heading: p.invited
            ? "You brought them here. Now look."
            : "The one who brought you here is ahead.",
          lines: [
            `You were #${was} this week. Now you're #${rank}, and ${friend} is above you. Group chat is going to hear about this.`,
          ],
          button: "Take it back",
        },
        {
          subject: lead(name, `${friend} is ahead of you this week`),
          kicker: "This week's board",
          heading: `${friend} passed you.`,
          lines: [
            p.invited
              ? `You showed them DriveRush and they repaid you by passing you. #${was} to #${rank}. Teach them some respect.`
              : `#${was} to #${rank}. ${friend} invited you here, and now they're winning. Fix that.`,
          ],
          button: "Reclaim my spot",
        },
      ]);
    }

    case "so_close": {
      const gap = n(p.gap, 300);
      const target = n(p.target, 2);
      return pick(p, [
        {
          subject: `${gap} points behind #${target}`,
          kicker: "This week's board",
          heading: `${gap} points. That's it.`,
          lines: [
            `You're #${n(p.rank, target + 1)} this week, ${gap} points behind #${target}. That's one clean drive. Just saying.`,
          ],
          button: `Pass #${target}`,
        },
        {
          subject: lead(name, `#${target} is right there`),
          kicker: "This week's board",
          heading: `#${target} is one drive away.`,
          lines: [
            `Redo a level you scored low on: a better score adds the difference. ${gap} points and you move up.`,
          ],
          button: "Redo for points",
        },
      ]);
    }

    case "week_ending": {
      const target = n(p.target, 10);
      return {
        subject: `Board resets tonight. You're #${n(p.rank, target + 1)}`,
        kicker: "Last day of the week",
        heading: `You're #${n(p.rank, target + 1)}. Top ${target} is right there.`,
        lines: [
          `The week's board resets at midnight. ${n(p.gap, 500)} points and you finish #${target}.`,
          "Two clean drives. Or sleep. Your call.",
        ],
        button: `Go #${target}`,
      };
    }

    case "week_recap":
      return p.rank
        ? {
            subject: lead(name, `You finished #${p.rank} last week`),
            kicker: "Your week",
            heading: `#${p.rank} last week. Everyone's at zero now.`,
            lines: [
              `You scored ${n(p.points, 0)} points last week${p.school ? ` and drove for ${p.school}` : ""}.`,
              "New week, empty board. Your first drive today puts you on top for a minute. Enjoy it.",
            ],
            button: "Get on the board",
          }
        : {
            subject: lead(name, "Fresh week. Empty board"),
            kicker: "A new week",
            heading: "Everyone's at zero. Including the show-offs.",
            lines: [
              "The leaderboard reset this morning. One drive today and you're on it, probably near the top.",
            ],
            button: "Get on the board",
          };

    case "pass_last_day":
      return {
        subject: lead(name, "your pass ends tomorrow"),
        kicker: "Your pass",
        heading: "Last full day. Use it.",
        lines: [
          p.left
            ? `${p.left} level${p.left === 1 ? "" : "s"} still to drive, and tomorrow they lock.`
            : "Tomorrow the locked levels lock again.",
          "You paid for them. Drive them.",
        ],
        button: "Drive now",
      };

    case "pass_idle":
      return {
        subject: lead(name, "you paid for this month. Remember?"),
        kicker: "Your pass",
        heading: "The board misses you.",
        lines: [
          p.ends
            ? `Your pass runs until ${daySaid(p.ends)}. Every quiet day is a day you paid for and didn't use.`
            : "Every quiet day is a day you paid for and didn't use.",
        ],
        button: "Back to the board",
      };

    case "offer_ending":
      return {
        subject: lead(
          name,
          `the ${p.price ? kesSaid(p.price) : "offer"} price ends ${p.ends ? daySaid(p.ends) : "soon"}`,
        ),
        kicker: "Offer",
        heading: p.price
          ? `${kesSaid(p.price)} for the full course. Not for long.`
          : "The offer ends soon.",
        lines: [
          `${p.list && p.price && p.list > p.price ? `Normally ${kesSaid(p.list)}. ` : ""}Every level, the mock test, all the theory and unlimited signs.`,
          p.ends
            ? `The price goes back up after ${daySaid(p.ends)}.`
            : "Then the price goes back up.",
        ],
        button: "Get the full course",
      };

    case "classmates_ahead": {
      const school = p.school ?? "your school";
      const count = n(p.count, 3);
      return pick(p, [
        {
          subject: lead(name, `${count} people at ${school} practised today`),
          kicker: `${school} today`,
          heading: `${count} classmates practised today. You didn't.`,
          lines: [
            `Same school, same test, same examiner. They're putting in the drives. Just saying.`,
          ],
          button: "Catch up",
        },
        {
          subject: `${school} is practising without you`,
          kicker: `${school} today`,
          heading: "Your class moved on today.",
          lines: [
            `${count} people from ${school} drove the board today. One drive and you're back with them.`,
          ],
          button: "Drive now",
        },
      ]);
    }

    case "class_ready": {
      const school = p.school ?? "your school";
      const count = n(p.count, 2);
      const readiness = n(p.readiness, 0);
      return pick(p, [
        {
          subject: lead(name, `${count} people at ${school} are test-ready`),
          kicker: `${school} this week`,
          heading: `${count} classmates are test-ready. You're at ${readiness}%.`,
          lines: [
            "They'll be booking their NTSA test soon. Do you want to be the one still asking what a box junction is?",
          ],
          button: "Get ready",
        },
        {
          subject: `${school}: ${count} ready, you at ${readiness}%`,
          kicker: `${school} this week`,
          heading: "Your class is getting ready without you.",
          lines: [
            `${count} people at ${school} have hit test-ready on the board. You're at ${readiness}%. Close the gap.`,
          ],
          button: "Close the gap",
        },
      ]);
    }

    case "stuck_level": {
      const level = p.level ?? "One level";
      const tries = p.tries;
      return pick(p, [
        {
          subject: tries
            ? `${level} has beaten you ${tries} times`
            : `${level} is still beating you`,
          kicker: "Unfinished business",
          heading: "Time for revenge.",
          lines: [
            `${level} stopped you${tries ? ` ${tries} times` : ""}. Watch Show me first, then take it back.`,
          ],
          button: "Show me how",
        },
        {
          subject: lead(name, `${level} thinks it won`),
          kicker: "Unfinished business",
          heading: `${level} thinks it won.`,
          lines: [
            "Everyone gets stuck on one. The ones who pass go back. Watch it once, then drive it.",
          ],
          button: "Take it back",
        },
      ]);
    }

    case "redo_for_points": {
      const level = p.level ?? "a level you passed";
      const gap = n(p.gap, 500);
      return pick(p, [
        {
          subject: `+${gap} points waiting on ${level}`,
          kicker: "Points on the table",
          heading: `You passed ${level}. Barely.`,
          lines: [
            `A better score adds the difference to your week: up to ${gap} points. You and I both know you can drive it cleaner.`,
          ],
          button: "Redo it",
        },
        {
          subject: lead(name, `${level} is worth ${gap} more points`),
          kicker: "Points on the table",
          heading: `${gap} points you left behind.`,
          lines: [
            `Redo ${level} and beat your best. The leaderboard pays the difference.`,
          ],
          button: "Redo for points",
        },
      ]);
    }

    case "mock_ready":
      return p.tries
        ? {
            subject: lead(name, "the mock test beat you. Rematch?"),
            kicker: "The mock test",
            heading: "The mock won round one.",
            lines: [
              "Every fail shows you what the examiner will catch. Go again while it's fresh.",
            ],
            button: "Rematch",
          }
        : {
            subject: lead(name, "you finished the board. Now prove it"),
            kicker: "The mock test",
            heading: "Every level done. Now the mock.",
            lines: [
              "The mock test is the board the way the examiner runs it. Pass it and you're ready.",
            ],
            button: "Take the mock",
          };

    case "unit_next": {
      const done = p.level ?? "That chapter";
      const next = p.next ?? "the next chapter";
      return {
        subject: lead(name, `${done} done. Next: ${next}`),
        kicker: "Theory",
        heading: `${done}: done. ${next}: waiting.`,
        lines: [
          "You finished a chapter and stopped. Momentum is a thing. Start the next one while you remember the last.",
        ],
        button: `Start ${next}`,
      };
    }

    case "fix_mistakes": {
      const count = n(p.count, 3);
      return pick(p, [
        {
          subject: `${count} questions keep catching you out`,
          kicker: "Your mistakes",
          heading: `${count} questions. Same ones. Again.`,
          lines: [
            "The examiner will ask them. Five minutes on your mistakes and they stop being mistakes.",
          ],
          button: "Fix my mistakes",
        },
        {
          subject: lead(name, "your mistakes are waiting for you"),
          kicker: "Your mistakes",
          heading: "We kept your wrong answers.",
          lines: [
            `${count} theory questions you got wrong are lined up. Get them right twice and they're gone.`,
          ],
          button: "Fix them",
        },
      ]);
    }

    case "signs_progress": {
      const count = n(p.count, 0);
      // The picker sends the live total (145 since 2026-12-12).
      const total = n(p.total, 145);
      return pick(p, [
        {
          subject: lead(name, `you know ${count} of ${total} signs`),
          kicker: "Road signs",
          heading: `${count} of ${total}. The examiner wants all of them.`,
          lines: [
            "The examiner won't accept 'I think it means stop'. Ten minutes of signs and you're further along.",
          ],
          button: "10 minutes of signs",
        },
        {
          subject: `${total - count} road signs to go`,
          kicker: "Road signs",
          heading: `${total - count} signs you can't read yet.`,
          lines: [
            "You haven't touched the signs in days. They didn't learn themselves while you were away.",
          ],
          button: "Learn some signs",
        },
      ]);
    }

    case "other_course":
      return p.course === "theory"
        ? {
            subject: lead(name, "you've never opened the theory"),
            kicker: "The other half",
            heading: "The board is half the test.",
            lines: [
              "The NTSA test asks questions too: signs, rules, what happens next. The first three chapters are free.",
            ],
            button: "Open the theory",
          }
        : {
            subject: lead(name, "you've never driven the board"),
            kicker: "The other half",
            heading: "The theory is half the test.",
            lines: [
              "The examiner puts you at a model town board too. The first two units are free. Your first drive takes two minutes.",
            ],
            button: "Drive the board",
          };
  }
}
