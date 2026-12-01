/**
 * The demo learners, in a fixed order (the order is their ordinal, which
 * drives their progress, so every run gives the same numbers). Each has one
 * story: the state the seed leaves their invites, passes and tracks in
 * (owner, 2026-11-30: a learner joins a school by paying it), reached through
 * the same RPCs the dashboard, the account menu and /pass call.
 *
 * Places are `<school slug>/<branch name>`.
 */
export type Place = `${string}/${string}`;

export type Story =
  /** Invited by a branch (before or after signing up), then paid the school's pass. */
  | { kind: "active"; at: Place; joins: "before" | "after" }
  /** Invited by email, no account yet: the invite waits. */
  | { kind: "pending"; at: Place }
  /** Added, then the school took the invite back before they signed up. */
  | { kind: "cancelled"; at: Place }
  /** Invited by two schools, signed up, paid neither yet. */
  | { kind: "choosing"; at: [Place, Place] }
  /** Paid one school, then another: two passes, two tracks, the second in use. */
  | { kind: "switched"; from: Place; to: Place }
  /** Paid one school, said no to another's invite (that school sees it waiting). */
  | { kind: "declined"; at: Place; declined: Place }
  /** Paid, then the school released them (they keep the pass). */
  | { kind: "released"; at: Place }
  /** Paid, then moved to another branch of the same school. */
  | { kind: "moved"; at: Place; to: string }
  /** Paid, and the pass ran out (back-dated by SQL): the track is view only. */
  | { kind: "expired"; at: Place }
  /** Paid the school twice: renewed, the second pass after the first. */
  | { kind: "renewed"; at: Place }
  /** Same as active: paid a pass through their school (the school earns its share). */
  | { kind: "schoolPass"; at: Place; joins: "before" | "after" }
  /** Their own pass, then a school invited them: not paid yet (told of the pass they have). */
  | { kind: "ownPassLinked"; at: Place }
  /** Found the school on their own and paid with its code: no invite, no one added them. */
  | { kind: "selfJoined"; at: Place }
  /** Paid long ago and moved on: a past student (pass ended `daysAgo` days ago). */
  | { kind: "past"; at: Place; daysAgo: number }
  /** Invited, never answered, the invite lapsed months ago: past too. */
  | { kind: "lapsed"; at: Place; daysAgo: number }
  /** Their own pass, no school: sponsor schools take turns. */
  | { kind: "paid" }
  /** A free account: cloud progress, rotating sponsors. */
  | { kind: "free" };

export type LearnerSpec = {
  email: string;
  name: string;
  story: Story;
  noProgress?: boolean;
};

function learner(name: string, story: Story, noProgress = false): LearnerSpec {
  const first = name.split(" ")[0]?.toLowerCase() ?? name;
  return { email: `${first}@learner.test`, name, story, noProgress };
}

export const DEMO_LEARNERS: LearnerSpec[] = [
  // Blixen
  learner("Achieng Otieno", {
    kind: "schoolPass",
    at: "blixen/Kilimani",
    joins: "after",
  }),
  learner("Baraka Mwangi", {
    kind: "active",
    at: "blixen/Kilimani",
    joins: "before",
  }),
  learner("Cynthia Wanjiru", {
    kind: "active",
    at: "blixen/Karen",
    joins: "after",
  }),
  learner(
    "David Kiprop",
    { kind: "active", at: "blixen/Yaya", joins: "after" },
    true,
  ),
  learner("Faith Njeri", { kind: "pending", at: "blixen/Kilimani" }),
  learner("George Omondi", { kind: "expired", at: "blixen/Karen" }),
  learner("Halima Abdi", {
    kind: "moved",
    at: "blixen/Kilimani",
    to: "Yaya",
  }),
  learner("Ian Kamau", { kind: "ownPassLinked", at: "blixen/Kilimani" }),
  // AA
  learner("Joy Atieno", {
    kind: "active",
    at: "aa/Hurlingham",
    joins: "after",
  }),
  learner("Kevin Mutua", {
    kind: "active",
    at: "aa/Hurlingham",
    joins: "before",
  }),
  learner("Lilian Chepkoech", {
    kind: "active",
    at: "aa/Nakuru",
    joins: "after",
  }),
  learner("Moses Wekesa", {
    kind: "schoolPass",
    at: "aa/Mombasa",
    joins: "after",
  }),
  learner(
    "Nafula Simiyu",
    { kind: "active", at: "aa/Mombasa", joins: "before" },
    true,
  ),
  learner("Omar Hassan", { kind: "released", at: "aa/Mombasa" }),
  learner("Purity Wambui", { kind: "renewed", at: "aa/Hurlingham" }),
  learner("Queen Akinyi", { kind: "cancelled", at: "aa/Nakuru" }),
  learner("Ruth Mumbua", { kind: "pending", at: "aa/Hurlingham" }),
  // Petanns
  learner("Samuel Kibet", {
    kind: "active",
    at: "petanns/Head office",
    joins: "after",
  }),
  learner("Tabitha Nduta", {
    kind: "active",
    at: "petanns/Head office",
    joins: "before",
  }),
  learner("Victor Ochieng", {
    kind: "active",
    at: "petanns/Head office",
    joins: "after",
  }),
  learner("Winnie Jepkosgei", {
    kind: "active",
    at: "petanns/Head office",
    joins: "after",
  }),
  learner("Yusuf Mohamed", { kind: "expired", at: "petanns/Head office" }),
  // Between schools
  learner("Zawadi Mwende", {
    kind: "choosing",
    at: ["blixen/Karen", "aa/Hurlingham"],
  }),
  learner(
    "Brenda Awino",
    { kind: "choosing", at: ["petanns/Head office", "aa/Nakuru"] },
    true,
  ),
  learner("Collins Kiptoo", {
    kind: "switched",
    from: "aa/Nakuru",
    to: "petanns/Head office",
  }),
  learner("Diana Muthoni", {
    kind: "declined",
    at: "blixen/Yaya",
    declined: "aa/Hurlingham",
  }),
  // On their own, with the school's code (about one in four of the
  // enrolled; the roster says "Joined by themselves").
  learner("Abel Njoroge", { kind: "selfJoined", at: "blixen/Karen" }),
  learner("Dorcas Kerubo", { kind: "selfJoined", at: "blixen/Yaya" }),
  learner("Beatrice Wairimu", { kind: "selfJoined", at: "aa/Nakuru" }),
  learner("Elijah Kimani", { kind: "selfJoined", at: "aa/Mombasa" }),
  learner("Lucy Wangui", {
    kind: "selfJoined",
    at: "petanns/Head office",
  }),
  // Past students: done months ago, rarely back ("Past students").
  learner("Fiona Achieng", {
    kind: "past",
    at: "blixen/Kilimani",
    daysAgo: 150,
  }),
  learner("Gideon Rotich", {
    kind: "past",
    at: "aa/Hurlingham",
    daysAgo: 240,
  }),
  learner("Hellen Moraa", {
    kind: "past",
    at: "petanns/Head office",
    daysAgo: 365,
  }),
  learner("Josphat Kariuki", { kind: "lapsed", at: "aa/Nakuru", daysAgo: 90 }),
  // No school
  learner("Edwin Odhiambo", { kind: "paid" }),
  learner("Grace Wairimu", { kind: "paid" }),
  learner("Hassan Juma", { kind: "free" }),
  learner("Irene Nyokabi", { kind: "free" }),
  learner("Kelvin Mutiso", { kind: "free" }, true),
  learner("Mercy Wanjala", { kind: "free" }),
];
