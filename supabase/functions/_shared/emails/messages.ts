/**
 * The words of DriveRush's own emails, as plain functions (no sending here),
 * so they can be tested and read in one place. Each gives a subject, a text
 * body and the HTML of a React Email component (`notice.tsx`, the house
 * frame and one button). The Edge Function `notification-emails` sends them
 * (`outbound.ts`); links use its SITE_URL, so local emails open the local
 * app. Plain TypeScript, for Deno and Node.
 */
import { createElement } from "react";

import { CONTACT } from "../contact.ts";
import { HELP_PATH } from "../help-path.ts";
import { INVITE_DAYS, inviteDay, REWARD_DAYS } from "../invite-days.ts";
import type { Email } from "../send-email.ts";
import {
  DEAL_GUIDE_LABEL,
  DEAL_GUIDE_TEXT,
  DealNotice,
  type DealNoticeProps,
} from "./deal-notice.tsx";
import {
  daySaid,
  type DealFacts,
  dealLines,
  dealSubject,
  exampleLine,
  kesSaid,
  keepsSaid,
} from "./deal-words.ts";
import { type NoticeAside, NoticeEmail } from "./notice.tsx";
import { renderEmail } from "./render.ts";
import {
  WelcomeEmail,
  type WelcomeProps,
  type WelcomeStep,
  welcomeText,
} from "./welcome.tsx";

/**
 * Every invite says how long it is open (owner, 2026-12-01): INVITE_DAYS
 * from when it is sent, as the database counts it.
 */
export function openUntil(now = Date.now()) {
  const until = inviteDay(new Date(now + INVITE_DAYS * 864e5).toISOString());
  return `This invite is open for ${INVITE_DAYS} days, until ${until}. If it runs out, ask for it to be sent again.`;
}

type Message = Omit<Email, "to">;

const FOR_YOU =
  "You get this because a driving school or DriveRush added your email to DriveRush.";

function message({
  subject,
  heading = subject,
  lines,
  button,
  aside,
  footer = FOR_YOU,
}: {
  subject: string;
  /** The big line in the email; the subject when left out. */
  heading?: string;
  lines: string[];
  button: { label: string; href: string };
  /** A quiet link under the button (the help centre, for schools). */
  aside?: NoticeAside;
  footer?: string;
}): Message {
  const text = [
    heading,
    "",
    ...lines,
    "",
    `${button.label}: ${button.href}`,
    ...(aside ? ["", `${aside.text} ${aside.label}: ${aside.href}`] : []),
    "",
    "DriveRush",
    footer,
  ].join("\n");
  // The logo and footer link come from the same site as the button.
  let origin = "https://driverush.ke";
  try {
    origin = new URL(button.href).origin;
  } catch {
    // A relative link (tests): the public site.
  }
  const html = renderEmail(
    createElement(NoticeEmail, {
      heading,
      lines,
      button,
      aside,
      origin,
      footer,
    }),
  );
  return { subject, text, html };
}

/**
 * Invited to run a school (handed over, or made its new owner). Always an
 * invite they accept on DriveRush (owner, 2026-11-30): no one becomes an
 * owner without their yes.
 */
export function ownerEmail({
  school,
  origin,
  done = [],
  left = [],
}: {
  school: string;
  origin: string;
  /** What DriveRush set up before handing it over ("your logo", "3 branches"). */
  done?: string[];
  /** What is left for the owner ("your bank", "your students"). */
  left?: string[];
}): Message {
  const list = (items: string[]) =>
    items.length < 2
      ? (items[0] ?? "")
      : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
  return message({
    subject: `Run ${school} on DriveRush: accept your invite`,
    heading: `${school} is ready for you`,
    lines: [
      `DriveRush invites you to own ${school}.`,
      ...(done.length
        ? [
            `We have already set up ${list(done)} for you. Check them, and change anything that is not right.`,
          ]
        : []),
      left.length
        ? `Left for you: ${list(left)}. Your school's dashboard walks you through each one.`
        : "From your school's dashboard you add branches and admins, add your students, set your pass price and see what you earn.",
      "Sign in with this email address (with Google or by creating an account), then accept the invite and the school is yours.",
      openUntil(),
    ],
    button: { label: "See the invite", href: `${origin}/school` },
    // The help centre (owner, 2026-12-09): schools unblock themselves.
    aside: {
      text: "Stuck on a step? Our guides walk you through each one.",
      label: "Help for schools",
      href: `${origin}${HELP_PATH}`,
    },
  });
}

/**
 * What DriveRush set up before a first hand-over and what is left for the
 * owner, for their invite (`ownerEmail`): from the facts the hand-over
 * queued (`private.admin_hand_over_school`).
 */
export function handOverLists(setup: {
  logo: boolean;
  profile: boolean;
  branches: number;
  admins: number;
  livery: "live" | "draft" | "none";
}) {
  const done: string[] = [];
  const left: string[] = [];
  (setup.logo ? done : left).push("your logo");
  (setup.profile ? done : left).push("your profile");
  if (setup.branches > 0)
    done.push(
      `${setup.branches} ${setup.branches === 1 ? "branch" : "branches"}`,
    );
  else left.push("your first branch");
  if (setup.admins > 0)
    done.push(`${setup.admins} ${setup.admins === 1 ? "admin" : "admins"}`);
  if (setup.livery === "live") done.push("your cars on the board");
  left.push("your bank", "your students");
  return { done, left };
}

/**
 * Invited to be an admin. Always an invite they accept on DriveRush (owner,
 * 2026-11-30), whether or not they have an account (and the school is never
 * told which): someone who already works for another school says yes too.
 */
export function adminEmail({
  school,
  branches,
  origin,
}: {
  school: string;
  branches: string[];
  origin: string;
}): Message {
  const where = branches.length ? `, starting at ${branches.join(", ")}` : "";
  return message({
    subject: `${school} invites you to be an admin on DriveRush`,
    heading: `Join ${school}`,
    lines: [
      `${school} invites you to be one of its admins${where}.`,
      "Admins add students in any of its branches and follow their progress on the Model Town Board course.",
      "Sign in with this email address (with Google or by creating an account), then accept the invite. You can say no, too.",
      openUntil(),
    ],
    button: { label: "See the invite", href: `${origin}/school` },
  });
}

/**
 * Added as a student. Always an invite (owner, 2026-11-28/30): the learner
 * joins by getting their pass through the school, so the school sees their
 * progress only after they pay. The words are the same whether or not the
 * email has an account.
 */
export function studentEmail({
  school,
  branch,
  linkId,
  origin,
}: {
  school: string;
  branch: string | null;
  linkId: string;
  origin: string;
}): Message {
  const at = branch ? ` (${branch})` : "";
  return message({
    subject: `${school} added you on DriveRush`,
    heading: `Join ${school} on DriveRush`,
    lines: [
      `${school}${at} added you as a student on DriveRush, the Model Town Board course.`,
      `Sign in with this email address (or sign up with it, with Google or a password), then get your pass through ${school} by M-Pesa or card. Once you pay, the whole course opens, the board wears ${school}'s cars and your school sees your progress.`,
      // Owner, 2026-12-05: joining through the invite is the school's price;
      // joining by yourself adds a self-enrolment fee.
      `Join through this invite and you pay ${school}'s own price, with no self-enrolment fee.`,
      "Already have a pass? You keep it. The new one has its own progress, and you choose which one to play.",
      openUntil(),
    ],
    button: {
      label: `Join ${school}`,
      href: `${origin}/pass?invite=${linkId}`,
    },
    // The help centre's guide for learners (owner, 2026-12-09).
    aside: {
      text: "Not sure how? Our guide walks you through each step.",
      label: "How to join your school",
      href: `${origin}${HELP_PATH}/how-your-students-join`,
    },
  });
}

/** An admin's place at a school was taken away by its owner. */
export function adminRemovedEmail({
  school,
  origin,
}: {
  school: string;
  origin: string;
}): Message {
  return message({
    subject: `You are no longer an admin of ${school}`,
    lines: [
      `${school}'s owner removed you as an admin on DriveRush.`,
      "You no longer see its students. If this is a mistake, ask the school's owner to add you again.",
    ],
    button: { label: "Open DriveRush", href: `${origin}/` },
  });
}

/** A learner's month with a school was ended by the school. */
export function studentReleasedEmail({
  school,
  origin,
}: {
  school: string;
  origin: string;
}): Message {
  return message({
    subject: `${school} removed you from its students on DriveRush`,
    lines: [
      `${school} no longer sees your progress on DriveRush.`,
      "Your progress is still yours, and the pass you paid for goes on until it ends.",
    ],
    button: { label: "Keep practising", href: `${origin}/model-town-board` },
    // The help centre (owner, 2026-12-09): its Release section says what
    // stays theirs and how to rejoin.
    aside: {
      text: "What changes for you? Our guide explains it.",
      label: "When a school releases a student",
      href: `${origin}${HELP_PATH}/move-or-release-a-student`,
    },
  });
}

/** An invite the person was emailed was withdrawn before they took it up. */
export function inviteWithdrawnEmail({
  school,
  origin,
}: {
  school: string;
  origin: string;
}): Message {
  return message({
    subject: `${school} withdrew its DriveRush invite`,
    lines: [
      `${school} withdrew the invite it sent you on DriveRush. There is nothing to do.`,
    ],
    button: { label: "Open DriveRush", href: `${origin}/` },
    // The help centre (owner, 2026-12-09). Students and team invites both
    // get this email, so the guide is the one about invites.
    aside: {
      text: "Still meant to join? The school can add you again. Our guide explains invites.",
      label: "How invites work",
      href: `${origin}${HELP_PATH}/invites-and-statuses`,
    },
  });
}

/** The owner's bank was approved or turned down. */
export function bankDecisionEmail({
  school,
  approved,
  bank,
  note,
  origin,
}: {
  school: string;
  approved: boolean;
  bank: string;
  note: string | null;
  origin: string;
}): Message {
  return approved
    ? message({
        subject: `${school} can take payments now`,
        lines: [
          `DriveRush approved ${bank} for ${school}.`,
          "Learners who pay through your code now pay you: Paystack sends your share to this bank two working days after each payment.",
        ],
        button: { label: "Share your code", href: `${origin}/school` },
        // The help centre (owner, 2026-12-09): schools unblock themselves.
        aside: {
          text: "When does the money land? Our guide explains each payment.",
          label: "How you get paid",
          href: `${origin}${HELP_PATH}/how-you-get-paid`,
        },
      })
    : message({
        subject: `${school}: we could not approve that bank`,
        lines: [
          `DriveRush did not approve ${bank} for ${school}.`,
          note ?? "Check the details and send them again.",
        ],
        button: { label: "Check your bank details", href: `${origin}/school` },
        aside: {
          text: "Not sure what to send? Our guide walks you through it.",
          label: "Add your bank",
          href: `${origin}${HELP_PATH}/add-your-bank`,
        },
      });
}

/** "15 December 2026 at 15:36 Nairobi time": a moment as the owner reads it. */
export function momentWithTime(iso: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Nairobi",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day} ${parts.month} ${parts.year} at ${parts.hour}:${parts.minute} Nairobi time`;
}

/**
 * A school's payout bank changed, or an owner asked to change it (owner,
 * 2026-12-15): to every owner, each time, so a hijacked owner account or a
 * mistaken change by DriveRush cannot quietly send the school's money
 * elsewhere. `bank` is the masked label (bank and last four digits), never
 * an account number.
 */
export function bankChangeEmail({
  school,
  schoolId,
  bank,
  accountName,
  state,
  at,
  origin,
}: {
  school: string;
  schoolId: string;
  bank: string;
  accountName: string | null;
  state: "requested" | "set";
  at: string;
  origin: string;
}): Message {
  const when = momentWithTime(at);
  const named = accountName ? `${bank}, in the name of ${accountName}` : bank;
  const call = `call DriveRush at once on ${CONTACT.phoneDisplay} or email ${CONTACT.email}, and change your DriveRush password.`;
  return message({
    subject:
      state === "requested"
        ? `${school}: a new bank was sent for your payouts`
        : `${school}: DriveRush changed the bank you are paid to`,
    heading:
      state === "requested"
        ? "A new bank was sent for your school"
        : "The bank you are paid to has changed",
    lines:
      state === "requested"
        ? [
            `On ${when}, a new bank was sent for ${school} from an owner's account: ${named}.`,
            "DriveRush checks it with you before any money goes there. Until it is approved, nothing is paid to it.",
            `If this was not you, ${call}`,
          ]
        : [
            `On ${when}, DriveRush set the bank ${school} is paid to: ${named}.`,
            "It is live now: your share of every new payment goes to this bank.",
            `If you did not ask DriveRush for this, ${call}`,
          ],
    button: {
      label: "See your bank",
      href: `${origin}/school/${schoolId}/passes`,
    },
    aside: {
      text: "How does a bank change work? Our guide explains it.",
      label: "Add your bank",
      href: `${origin}${HELP_PATH}/add-your-bank`,
    },
    footer: `You get this because you own ${school} on DriveRush. Every owner is emailed each time its bank changes.`,
  });
}

/**
 * A school's deal with DriveRush (owner, 2026-12-03; a percentage of each
 * pass since 2026-12-06), to its owner at the
 * hand-over (the first deal) and on every change. The agreement PDF is
 * attached by the sender (`tellDeal`).
 */
export function dealNoticeEmail(
  input: DealFacts & {
    first: boolean;
    priceKes: number | null;
    schoolId: string;
    origin: string;
  },
): Message {
  const href = `${input.origin}/school/${input.schoolId}/agreement`;
  // The help centre (owner, 2026-12-09): schools unblock themselves.
  const guideHref = `${input.origin}${HELP_PATH}/your-deal-with-driverush`;
  const example = exampleLine(input.percent, input.priceKes, input.livePercent);
  const footer =
    "You get this because you run a driving school on DriveRush, or were invited to.";
  const text = [
    input.first
      ? "Your deal with DriveRush"
      : "Your deal with DriveRush is changing",
    "",
    `DriveRush keeps: ${keepsSaid(input.percent, input.livePercent)}`,
    `Your lowest price: ${kesSaid(input.minPriceKes)}`,
    `From ${daySaid(input.startsOn)} to ${daySaid(input.endsOn)}`,
    "",
    ...dealLines(input),
    ...(example ? [example] : []),
    "The agreement is attached as a PDF. It is also on your dashboard: open it there and accept it. Until you do, you cannot add or take new students.",
    "",
    `Open and accept it: ${href}`,
    "",
    `${DEAL_GUIDE_TEXT} ${DEAL_GUIDE_LABEL}: ${guideHref}`,
    "",
    "DriveRush",
    footer,
  ].join("\n");
  const props: DealNoticeProps = { ...input, href, guideHref, footer };
  const html = renderEmail(createElement(DealNotice, props));
  return { subject: dealSubject(input, input.first), text, html };
}

/**
 * The welcome emails (owner, 2026-12-08): once, when someone makes their
 * account or joins a school's team. Excited, three first steps, one button,
 * and real people to reach for anything (`CONTACT`, the footer's);
 * a reply goes to the same inbox.
 */
const HELP_LINES = [
  "We are a small team in Kenya and we read every message. A level that will not click, a payment, your school, an idea: tell us. No question is too small.",
];

const SIGN_OFF = "Karibu sana,\nThe DriveRush team";

/** "Wanjiku" from "Wanjiku Kamau"; nothing when there is no name. */
export function firstName(fullName: string | null | undefined) {
  return fullName?.trim().split(/\s+/)[0] ?? "";
}

function welcome({
  subject,
  kind,
  ...props
}: Omit<WelcomeProps, "contact" | "signOff" | "origin"> & {
  subject: string;
  /** Resend's tag, to count opens and clicks of each welcome. */
  kind: "welcome_learner" | "welcome_owner" | "welcome_admin";
}): Message {
  let origin = "https://driverush.ke";
  try {
    origin = new URL(props.button.href).origin;
  } catch {
    // A relative link (tests): the public site.
  }
  const full = { ...props, contact: CONTACT, signOff: SIGN_OFF };
  return {
    subject,
    text: welcomeText(full),
    html: renderEmail(createElement(WelcomeEmail, { ...full, origin })),
    replyTo: CONTACT.email,
    tags: [{ name: "kind", value: kind }],
  };
}

/**
 * A free pass from DriveRush (owner, 2026-12-18): for someone trying
 * DriveRush before they bring schools on. Tied to this email address: they
 * sign in or sign up with it and start their months themselves.
 */
export function freePassEmail({
  inviteId,
  fullName,
  months,
  origin,
}: {
  inviteId: string;
  fullName: string | null;
  months: number;
  origin: string;
}): Message {
  const length = months === 1 ? "1 month" : `${months} months`;
  const first = fullName?.trim().split(/\s+/)[0];
  return message({
    subject: `${length} of DriveRush, on us`,
    heading: first
      ? `${first}, here is ${length} of DriveRush`
      : `Here is ${length} of DriveRush`,
    lines: [
      `DriveRush gave you ${length} of the whole course for free: the Model Town Board in 3D, every theory lesson and every trainer. Try it the way a learner does and see if it is worth your time.`,
      `Sign in with this email address (or sign up with it, with Google or a password), then start your ${length}. They start the moment you do, after any pass you already have.`,
      "This free pass is for you alone: it only opens with this email address.",
      openUntil(),
    ],
    button: {
      label: `Start my ${length}`,
      href: `${origin}/free-pass/${inviteId}`,
    },
    footer: "You get this because DriveRush sent you a free pass.",
  });
}

/** A learner who just made their account and picked a name (`/welcome`). */
export function welcomeLearnerEmail({
  fullName,
  username,
  inviteCode,
  origin,
}: {
  fullName: string | null;
  username: string | null;
  /** Their own invite code (`profiles.invite_code`), for the share card. */
  inviteCode: string | null;
  origin: string;
}): Message {
  const name = firstName(fullName);
  const inviteHref = inviteCode ? `${origin}/i/${inviteCode}` : null;
  const steps: WelcomeStep[] = [
    {
      title: "Drive the Model Town Board",
      body: "Short drives on a real 3D board, the same moves the examiner asks for. Units 1 and 2 are free.",
    },
    {
      title: "Learn the road signs",
      body: "A few quick rounds a day on the Pelican chart and you will know all 145.",
    },
    {
      title: "Read the theory",
      body: "Short lessons you answer as you go, with 3D scenes on Kenyan roads. The first three chapters are free.",
    },
  ];
  return welcome({
    kind: "welcome_learner",
    subject: name
      ? `Welcome to DriveRush, ${name}! Let's get you test-ready`
      : "Welcome to DriveRush! Let's get you test-ready",
    kicker: "Welcome to DriveRush",
    heading: name ? `Karibu, ${name}! You're in.` : "Karibu! You're in.",
    lines: [
      username
        ? `Your account is ready, @${username}. We are so glad you are here.`
        : "Your account is ready. We are so glad you are here.",
      "DriveRush is where you practise for the NTSA test on your phone, a few minutes at a time, until the board and the signs feel easy. Here is where to start:",
    ],
    steps,
    button: { label: "Start practising", href: `${origin}/home` },
    ...(inviteHref
      ? {
          invite: {
            heading: "Learning with a friend? Bring them along.",
            lines: [
              `Send them your link. When they get a pass, you get ${REWARD_DAYS} days of the full course free, for every friend.`,
              "At a driving school? Tell them about DriveRush too: they can run their own students on it and earn from every pass. Ask them to call us.",
            ],
            href: inviteHref,
            whatsappHref: `https://wa.me/?text=${encodeURIComponent(
              `I'm practising the Model Town Board and road signs for my NTSA test on DriveRush. Practise with me: ${inviteHref}`,
            )}`,
          },
        }
      : {}),
    help: {
      heading: "Stuck, or got a question? Talk to us.",
      lines: HELP_LINES,
    },
    footer:
      "You get this once, because you just made a DriveRush account. We will not fill your inbox.",
  });
}

/** Someone who just accepted an invite to run a school: its owner. */
export function welcomeOwnerEmail({
  fullName,
  school,
  schoolId,
  origin,
}: {
  fullName: string | null;
  school: string;
  schoolId: string;
  origin: string;
}): Message {
  const name = firstName(fullName);
  return welcome({
    kind: "welcome_owner",
    subject: `Welcome to DriveRush: ${school} is yours`,
    kicker: "Welcome to DriveRush",
    heading: name
      ? `Welcome aboard, ${name}! ${school} is yours.`
      : `Welcome aboard! ${school} is yours.`,
    lines: [
      `Thank you for bringing ${school} to DriveRush. We are excited to work with you.`,
      "Your students practise the Model Town Board, road signs and theory on their phones, in your school's colours, and you see how each one is doing before the NTSA test. Here is how to get going:",
    ],
    steps: [
      {
        title: "Get your school ready",
        body: "Your overview lists what is left: your logo, profile, branches and bank. Each takes a few minutes.",
      },
      {
        title: "Set your pass price",
        body: "You choose what your students pay. Paystack sends your share straight to your bank after each payment.",
      },
      {
        title: "Add your students",
        body: "Invite them by email. They join by getting your pass, and their progress shows on your dashboard.",
      },
    ],
    button: {
      label: "Open your dashboard",
      href: `${origin}/school/${schoolId}`,
    },
    help: {
      heading: "Need a hand setting up? We will walk you through it.",
      lines: [
        "Our guides walk you through every page of your dashboard. Or call us and we can set your school up together, step by step. We are a small team in Kenya and we answer every message, about anything.",
      ],
      // The help centre (owner, 2026-12-09): schools unblock themselves.
      guides: { label: "Help for schools", href: `${origin}${HELP_PATH}` },
    },
    footer: `You get this once, because you joined ${school} on DriveRush as its owner.`,
  });
}

/** Someone who just accepted an invite to be one of a school's admins. */
export function welcomeAdminEmail({
  fullName,
  school,
  schoolId,
  origin,
}: {
  fullName: string | null;
  school: string;
  schoolId: string;
  origin: string;
}): Message {
  const name = firstName(fullName);
  return welcome({
    kind: "welcome_admin",
    subject: `Welcome to the ${school} team on DriveRush`,
    kicker: `Welcome to ${school}`,
    heading: name ? `You're in, ${name}!` : "You're in!",
    lines: [
      `You are now one of ${school}'s admins on DriveRush. Welcome to the team.`,
      "You help its students get ready for the NTSA test and see how each one is doing, in every branch. Here is where to start:",
    ],
    steps: [
      {
        title: "Meet your students",
        body: "The Students page shows every learner, how far they are on the course and who needs a push.",
      },
      {
        title: "Add students",
        body: "Invite a learner by email from any branch. They join by getting the school's pass.",
      },
      {
        title: "Try the course yourself",
        body: "Drive a few levels of the Model Town Board so you know exactly what your students see.",
      },
    ],
    button: { label: `Open ${school}`, href: `${origin}/school/${schoolId}` },
    help: {
      heading: "Questions? We are right here.",
      lines: [
        "Our guides walk you through every page of the dashboard: adding students, invites, reports and more.",
        ...HELP_LINES,
      ],
      // The help centre (owner, 2026-12-09): schools unblock themselves.
      guides: { label: "Help for schools", href: `${origin}${HELP_PATH}` },
    },
    footer: `You get this once, because you joined ${school} on DriveRush as an admin.`,
  });
}
