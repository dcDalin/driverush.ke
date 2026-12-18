/**
 * Every kind of notification DriveRush sends (owner, 2026-11-30): who it is
 * for, whether it is on by default in the app and by email, and its words.
 * The source of truth: `npm run notifications:build` writes
 * `supabase/catalog/notification-kinds.json` from here, the database keeps
 * it in step (`private.notification_kinds_sync`, on `db:reset` and at
 * deploy), and `kinds.test.ts` fails when the two differ. A kind is never
 * deleted: one taken out is retired, so old notifications still read.
 *
 * Words come from the params the database stored with each notification
 * (names and numbers, never HTML), so they render as plain text.
 */
export type Audience = "school" | "learner" | "staff" | "account";

export type NotificationParams = {
  school?: string;
  student?: string;
  branch?: string;
  actor?: string;
  admin?: string;
  count?: number;
  /** What `count` is out of: the catalog's live signs (`signs_progress`). */
  total?: number;
  price?: number;
  /** A school's deal: the percentage of each pass DriveRush keeps. */
  percent?: number;
  /** Live classes switched on (true) or off (owner, 2026-12-18). */
  on?: boolean;
  /** A school's live percentage: the points more of each pass DriveRush keeps. */
  live?: number;
  /** Why DriveRush allowed an early bank change (owner, 2026-12-19). */
  note?: string;
  ends?: string;
  starts?: string;
  level?: string;
  days?: number;
  role?: string;
  /** A friend the learner invited, as the leaderboards name them. */
  friend?: string;
  /**
   * The self-enrolment fee a learner paid on top of the school's price
   * (owner, 2026-12-05); absent when the school brought them.
   */
  fee?: number;
  /**
   * A learner who joined by themselves left the branch on /pass, so they
   * were given the school's first open branch (owner, 2026-12-05).
   */
  assigned?: boolean;
  /** A pass's list price, when an offer makes `price` lower (follow-ups). */
  list?: number;
  /** The learner's own invite code, for their link `/i/<code>` (follow-ups). */
  code?: string;
  /** A pass is running, so a follow-up offers no pass (the test countdown). */
  full?: boolean;
  /**
   * A keep-practising reminder (`come_back`, owner 2026-12-10): the quiet
   * days it was sent after (1, 3, 7, 14 or 30).
   */
  step?: number;
  /** `come_back` to a learner who never practised (counted from sign-up). */
  fresh?: boolean;
  /** `come_back`: the learner's pass is running, or the last one ended. */
  pass?: "running" | "ended";
  /** A school's week (`school_week`): students who practised, joined, became ready. */
  active?: number;
  joined?: number;
  ready?: number;
  // ── Nudges (owner, 2026-12-12; `private.notify_nudges`) ──────────────
  /** The learner who passed them, as the leaderboards name them (masked when private). */
  rival?: string;
  /** Their place on the week's board now, and before the rival passed them. */
  rank?: number;
  was?: number;
  /** Points behind the next place up (`so_close`), or behind `target`. */
  gap?: number;
  /** Their points this week. */
  points?: number;
  /** The place a drive or two would reach (`week_ending`: 3, 10 or 50, or the next). */
  target?: number;
  /** Streak freezes still saved. */
  freezes?: number;
  /** How ready for the test, 0 to 100 (`test_pace`, `ready_set_date`). */
  readiness?: number;
  /** Levels a day that reach ready by the test (`test_pace`). */
  perDay?: number;
  /** Board levels still to do (`pass_last_day`). */
  left?: number;
  /** The other course to try (`other_course`). */
  course?: "board" | "theory";
  /** Tries on a level since it was last passed (`stuck_level`), or mock tests sat (`mock_ready`). */
  tries?: number;
  /** The next theory chapter's title (`unit_next`; `level` is the one finished). */
  next?: string;
  /** `friend_overtook`: they invited the friend (else the friend invited them). */
  invited?: boolean;
  /** Which wording, 0 to 3, picked by the job so the same nudge never reads the same twice running. */
  v?: number;
};

export type KindDef = {
  key: string;
  audience: Audience;
  category: string;
  /** On by default in the app, and by email. */
  inApp: boolean;
  email: boolean;
  /**
   * By push to a phone that allowed it, instead of the email (owner,
   * 2026-12-12). Left out: on for the learner's kinds, off for the rest.
   */
  push?: boolean;
  /** In a school, who may get it (school kinds only). */
  roles?: ("owner" | "admin")[];
  /** The preferences page's words. */
  label: string;
  description: string;
  title: (p: NotificationParams) => string;
  body: (p: NotificationParams) => string;
};

const who = (p: NotificationParams) => p.student ?? "A student";
const at = (p: NotificationParams) => (p.branch ? ` at ${p.branch}` : "");
const DAY = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Nairobi",
});
const day = (iso?: string) => (iso ? DAY.format(new Date(iso)) : "soon");
const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

export const KINDS: readonly KindDef[] = [
  // ── For the people who run a school ──────────────────────────────────
  {
    key: "student_invited",
    audience: "school",
    category: "Students",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "Students added",
    description: "Someone in the school added a student (or a class).",
    title: (p) =>
      p.count && p.count > 1
        ? `${p.actor ?? "Someone"} added ${p.count} students`
        : `${p.actor ?? "Someone"} added ${who(p)}`,
    body: (p) => `Invited to ${p.school ?? "the school"}${at(p)}.`,
  },
  {
    key: "learner_joined",
    audience: "school",
    category: "Students",
    inApp: true,
    email: true,
    roles: ["owner", "admin"],
    label: "A student paid and joined",
    description: "An invited student paid their pass and joined.",
    title: (p) => `${who(p)} joined`,
    body: (p) => `Paid their pass${at(p)}.`,
  },
  {
    key: "learner_self_joined",
    audience: "school",
    category: "Students",
    inApp: true,
    email: true,
    roles: ["owner", "admin"],
    label: "A learner joined on their own",
    description: "Someone found the school on DriveRush and paid its pass.",
    title: (p) => `${who(p)} joined on their own`,
    body: (p) =>
      (p.fee
        ? `Found you on DriveRush and paid${at(p)}. DriveRush charged them a ${kes(p.fee)} self-enrolment fee; your share is unchanged. Enrol them as your student and their next pass is at your price.`
        : `Found you on DriveRush and paid${at(p)}.`) +
      (p.assigned
        ? " They did not pick a branch, so they start at your first one: move them if they train elsewhere."
        : ""),
  },
  {
    key: "pass_renewed",
    audience: "school",
    category: "Students",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A pass renewed",
    description: "A student paid for more days.",
    title: (p) => `${who(p)} renewed their pass`,
    body: (p) =>
      p.fee
        ? `It now runs until ${day(p.ends)}. They paid a ${kes(p.fee)} self-enrolment fee again: enrol them as your student and they pay your price.`
        : `It now runs until ${day(p.ends)}.`,
  },
  {
    key: "student_moved",
    audience: "school",
    category: "Students",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A student moved branch",
    description: "Someone moved a student to another branch.",
    title: (p) => `${who(p)} moved to ${p.branch ?? "another branch"}`,
    body: (p) => `By ${p.actor ?? "someone in the school"}.`,
  },
  {
    key: "student_released",
    audience: "school",
    category: "Students",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A student released",
    description: "Someone released a student from the school.",
    title: (p) => `${who(p)} was released`,
    body: (p) => `By ${p.actor ?? "someone in the school"}.`,
  },
  {
    key: "learner_left",
    audience: "school",
    category: "Students",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A student left",
    description: "A student left the school themselves.",
    title: (p) => `${who(p)} left the school`,
    body: () => "Their pass goes on; you no longer see their progress.",
  },
  {
    key: "pass_ending_soon_school",
    audience: "school",
    category: "Students",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A student's pass ends soon",
    description: "Seven days before a student's pass ends.",
    title: (p) => `${who(p)}'s pass ends ${day(p.ends)}`,
    body: () => "They may want to renew.",
  },
  {
    key: "student_ready",
    audience: "school",
    category: "Progress",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A student is ready for the test",
    description: "A student reached the readiness for the NTSA test.",
    title: (p) => `${who(p)} is ready for the test`,
    body: () => "Their board practice says so.",
  },
  {
    key: "student_inactive",
    audience: "school",
    category: "Progress",
    inApp: true,
    email: false,
    roles: ["owner", "admin"],
    label: "A student stopped practising",
    description: "A student with a running pass has not practised for a week.",
    title: (p) => `${who(p)} has not practised for ${p.days ?? 7} days`,
    body: () => "A word from the school may help.",
  },
  {
    key: "admin_joined",
    audience: "school",
    category: "Team",
    inApp: true,
    email: true,
    roles: ["owner"],
    label: "An admin joined",
    description: "Someone you invited accepted.",
    title: (p) => `${p.admin ?? "An admin"} joined the team`,
    body: (p) => `They start at ${p.branch ?? "their branch"}.`,
  },
  {
    key: "admin_declined",
    audience: "school",
    category: "Team",
    inApp: true,
    email: true,
    roles: ["owner"],
    label: "An invite declined",
    description: "Someone you invited said no.",
    title: (p) => `${p.admin ?? "Someone"} declined your invite`,
    body: () => "You can invite someone else.",
  },
  {
    key: "admin_left",
    audience: "school",
    category: "Team",
    inApp: true,
    email: true,
    roles: ["owner"],
    label: "An admin left",
    description: "An admin left the school themselves.",
    title: (p) => `${p.admin ?? "An admin"} left the team`,
    body: () => "Their students stay with the school.",
  },
  {
    key: "school_setup_left",
    audience: "school",
    category: "Your school",
    inApp: false,
    email: true,
    roles: ["owner"],
    label: "Finish setting up",
    description: "Two days after you take over a school that is not ready yet.",
    title: (p) => `A few steps and ${p.school ?? "your school"} is live`,
    body: () => "Your overview shows what is left. We can do it with you.",
  },
  {
    key: "school_week",
    audience: "school",
    category: "Your school",
    inApp: false,
    email: true,
    roles: ["owner"],
    label: "Your week",
    description: "Every Monday: who practised, joined and became ready.",
    title: (p) => `${p.school ?? "Your school"}: your week on DriveRush`,
    body: (p) =>
      `${p.active ?? 0} of your ${p.count ?? 0} students practised, ${p.joined ?? 0} joined, ${p.ready ?? 0} became ready for the test.`,
  },
  {
    key: "bank_approved",
    audience: "school",
    category: "Money",
    inApp: true,
    email: false,
    roles: ["owner"],
    label: "Your bank approved",
    description: "DriveRush checked and approved your bank.",
    title: () => "Your bank is approved",
    body: () => "Learners' payments now reach it.",
  },
  {
    key: "bank_refused",
    audience: "school",
    category: "Money",
    inApp: true,
    email: false,
    roles: ["owner"],
    label: "Your bank not approved",
    description: "DriveRush could not approve your bank.",
    title: () => "Your bank was not approved",
    body: () => "Open Passes to see why, and send it again.",
  },
  {
    key: "deal_changed",
    audience: "school",
    category: "Money",
    inApp: true,
    // The owner also gets the agreement itself by email, with its PDF.
    email: false,
    roles: ["owner"],
    label: "Your deal with DriveRush",
    description: "DriveRush set what it keeps of each pass.",
    title: (p) => `DriveRush keeps ${p.percent ?? 0}% of each pass`,
    body: (p) =>
      `From ${day(p.starts)} to ${day(p.ends)}. Accept it to keep adding students.`,
  },
  {
    // Owner, 2026-12-11: until the owner accepts the deal in force, the
    // school takes no new students. Three days after the notice, and seven.
    key: "deal_to_accept",
    audience: "school",
    category: "Money",
    inApp: true,
    email: true,
    roles: ["owner"],
    label: "A deal to accept",
    description: "DriveRush's new agreement, still waiting for you.",
    title: () => "Accept your agreement with DriveRush",
    body: (p) =>
      `DriveRush keeps ${p.percent ?? 0}% of each pass from ${day(p.starts)}. Until you accept it, you cannot add or take new students.`,
  },
  {
    key: "deal_ending",
    audience: "school",
    category: "Money",
    inApp: true,
    email: true,
    roles: ["owner"],
    label: "Your deal ends soon",
    description: "A month before your deal with DriveRush ends.",
    title: (p) => `Your deal with DriveRush ends ${day(p.ends)}`,
    body: () =>
      "DriveRush will talk to you about the next one. Until then this one carries on.",
  },
  {
    // DriveRush staff allowed an early bank change (owner, 2026-12-19): a
    // live bank otherwise stays 30 days, and 3 are sent in 30 days.
    key: "bank_change_allowed",
    audience: "school",
    category: "Money",
    inApp: true,
    email: true,
    roles: ["owner"],
    label: "A bank change allowed",
    description: "DriveRush let you send a different bank early.",
    title: () => "You can send a different bank",
    body: (p) =>
      `DriveRush allowed it for 7 days${p.note ? `: ${p.note}` : ""}. Send it from Passes.`,
  },
  {
    // Owner, 2026-12-18 (docs/live/economics.md): DriveRush switched the
    // school's live classes on or off, a new deal. The agreement comes by
    // email; switching on waits for the owner's yes.
    key: "live_changed",
    audience: "school",
    category: "Money",
    inApp: true,
    email: false,
    roles: ["owner"],
    label: "Live classes on or off",
    description: "DriveRush switched your live classes on or off.",
    title: (p) =>
      p.on
        ? `Live classes are on: DriveRush keeps ${p.percent ?? 0}% of each pass`
        : "Live classes are off",
    body: (p) =>
      p.on
        ? "Accept your agreement to start them and keep adding students."
        : "Your deal goes back to what it was before live classes.",
  },
  {
    key: "price_changed",
    audience: "school",
    category: "Money",
    inApp: true,
    email: false,
    roles: ["admin"],
    label: "The pass price changed",
    description: "The owner set a new pass price.",
    title: (p) =>
      `The pass price is now KES ${(p.price ?? 0).toLocaleString("en-KE")}`,
    body: () => "Set by the owner.",
  },
  {
    key: "branch_changed",
    audience: "school",
    category: "Team",
    inApp: true,
    email: false,
    roles: ["admin"],
    label: "Branches changed",
    description: "The owner opened, renamed or closed a branch.",
    title: (p) => `${p.branch ?? "A branch"} changed`,
    body: () => "Set by the owner.",
  },
  // ── For learners ─────────────────────────────────────────────────────
  {
    key: "school_invited_you",
    audience: "learner",
    category: "Your school",
    inApp: true,
    email: false,
    label: "A school invites you",
    description: "A driving school added your email.",
    title: (p) => `${p.school ?? "A driving school"} invites you`,
    body: () => "Join by getting your pass through them.",
  },
  {
    key: "pass_started",
    audience: "learner",
    category: "Your pass",
    inApp: true,
    email: true,
    label: "Your pass started",
    description:
      "Your payment through a school went through, with what you paid.",
    title: (p) => `Your pass runs until ${day(p.ends)}`,
    body: (p) => {
      if (!p.school) return "The whole course is open.";
      if (p.price && p.fee)
        return `Through ${p.school}: ${kes(p.price + p.fee)}, their price ${kes(p.price)} and a ${kes(p.fee)} self-enrolment fee, since you joined by yourself. Ask ${p.school} to enrol you on DriveRush and your next pass is ${kes(p.price)}. The whole course is open.`;
      if (p.price)
        return `Through ${p.school}: ${kes(p.price)}. The whole course is open.`;
      return `Through ${p.school}. The whole course is open.`;
    },
  },
  {
    key: "enrolled_by_school",
    audience: "learner",
    category: "Your school",
    inApp: true,
    email: true,
    label: "Your school enrolled you",
    description:
      "A school you joined by yourself took you on as its own student.",
    title: (p) => `${p.school ?? "Your school"} enrolled you`,
    body: (p) =>
      p.price
        ? `No more self-enrolment fee: your next ${p.school ?? "school"} pass is ${kes(p.price)}.`
        : "No more self-enrolment fee on your next pass.",
  },
  {
    key: "pass_ending_soon",
    audience: "learner",
    category: "Your pass",
    inApp: true,
    email: true,
    label: "Your pass ends soon",
    description: "A week and a day before your pass ends.",
    title: (p) => `Your pass ends ${day(p.ends)}`,
    body: () =>
      "You can renew on that day (one pass at a time) to keep the whole course.",
  },
  {
    key: "pass_ended",
    audience: "learner",
    category: "Your pass",
    inApp: true,
    email: true,
    label: "Your pass ended",
    description: "The day your pass ends, so you can renew it.",
    title: (p) =>
      p.school ? `Your ${p.school} pass has ended` : "Your pass has ended",
    body: () => "Renew for another month to keep the whole course.",
  },
  {
    key: "referral_rewarded",
    audience: "learner",
    category: "Your pass",
    inApp: true,
    email: true,
    label: "A friend you invited got a pass",
    description: "You earned free days for inviting them.",
    title: (p) =>
      `${p.friend ? `@${p.friend}` : "A friend you invited"} got a pass: you earned ${p.days ?? 7} free days`,
    body: (p) =>
      p.ends
        ? `The full course is yours until ${day(p.ends)}.`
        : "The full course is yours for those days.",
  },
  {
    key: "released_by_school",
    audience: "learner",
    category: "Your school",
    inApp: true,
    email: false,
    label: "Your school let you go",
    description: "A school released you.",
    title: (p) => `${p.school ?? "Your school"} released you`,
    body: () => "Your pass and progress stay yours.",
  },
  {
    key: "moved_branch",
    audience: "learner",
    category: "Your school",
    inApp: true,
    email: false,
    label: "You moved branch",
    description: "Your school moved you to another branch.",
    title: (p) => `You are now at ${p.branch ?? "another branch"}`,
    body: (p) => `${p.school ?? "Your school"} moved you.`,
  },
  // ── Follow-up emails (owner, 2026-12-08) ─────────────────────────────
  // Made by private.notify_follow_ups from what the learner did; email
  // only, never on the bell. The emails themselves are richer than these
  // lines: `emails/follow-up-words.ts`.
  {
    key: "first_drive",
    audience: "learner",
    category: "Tips and reminders",
    inApp: false,
    email: true,
    label: "Your first drive",
    description: "The day after you join, if you have not practised yet.",
    title: () => "Your first drive takes two minutes",
    body: () => "Open the Model Town Board and drive level 1.",
  },
  {
    key: "free_road_done",
    audience: "learner",
    category: "Tips and reminders",
    inApp: false,
    email: true,
    label: "Free levels done",
    description: "When you finish the free part of the board.",
    title: (p) =>
      `You've done ${p.count ?? "the free"} levels. The rest of the board is next`,
    body: (p) =>
      `Get the full course${p.price ? ` for ${kes(p.price)}` : ""}, or invite a friend for free days.`,
  },
  {
    key: "invite_friends",
    audience: "learner",
    category: "Tips and reminders",
    inApp: false,
    email: true,
    label: "Invite your friends",
    description: "Once, after a few days of practice in a row.",
    title: (p) => `${p.days ?? 3} days in a row! Bring a friend along`,
    body: () => "When a friend you invite gets a pass, you get 7 days free.",
  },
  {
    key: "come_back",
    audience: "learner",
    category: "Tips and reminders",
    inApp: false,
    email: true,
    label: "Keep practising",
    description:
      "1, 3, 7, 14 and 30 days after you last practised, then we stop until you are back.",
    title: () => "Your board is waiting for you",
    body: (p) =>
      p.level
        ? `Pick up where you left off: ${p.level}.`
        : "Pick up where you left off.",
  },
  {
    key: "test_countdown",
    audience: "learner",
    category: "Tips and reminders",
    inApp: false,
    email: true,
    label: "Your NTSA test is coming",
    description: "A week and a day before the test date you set.",
    title: (p) =>
      p.days === 1
        ? "Your NTSA test is tomorrow"
        : `Your NTSA test is in ${p.days ?? 7} days`,
    body: () => "A mock test today shows you what to practise.",
  },
  // ── Nudges (owner, 2026-12-12) ───────────────────────────────────────
  // Made by private.notify_nudges (19:00 Nairobi) and private.notify_weekly
  // (`week_recap`): at most one a day, while the learner is in their month
  // before the test. By push to a phone that allowed it, else by email
  // (the weekly recap always by email), never on the bell; the emails'
  // words are `emails/nudge-words.ts`, these short lines are the push's.
  {
    key: "test_pace",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "On pace for your test",
    description: "When you fall behind the pace to be ready by your test date.",
    title: (p) =>
      `Your test is in ${p.days ?? "a few"} days. You're ${p.readiness ?? 0}% ready`,
    body: (p) =>
      `${p.perDay ?? 2} levels a day gets you there. Clock's ticking.`,
  },
  {
    key: "ready_set_date",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Set your test date",
    description: "When you have no NTSA test date yet.",
    title: () => "When's your NTSA test?",
    body: () => "Set the date and we'll pace you to it. No date, no plan.",
  },
  {
    key: "test_result_ask",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "How did the test go?",
    description: "Once, a few days after your test date.",
    title: () => "So? How did the test go?",
    body: () => "Passed, or not yet? Tell us and we'll know what to do next.",
  },
  {
    key: "graduated",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "You passed",
    description: "Once, when you tell us you passed the NTSA test.",
    title: () => "You passed. Legend.",
    body: () => "Know someone still learning? Send them your link.",
  },
  {
    key: "streak_at_risk",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Your streak ends tonight",
    description: "In the evening, when your streak ends at midnight.",
    title: (p) => `Your ${p.days ?? 2}-day streak dies at midnight`,
    body: () => "One drive. Two minutes. Tuko?",
  },
  {
    key: "streak_saved",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "A freeze saved your streak",
    description: "When a freeze covered a missed day.",
    title: (p) => `A freeze saved your ${p.days ?? 2}-day streak`,
    body: (p) =>
      p.freezes
        ? "Lucky you. Don't make it a habit."
        : "No freezes left. Miss today and it's gone.",
  },
  {
    key: "streak_lost",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Your streak ended",
    description: "Once, the day after a streak of five days or more ends.",
    title: (p) => `RIP your ${p.days ?? 5}-day streak`,
    body: () => "Your best still stands. Beat it.",
  },
  {
    key: "streak_milestone_next",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "A streak milestone tomorrow",
    description: "The day before 7, 14 or 30 days in a row.",
    title: (p) => `Tomorrow is day ${p.target ?? 7}`,
    body: () => "Drive today and it's yours.",
  },
  {
    key: "friend_overtook",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "A friend passed you",
    description:
      "When a friend you invited (or who invited you) passes you on this week's leaderboard.",
    title: (p) =>
      p.invited
        ? `${p.friend ?? "Your friend"}, who YOU invited, just overtook you`
        : `${p.friend ?? "Your friend"} just overtook you`,
    body: (p) =>
      `#${p.was ?? "?"} to #${p.rank ?? "?"}. Group chat is going to hear about this.`,
  },
  {
    key: "overtaken",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Someone passed you",
    description: "When someone passes you on this week's leaderboard.",
    title: (p) => `${p.rival ?? "Someone"} just drove past you`,
    body: (p) =>
      `#${p.was ?? "?"} to #${p.rank ?? "?"}. You're letting that slide?`,
  },
  {
    key: "overtaken_school",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "A classmate passed you",
    description: "When a classmate passes you on your school's weekly board.",
    title: (p) =>
      `${p.rival ?? "A classmate"} overtook you at ${p.school ?? "your school"}`,
    body: () => "Your instructor will hear about this.",
  },
  {
    key: "so_close",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "So close to the next place",
    description: "When one good drive would move you up the weekly board.",
    title: (p) => `${p.gap ?? "A few"} points behind #${p.target ?? "?"}`,
    body: () => "That's one clean drive. Just saying.",
  },
  {
    key: "week_ending",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "The week's board resets tonight",
    description: "On Sunday, when a drive or two would move you up.",
    title: (p) => `Board resets tonight. You're #${p.rank ?? "?"}`,
    body: (p) =>
      `Two clean drives and you're #${p.target ?? "?"}. Or sleep. Your call.`,
  },
  {
    key: "week_recap",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    // A little board of five: an email, never a push.
    push: false,
    label: "Your week on the leaderboard",
    description: "On Monday morning: where you finished, and a fresh week.",
    title: (p) =>
      p.rank ? `You finished #${p.rank} last week` : "Fresh week. Empty board.",
    body: () => "Everyone's back at zero. First drive today puts you on it.",
  },
  {
    key: "pass_last_day",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Your pass ends tomorrow",
    description: "The day before your pass ends, if levels are left.",
    title: () => "Your pass ends tomorrow",
    body: (p) =>
      `${p.left ?? "Some"} levels still to drive. Use them or lose them.`,
  },
  {
    key: "pass_idle",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Your pass is waiting",
    description:
      "When your pass runs and you have not practised for a few days.",
    title: () => "You paid for this month",
    body: (p) => `The board misses you. Pass runs until ${day(p.ends)}.`,
  },
  {
    key: "offer_ending",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "An offer ends soon",
    description: "When a price offer you can use ends in two days.",
    title: (p) => `${p.price ? kes(p.price) : "The offer"} ends ${day(p.ends)}`,
    body: () => "The full course at this price. Then it goes back up.",
  },
  {
    key: "classmates_ahead",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Your classmates practised",
    description:
      "When three or more classmates practised today and you didn't.",
    title: (p) =>
      `${p.count ?? 3} people at ${p.school ?? "your school"} practised today`,
    body: () => "You didn't. Just saying.",
  },
  {
    key: "class_ready",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Classmates who are test-ready",
    description:
      "Once a week, when classmates are ready for the test and you're not yet.",
    title: (p) =>
      `${p.count ?? 2} people at ${p.school ?? "your school"} are test-ready`,
    body: (p) => `You're at ${p.readiness ?? 0}%. Catch up.`,
  },
  {
    key: "stuck_level",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "A level that beat you",
    description: "When one level has stopped you for a few days.",
    title: (p) =>
      `${p.level ?? "One level"} has beaten you ${p.tries ?? "a few"} times`,
    body: () => "Watch Show me, then take your revenge.",
  },
  {
    key: "redo_for_points",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Redo a level for points",
    description: "When a level you passed has lots of points left to win.",
    title: (p) =>
      `+${p.gap ?? "Lots of"} points waiting on ${p.level ?? "a level"}`,
    body: () =>
      "You passed it. Badly. Redo it and the board pays the difference.",
  },
  {
    key: "mock_ready",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "The mock test",
    description:
      "When every board level is done and the mock is not passed yet.",
    title: (p) =>
      p.tries
        ? "The mock beat you. Rematch?"
        : "You finished the board. Now prove it",
    body: () => "The mock test is the closest thing to the real one.",
  },
  {
    key: "unit_next",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "The next theory chapter",
    description: "When you finished a chapter and haven't started the next.",
    title: (p) =>
      `${p.level ?? "A chapter"} done. Next: ${p.next ?? "the next one"}`,
    body: () => "Momentum is a thing. Use it.",
  },
  {
    key: "fix_mistakes",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Fix your mistakes",
    description: "When a few theory questions keep catching you out.",
    title: (p) => `${p.count ?? 3} questions keep catching you out`,
    body: () => "The examiner will ask them. Fix them now.",
  },
  {
    key: "signs_progress",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "Road signs",
    description:
      "When you have signs left to learn and a few quiet days on them.",
    title: (p) => `You know ${p.count ?? "some"} of ${p.total ?? 145} signs`,
    body: () => "The examiner won't accept 'I think it means stop'.",
  },
  {
    key: "other_course",
    audience: "learner",
    category: "Your practice",
    inApp: false,
    email: true,
    label: "The other half of the test",
    description:
      "Once, when you practise the board or the theory and never the other.",
    title: (p) =>
      p.course === "theory"
        ? "You've never opened the theory"
        : "You've never driven the board",
    body: (p) =>
      p.course === "theory"
        ? "The test asks questions too. The first chapters are free."
        : "The test has a board too. The first units are free.",
  },
  // ── For anyone: a school invites them onto its team ──────────────────
  {
    key: "team_invite",
    audience: "account",
    category: "Invitations",
    inApp: true,
    email: false,
    label: "A school invites you onto its team",
    description: "A school (or DriveRush) invited you to run it with them.",
    title: (p) => `${p.school ?? "A school"} invites you`,
    body: (p) =>
      `To be ${p.role === "owner" ? "its owner" : "one of its admins"}. Accept or decline on DriveRush.`,
  },
  // ── For DriveRush staff ──────────────────────────────────────────────
  {
    key: "bank_to_check",
    audience: "staff",
    category: "Console",
    inApp: true,
    email: true,
    label: "A bank to check",
    description: "A school sent its bank.",
    title: (p) => `${p.school ?? "A school"} sent a bank to check`,
    body: () => "Open Payments in the console.",
  },
  {
    // The check against Paystack found something (owner, 2026-12-15;
    // hourly since 2026-12-16): money taken without a pass, a sale not
    // paid out, a payout that does not add up. Once a Nairobi day.
    key: "paystack_out_of_step",
    audience: "staff",
    category: "Console",
    inApp: true,
    email: true,
    label: "Out of step with Paystack",
    description:
      "The check against Paystack found DriveRush's payments or payouts differ from Paystack's.",
    title: (p) =>
      `${p.count ?? "Some"} ${Number(p.count) === 1 ? "thing does" : "things do"} not match Paystack`,
    body: () => "Open Finance in the console to see what.",
  },
  {
    key: "deal_not_accepted_staff",
    audience: "staff",
    category: "Console",
    inApp: true,
    email: true,
    label: "A deal not accepted",
    description: "A school's owner has not accepted its deal for a week.",
    title: (p) => `${p.school ?? "A school"} has not accepted its deal`,
    body: (p) =>
      `A week on, ${p.percent ?? 0}% is not accepted, so it takes no new students. Call the owner.`,
  },
  {
    // An owner switched their school's live classes on or off themselves
    // (owner, 2026-12-18): a new deal, and Paystack's split follows.
    key: "live_school_changed",
    audience: "staff",
    category: "Console",
    inApp: true,
    email: false,
    label: "A school's live classes",
    description: "An owner switched their school's live classes on or off.",
    title: (p) =>
      `${p.school ?? "A school"} ${p.on ? "switched live classes on" : "switched live classes off"}`,
    body: (p) =>
      p.on
        ? `${p.live ?? 0} more points of each pass from today.`
        : "Its deal is back to what it was.",
  },
  {
    key: "deal_ending_staff",
    audience: "staff",
    category: "Console",
    inApp: true,
    email: true,
    label: "A school's deal ends soon",
    description: "A month before a school's deal ends.",
    title: (p) => `${p.school ?? "A school"}'s deal ends ${day(p.ends)}`,
    body: () => "Set the next one on its Payments tab.",
  },
  {
    key: "school_handed_over",
    audience: "staff",
    category: "Console",
    inApp: true,
    email: false,
    label: "A school taken over",
    description: "An owner accepted a school DriveRush set up.",
    title: (p) => `${p.school ?? "A school"} has its owner`,
    body: (p) => `${p.admin ?? "The owner"} accepted.`,
  },
];

const byKey = new Map(KINDS.map((k) => [k.key, k]));

/** The words for one stored notification; an unknown kind reads plainly. */
export function notificationWords(
  key: string,
  params: unknown,
): { title: string; body: string } {
  const kind = byKey.get(key);
  const p = (
    params && typeof params === "object" ? params : {}
  ) as NotificationParams;
  if (!kind) return { title: "Something changed", body: "" };
  return { title: kind.title(p), body: kind.body(p) };
}

/** Whether a kind goes by push by default: its own say, else the learner's kinds. */
export function pushByDefault(k: KindDef): boolean {
  return k.push ?? k.audience === "learner";
}

/** The catalogue as the database keeps it (the JSON the build writes). */
export function kindsCatalog() {
  return KINDS.map((k) => ({
    key: k.key,
    audience: k.audience,
    category: k.category,
    default_in_app: k.inApp,
    default_email: k.email,
    default_push: pushByDefault(k),
    roles: k.roles ?? [],
    label: k.label,
    description: k.description,
  }));
}
