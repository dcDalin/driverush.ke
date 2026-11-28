/**
 * The words of DriveRush's own emails, as plain functions (no sending here),
 * so they can be tested and read in one place. Each gives a subject, a text
 * body and a small HTML body with one button. Links use the site the action
 * ran on, so local emails open the local app.
 */
import type { Email } from "./send.server";

type Message = Omit<Email, "to">;

const escape = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function message({
  subject,
  lines,
  button,
}: {
  subject: string;
  lines: string[];
  button: { label: string; href: string };
}): Message {
  const text = [
    ...lines,
    "",
    `${button.label}: ${button.href}`,
    "",
    "DriveRush",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f5f2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#16171b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td style="font-size:20px;font-weight:800;padding-bottom:16px">DriveRush</td></tr>
${lines.map((line) => `<tr><td style="font-size:15px;line-height:1.55;padding-bottom:12px">${escape(line)}</td></tr>`).join("\n")}
<tr><td style="padding:8px 0 4px"><a href="${escape(button.href)}" style="display:inline-block;background:#e5243b;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 20px;border-radius:8px">${escape(button.label)}</a></td></tr>
</table>
<p style="font-size:12px;color:#6b6d76;margin:16px 0 0">You get this because a driving school or DriveRush added your email.</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

/** Handed a school (or made its new owner). */
export function ownerEmail({
  school,
  result,
  origin,
  done = [],
  left = [],
}: {
  school: string;
  result: "added" | "invited";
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
    subject: `You now run ${school} on DriveRush`,
    lines: [
      `DriveRush has made you the owner of ${school}.`,
      ...(done.length
        ? [
            `We have already set up ${list(done)} for you. Check them, and change anything that is not right.`,
          ]
        : []),
      left.length
        ? `Left for you: ${list(left)}. Your school's dashboard walks you through each one.`
        : "From your school's dashboard you add branches and admins, add your students, set your pass price and see what you earn.",
      result === "invited"
        ? "Sign in with this email address, with Google or by creating an account, and the school is yours."
        : "Sign in with this email address to open it.",
    ],
    button: { label: "Open your school", href: `${origin}/school` },
  });
}

/** Added as a branch admin. */
export function adminEmail({
  school,
  branches,
  result,
  origin,
}: {
  school: string;
  branches: string[];
  result: "added" | "invited";
  origin: string;
}): Message {
  const where = branches.length ? ` for ${branches.join(", ")}` : "";
  return message({
    subject: `You are an admin of ${school} on DriveRush`,
    lines: [
      `${school} added you as an admin${where}.`,
      "You can add students to your branches and follow their progress on the Model Town Board course.",
      result === "invited"
        ? "Sign in with this email address, with Google or by creating an account, to start."
        : "Sign in with this email address to open the school's dashboard.",
    ],
    button: { label: "Open the dashboard", href: `${origin}/school` },
  });
}

/**
 * Added as a student. Always an invite (owner, 2026-11-28): the learner
 * joins from their account, so the school sees their progress only after
 * a yes. The words are the same whether or not the email has an account.
 */
export function studentEmail({
  school,
  branch,
  origin,
}: {
  school: string;
  branch: string | null;
  origin: string;
}): Message {
  const at = branch ? ` (${branch})` : "";
  return message({
    subject: `${school} added you on DriveRush`,
    lines: [
      `${school}${at} added you as a student on DriveRush, the Model Town Board course.`,
      "Sign in with this email address (or sign up with it, with Google or a password), then choose Join. Your school sees your progress once you join.",
    ],
    button: {
      label: "Join your school",
      href: `${origin}/account/schools`,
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
    subject: `${school} ended your month on DriveRush`,
    lines: [
      `${school} ended your month with them on DriveRush.`,
      "Your progress is still yours, and a pass you paid for yourself goes on.",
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

/** To the learner: their month with a school ends in a few days. */
export function monthEndingLearnerEmail({
  school,
  endsAt,
  origin,
}: {
  school: string;
  endsAt: string;
  origin: string;
}): Message {
  return message({
    subject: `Your month with ${school} ends on ${dayOf(endsAt)}`,
    lines: [
      `Your month with ${school} on DriveRush ends on ${dayOf(endsAt)}.`,
      "After that your cars go back to plain and the school stops seeing your progress, unless the school renews it. A pass keeps every level open whatever happens.",
    ],
    button: { label: "See your pass", href: `${origin}/pass` },
  });
}

/** To the school: a student's month ends in a few days. */
export function monthEndingSchoolEmail({
  school,
  learner,
  branch,
  endsAt,
  origin,
  schoolId,
}: {
  school: string;
  learner: string;
  branch: string;
  endsAt: string;
  origin: string;
  schoolId: string;
}): Message {
  return message({
    subject: `${learner}'s month with ${school} ends on ${dayOf(endsAt)}`,
    lines: [
      `${learner} (${branch}) has until ${dayOf(endsAt)} with ${school} on DriveRush.`,
      "Renew it from your students list to give them another month.",
    ],
    button: {
      label: "Open your students",
      href: `${origin}/school/${schoolId}/students`,
    },
  });
}

const DAY = new Intl.DateTimeFormat("en-KE", {
  timeZone: "Africa/Nairobi",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const dayOf = (iso: string) => DAY.format(new Date(iso));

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

/** To DriveRush: an owner sent bank details to check. */
export function bankRequestedEmail({
  school,
  bank,
  accountName,
  origin,
}: {
  school: string;
  bank: string;
  accountName: string;
  origin: string;
}): Message {
  return message({
    subject: `Bank to check: ${school}`,
    lines: [
      `${school} sent ${bank} in the name of ${accountName}.`,
      "Call the school, check it against their bank letter, then approve or turn it down in the console.",
    ],
    button: { label: "Open the console", href: `${origin}/console` },
  });
}
