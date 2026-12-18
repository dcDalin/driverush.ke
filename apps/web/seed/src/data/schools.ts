/**
 * The four demo schools the full seed adds next to the test fixture's Heltz
 * and Top Gear (supabase/seeds/local_demo.sql, never changed here). Their
 * slugs name their livery folders (seed/fixtures/liveries/<slug>/), which the
 * media step publishes, so each school's learners see its paint on the board.
 *
 * Every school is made the way it would be for real: DriveRush staff create
 * it with an owner's email, the owner adds branches and admins.
 */
export type BranchSpec = { name: string; town: string };

export type AdminSpec = {
  email: string;
  name: string;
  branches: string[];
  /**
   * Signs up before or after the owner adds them, then accepts; never signs
   * up; has an account (from another school) and leaves the invite
   * waiting; or says no.
   */
  joins: "before" | "after" | "never" | "waiting" | "declines";
};

/**
 * The school's deal with DriveRush (owner, 2026-12-03; a percentage since
 * 2026-12-06): the percentage of each pass DriveRush keeps, set with the
 * school. `changedTo` is a second deal staff set
 * later (the school's history); `acknowledged` the owner pressed "I've read
 * this" on the one in force.
 */
export type DealSpec = {
  percent: number;
  changedTo?: { percent: number; note: string };
  /**
   * The first deal is always accepted before the learners come (owner,
   * 2026-12-11: no new students until then). `false`: the changed deal is
   * not accepted yet, so the school takes no new students.
   */
  acknowledged?: boolean;
};

export type SchoolSpec = {
  slug: string;
  name: string;
  owner: { email: string; name: string; joins: "before" | "after" };
  branches: BranchSpec[];
  admins: AdminSpec[];
  deal: DealSpec;
};

export const DEMO_SCHOOLS: SchoolSpec[] = [
  {
    slug: "blixen",
    name: "Blixen Auto Driving School",
    // The usual 25%, read by its owner.
    deal: { percent: 25 },
    owner: {
      email: "owner@blixen.test",
      name: "Njoroge Kariuki",
      joins: "before",
    },
    branches: [
      // Its real branches (lib/driving-school-branches.ts).
      { name: "Karen", town: "Nairobi" },
      { name: "Kilimani", town: "Nairobi" },
      { name: "Yaya", town: "Nairobi" },
    ],
    admins: [
      {
        email: "west.admin@blixen.test",
        name: "Esther Wangari",
        branches: ["Kilimani"],
        joins: "before",
      },
      // One admin for two branches.
      {
        email: "south.admin@blixen.test",
        name: "Peter Musyoka",
        branches: ["Karen", "Yaya"],
        joins: "after",
      },
    ],
  },
  {
    slug: "aa",
    name: "AA Driving School",
    // A big school: started at 20%, then lowered (two deals, the newer
    // one not accepted yet: no new students until the owner does).
    deal: {
      percent: 20,
      changedTo: {
        percent: 15,
        note: "A lower rate for a school with many branches.",
      },
      acknowledged: false,
    },
    // Signs up after staff create the school: the owner invite is taken up then.
    owner: { email: "owner@aa.test", name: "Fatuma Ali", joins: "after" },
    branches: [
      { name: "Hurlingham", town: "Nairobi" },
      { name: "Mombasa", town: "Mombasa" },
      { name: "Nakuru", town: "Nakuru" },
    ],
    admins: [
      {
        email: "mombasa.admin@aa.test",
        name: "Rashid Omar",
        branches: ["Mombasa"],
        joins: "before",
      },
      {
        email: "nakuru.admin@aa.test",
        name: "Lucy Wanjiku",
        branches: ["Nakuru"],
        joins: "after",
      },
      // An admin in two schools (AA Hurlingham and Petanns' head office).
      {
        email: "wanjiru@schools.test",
        name: "Wanjiru Kamau",
        branches: ["Hurlingham"],
        joins: "before",
      },
      // Added but never signed up: a pending admin invite on the dashboard.
      {
        email: "new.admin@aa.test",
        name: "New Admin",
        branches: ["Hurlingham"],
        joins: "never",
      },
    ],
  },
  {
    slug: "petanns",
    name: "Petanns Driving School",
    deal: { percent: 25 },
    owner: {
      email: "owner@petanns.test",
      name: "Peter Ann Owino",
      joins: "before",
    },
    // The one branch its site lists (it says it has over 100).
    branches: [{ name: "Head office", town: "Nairobi" }],
    admins: [
      {
        email: "office.admin@petanns.test",
        name: "Kipchumba Rotich",
        branches: ["Head office"],
        joins: "before",
      },
      {
        email: "wanjiru@schools.test",
        name: "Wanjiru Kamau",
        branches: ["Head office"],
        joins: "before",
      },
    ],
  },
  {
    slug: "stega",
    name: "Stega Driving School",
    deal: { percent: 30 },
    owner: {
      email: "owner@stega.test",
      name: "Grace Muthoni",
      joins: "before",
    },
    // Its five real branches, as its contact page lists them (2026-11-28).
    branches: [
      { name: "Nairobi CBD", town: "Nairobi" },
      { name: "Jevanjee", town: "Nairobi" },
      { name: "Embakasi", town: "Nairobi" },
      { name: "Savannah", town: "Nairobi" },
      { name: "Kayole", town: "Nairobi" },
    ],
    admins: [
      // A third school asks the admin of AA and Petanns: it waits for her.
      {
        email: "wanjiru@schools.test",
        name: "Wanjiru Kamau",
        branches: ["Nairobi CBD"],
        joins: "waiting",
      },
      // Another of AA's admins says no (Stega's Team page shows it).
      {
        email: "nakuru.admin@aa.test",
        name: "Lucy Wanjiku",
        branches: ["Kayole"],
        joins: "declines",
      },
    ],
  },
];
