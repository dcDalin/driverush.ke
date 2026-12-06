/**
 * The words of DriveRush's own emails, as plain functions (no sending here),
 * so they can be tested and read in one place. Each gives a subject, a text
 * body and the HTML of a React Email component (`supabase/functions/_shared/emails/notice.tsx`,
 * the house frame and one button). Links use the site the action ran on, so
 * local emails open the local app. Server only.
 */
import { createElement } from "react";

import { INVITE_DAYS, inviteDay } from "~/lib/school/invites";
import { DealNotice, type DealNoticeProps } from "~emails/deal-notice.tsx";
import {
  daySaid,
  type DealFacts,
  dealLines,
  dealSubject,
  exampleLine,
  kesSaid,
  percentSaid,
} from "~emails/deal-words.ts";
import { NoticeEmail } from "~emails/notice.tsx";
import { renderEmail } from "~emails/render.ts";

import type { Email } from "./send.server";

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
  footer = FOR_YOU,
}: {
  subject: string;
  /** The big line in the email; the subject when left out. */
  heading?: string;
  lines: string[];
  button: { label: string; href: string };
  footer?: string;
}): Message {
  const text = [
    heading,
    "",
    ...lines,
    "",
    `${button.label}: ${button.href}`,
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
    createElement(NoticeEmail, { heading, lines, button, origin, footer }),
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
  });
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
      })
    : message({
        subject: `${school}: we could not approve that bank`,
        lines: [
          `DriveRush did not approve ${bank} for ${school}.`,
          note ?? "Check the details and send them again.",
        ],
        button: { label: "Check your bank details", href: `${origin}/school` },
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
  const example = exampleLine(input.percent, input.priceKes);
  const footer =
    "You get this because you run a driving school on DriveRush, or were invited to.";
  const text = [
    input.first
      ? "Your deal with DriveRush"
      : "Your deal with DriveRush is changing",
    "",
    `DriveRush keeps: ${percentSaid(input.percent)} of each pass`,
    `Your lowest price: ${kesSaid(input.minPriceKes)}`,
    `From ${daySaid(input.startsOn)} to ${daySaid(input.endsOn)}`,
    "",
    ...dealLines(input),
    ...(example ? [example] : []),
    "The agreement is attached as a PDF. It is also on your dashboard, where you can say you have read it.",
    "",
    `Read your agreement: ${href}`,
    "",
    "DriveRush",
    footer,
  ].join("\n");
  const props: DealNoticeProps = { ...input, href, footer };
  const html = renderEmail(createElement(DealNotice, props));
  return { subject: dealSubject(input, input.first), text, html };
}
