/**
 * The follow-up emails' words (owner, 2026-12-08), one entry per kind made
 * by `private.notify_follow_ups` and `private.notify_weekly`: what the
 * learner did first, one next step, the price only where the app would
 * offer it (the free road done, the test a week away), and the invite link
 * as the other way to free days. Pure: no React, no Node or Deno APIs, so
 * the Edge Function and the app's tests share it. The look is
 * `welcome.tsx`; `notification.tsx` puts the two together.
 */
import type { NotificationParams } from "../notification-kinds.ts";
import { daySaid, kesSaid } from "./deal-words.ts";
import type { WelcomeProps } from "./welcome.tsx";

/** What a follow-up needs besides the look's shared parts. */
export type FollowUpWords = Omit<
  WelcomeProps,
  "contact" | "signOff" | "origin" | "stop"
> & { subject: string };

const LEARNER_FOOTER =
  "You get this because you practise on DriveRush. We send these rarely, and only when they help.";

const HELP = {
  heading: "Stuck, or got a question? Talk to us.",
  lines: [
    "We are a small team in Kenya and we read every message. A level that will not click, a payment, an idea: tell us.",
  ],
};

const OWNER_HELP = {
  heading: "Rather do it together? Call us.",
  lines: [
    "We can set your school up with you over the phone in about ten minutes, or answer anything else. We answer every message.",
  ],
};

const MONTH = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "long",
  timeZone: "Africa/Nairobi",
});

/** "Wanjiku" from "Wanjiku Kamau"; nothing for an email or a blank. */
export function firstNameOf(name: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return first.includes("@") ? "" : first;
}

function asParams(params: unknown): NotificationParams {
  return params && typeof params === "object"
    ? (params as NotificationParams)
    : {};
}

/** The month pass's price box, or nothing when the job sent no price. */
function priceBox(p: NotificationParams): WelcomeProps["price"] {
  if (!p.price) return undefined;
  const offer = p.list && p.list > p.price;
  const until = p.ends ? ` until ${MONTH.format(new Date(p.ends))}` : "";
  return {
    label: "The full course, one month",
    value: kesSaid(p.price),
    note: offer
      ? `Was ${kesSaid(p.list!)}. This price runs${until || " for now"}. Pay by M-Pesa or card.`
      : "Every level, the mock test, unlimited road signs and all the theory. Pay by M-Pesa or card.",
  };
}

/** The invite card, when the job sent the learner's code. */
function inviteCard(
  p: NotificationParams,
  origin: string,
  heading: string,
  lines: string[],
): WelcomeProps["invite"] {
  if (!p.code) return undefined;
  const href = `${origin}/i/${p.code}`;
  return {
    heading,
    lines,
    href,
    whatsappHref: `https://wa.me/?text=${encodeURIComponent(
      `I'm practising the Model Town Board and road signs for my NTSA test on DriveRush. Practise with me: ${href}`,
    )}`,
  };
}

/**
 * A follow-up's words, or null for a kind that is not a follow-up (it gets
 * the plain notification email).
 */
export function followUpWords(input: {
  kind: string;
  params: unknown;
  /** The recipient's name as the database has it (a name, or an email's start). */
  name: string | null;
  origin: string;
  /** Where the job said it opens. */
  path: string | null;
}): FollowUpWords | null {
  const p = asParams(input.params);
  const origin = input.origin.replace(/\/$/, "");
  const href = `${origin}${input.path ?? "/home"}`;
  const name = firstNameOf(input.name);
  const hi = (text: string) => (name ? `${text}, ${name}` : text);

  switch (input.kind) {
    case "first_drive":
      return {
        subject: name
          ? `${name}, your first drive takes two minutes`
          : "Your first drive takes two minutes",
        kicker: "Your first drive",
        heading: name
          ? `Ready for your first drive, ${name}?`
          : "Ready for your first drive?",
        lines: [
          "You made your DriveRush account yesterday. The best way to start is one short drive on the Model Town Board: the same board, and the same moves, the examiner asks for.",
          "Level 1 takes about two minutes. No pressure, nobody watching.",
        ],
        steps: [
          { title: "Open the board", body: "Tap Start on your home page." },
          {
            title: "Drive level 1",
            body: "Follow the arrows and say each move out loud, as you will in the test.",
          },
          {
            title: "Come back tomorrow",
            body: "A few minutes a day is how the board sticks.",
          },
        ],
        button: { label: "Start my first drive", href },
        help: HELP,
        footer: LEARNER_FOOTER,
      };

    case "free_road_done":
      return {
        subject: name
          ? `${name}, you've finished the free levels!`
          : "You've finished the free levels!",
        kicker: "Well done",
        heading: p.count
          ? `${p.count} levels done. That's the whole free road!`
          : "That's the whole free road!",
        lines: [
          "You have driven every free level of the Model Town Board. That is real progress: you know the board, the lanes and the roundabout.",
          "Next come the rest of the roundabout, the routes, parking and the mock test: the parts the examiner tests hardest. They open with a pass.",
        ],
        price: priceBox(p),
        button: { label: "Get the full course", href },
        invite: inviteCard(p, origin, "Or earn free days with friends", [
          "Invite a friend with your link. When they get a pass, you get 7 days of the full course free, for every friend.",
        ]),
        help: HELP,
        footer: LEARNER_FOOTER,
      };

    case "invite_friends": {
      const days = p.days ?? 3;
      return {
        subject: name
          ? `${days} days in a row, ${name}! Bring a friend along`
          : `${days} days in a row! Bring a friend along`,
        kicker: "You're on a roll",
        heading: `${days} days in a row. Keep it going!`,
        lines: [
          "Practising a little every day is exactly how people pass. We are proud of you.",
          "Everyone learning to drive needs the board too. Send your friends your link: when one of them gets a pass, you get 7 days of the full course free. For every friend, no limit.",
        ],
        button: { label: "See your invites", href },
        invite: inviteCard(p, origin, "Your invite link", [
          "Share it in your class group, with your cousin, with anyone taking the NTSA test soon.",
        ]),
        help: HELP,
        footer: LEARNER_FOOTER,
      };
    }

    case "come_back":
      return {
        subject: name
          ? `${name}, your board is waiting`
          : "Your board is waiting",
        kicker: "We saved your place",
        heading: hi("Your board is waiting"),
        lines: [
          p.level
            ? `It has been a week since your last drive. That's okay: you were on ${p.level}, and it is right where you left it.`
            : "It has been a week since your last drive. That's okay: your progress is right where you left it.",
          "Ten minutes today brings it all back. The learners who pass are the ones who keep coming back, a little at a time.",
        ],
        button: { label: "Pick up where I left off", href },
        help: HELP,
        footer: LEARNER_FOOTER,
      };

    case "test_countdown": {
      const tomorrow = p.days === 1;
      const on = p.starts ? daySaid(p.starts) : null;
      return {
        subject: tomorrow
          ? hi("Your NTSA test is tomorrow. You've got this")
          : hi(`Your NTSA test is in ${p.days ?? 7} days`),
        kicker: "Test countdown",
        heading: tomorrow
          ? "Your NTSA test is tomorrow!"
          : "One week to your NTSA test!",
        lines: tomorrow
          ? [
              "Tomorrow is the day. You have put in the work. One last calm run tonight:",
            ]
          : [
              `${on ? `Your test is on ${on}. ` : ""}You've got this. Here is how to use the week:`,
            ],
        steps: tomorrow
          ? [
              {
                title: "One mock test",
                body: "Not to learn anything new, just to warm up.",
              },
              {
                title: "Say your moves out loud",
                body: "The examiner wants to hear what you are doing and why.",
              },
              {
                title: "Sleep early",
                body: "Arrive on time with your documents, and breathe. Good luck from all of us!",
              },
            ]
          : [
              {
                title: "Take a mock test",
                body: "It shows exactly which moves still trip you up.",
              },
              {
                title: "Drive your weak levels again",
                body: "Go back to the levels you found hard until they feel easy.",
              },
              {
                title: "Run through the road signs",
                body: "Two quick rounds a day keeps all 83 fresh.",
              },
            ],
        // A week out with no pass: every level and the mock test for it.
        price: !tomorrow && !p.full ? priceBox(p) : undefined,
        button: { label: tomorrow ? "Warm up now" : "Take a mock test", href },
        help: HELP,
        footer: LEARNER_FOOTER,
      };
    }

    case "school_setup_left": {
      const school = p.school ?? "Your school";
      return {
        subject: `A few steps and ${school} is live on DriveRush`,
        kicker: "Almost there",
        heading: name
          ? `${school} is almost ready, ${name}`
          : `${school} is almost ready`,
        lines: [
          "Learners are looking for a driving school on DriveRush. Once yours is ready, it shows on the site and on the board, and learners can join you and pay your price.",
          "Your overview lists what is left. Each step takes a few minutes:",
        ],
        steps: [
          {
            title: "Add your logo",
            body: "It goes on your page and on your students' cars.",
          },
          {
            title: "Write a few lines about your school",
            body: "What you teach, where, and why learners pick you.",
          },
          {
            title: "Open a branch",
            body: "Where learners find you, with your hours.",
          },
        ],
        button: { label: "Finish setting up", href },
        help: OWNER_HELP,
        footer: `You get this because you run ${school} on DriveRush.`,
      };
    }

    case "school_week": {
      const school = p.school ?? "Your school";
      const students = p.count ?? 0;
      const active = p.active ?? 0;
      const quiet = Math.max(0, students - active);
      return {
        subject: `${school}: your week on DriveRush`,
        kicker: "Your week",
        heading: hi("Here is your week"),
        lines: [
          `How ${school}'s students did on DriveRush in the last seven days.`,
          quiet > 0
            ? `${quiet} of your students did not practise this week. A quick message from you gets them back on the board.`
            : "Every one of your students practised this week. Wonderful!",
        ],
        stats: [
          { label: "Students", value: students },
          { label: "Practised", value: active },
          { label: "Joined", value: p.joined ?? 0 },
          { label: "Ready", value: p.ready ?? 0 },
        ],
        button: { label: "See your students", href },
        help: {
          heading: "Want more learners to find you?",
          lines: [
            "Share your school's code with new learners, or call us and we will help you get more out of DriveRush.",
          ],
        },
        footer: `You get this every Monday because you run ${school} on DriveRush.`,
      };
    }

    default:
      return null;
  }
}
