import {
  index,
  layout,
  prefix,
  route,
  type RouteConfig,
} from "@react-router/dev/routes";

export default [
  // The site: every page with the top bar, the footer and the phone's tab
  // bar, drawn once by the layout and kept while its pages change.
  layout("routes/layouts/site-layout.tsx", [
    index("routes/home.tsx"),
    route("road-signs", "routes/road-signs.tsx"),
    // Class guides. One file, four routes: the path picks the class.
    route("road-signs/warning-signs", "routes/road-sign-class.tsx", {
      id: "sign-class-warning",
    }),
    route("road-signs/mandatory-signs", "routes/road-sign-class.tsx", {
      id: "sign-class-mandatory",
    }),
    route("road-signs/prohibitory-signs", "routes/road-sign-class.tsx", {
      id: "sign-class-prohibitory",
    }),
    route("road-signs/information-signs", "routes/road-sign-class.tsx", {
      id: "sign-class-informatory",
    }),
    // One page per sign. The trainers and class guides above take priority.
    route("road-signs/:slug", "routes/road-sign.tsx"),
    route("model-town-board", "routes/model-town-board.tsx"),
    // The board's guides. One file, one route each: the path picks the guide.
    route("model-town-board/diagram", "routes/board-guide.tsx", {
      id: "board-guide-diagram",
    }),
    route("model-town-board/lane-options", "routes/board-guide.tsx", {
      id: "board-guide-lane-options",
    }),
    route("model-town-board/questions", "routes/board-guide.tsx", {
      id: "board-guide-questions",
    }),
    route("model-town-board/roundabout", "routes/board-guide.tsx", {
      id: "board-guide-roundabout",
    }),
    route("model-town-board/rules", "routes/board-guide.tsx", {
      id: "board-guide-rules",
    }),
    route("model-town-board/parking", "routes/board-guide.tsx", {
      id: "board-guide-parking",
    }),

    // Permanent guides. MDX bodies live in `app/guides/`.
    route("guides", "routes/guides.tsx"),
    route("ntsa-test", "routes/ntsa-test.tsx"),
    route("ntsa-test/questions", "routes/ntsa-questions.tsx"),
    route("driving-schools-kenya", "routes/driving-schools-kenya.tsx"),
    route("driving-schools-kenya/:slug", "routes/driving-school.tsx"),
    route("derevaprep-alternative", "routes/derevaprep-alternative.tsx"),
    route("about", "routes/about.tsx"),
    route("privacy", "routes/privacy.tsx"),
    route("terms", "routes/terms.tsx"),
    route("credits", "routes/credits.tsx"),
    // Help for driving schools (owner, 2026-12-09): guides to every page of
    // the dashboard, so schools unblock themselves. MDX in `app/help/`.
    route("help", "routes/help.tsx"),
    route("help/:slug", "routes/help-article.tsx"),
    // The ads' landing (owner, 2026-12-06): public, prerendered, not indexed.
    route("start", "routes/start.tsx"),
    // The page we send driving schools, to partner with us (owner,
    // 2026-12-14): public and prerendered.
    route("schools", "routes/schools.tsx"),

    // Blog: index + dynamic per-post route. MDX bodies live in `app/blogs/`.
    route("blogs", "routes/blogs.tsx"),
    route("blogs/:slug", "routes/blogs-post.tsx"),
    // Became permanent guides. These outrank the `:slug` route above.
    route("blogs/ntsa-test-prep-kenya", "routes/legacy-redirects.ts", {
      id: "legacy-blog-ntsa",
    }),
    route("blogs/driving-schools-in-kenya", "routes/legacy-redirects.ts", {
      id: "legacy-blog-schools",
    }),

    // Where shared achievement links land (`/s?k=quiz&…`). Deliberately short:
    // the URL travels through WhatsApp forwards. Renders a useful page for any
    // payload, including one that's broken or missing, and never 404s.
    route("s", "routes/share-landing.tsx"),

    // "Stop these emails" from a notification email's signed link: works
    // signed out (the token says who), so outside the wall; never cached.
    layout("routes/layouts/account-layout.tsx", { id: "account-public" }, [
      route(
        "account/notifications/stop",
        "routes/account-notification-stop.tsx",
      ),
      // "Unsubscribe from all emails" (owner, 2026-12-21): the same, for
      // every email DriveRush sends.
      route(
        "account/notifications/unsubscribe",
        "routes/account-email-unsubscribe.tsx",
      ),
    ]),

    // A learner's profile (owner, 2026-12-04): `/<username>`, for signed-in
    // people. Outside the wall so an address no route knows is still a 404
    // (`routes/profile.tsx` asks for sign-in only for a username that could
    // exist); every first part above is a reserved username.
    route(":username", "routes/profile.tsx"),

    // Everything else in the site's frame needs an account (owner,
    // 2026-12-04): the wall (`layouts/signed-in.tsx`) sends a guest to
    // sign in and a new account to /welcome first.
    layout("routes/layouts/signed-in.tsx", { id: "signed-in-site" }, [
      // The learner's own home: "What should we do today?"
      route("home", "routes/app-home.tsx"),
      route("road-signs/pelican", "routes/road-signs-pelican.tsx"),
      route("road-signs/3d", "routes/road-signs-3d.tsx"),
      // Every level as a card to pick from.
      route("model-town-board/levels", "routes/board-levels.tsx"),
      // Theory lessons (the LMS): the course page. Its lessons are full screen, outside this layout.
      route("theory", "routes/theory.tsx"),
      // Theory questions drilled out loud, like the sign chart (owner,
      // 2026-12-13): the trainers' rules, 3 free rounds a day.
      route("theory/drill", "routes/theory-drill.tsx"),
      // The course map (owner, 2026-12-03): everything a learner can study,
      // free and with a pass.
      route("learn", "routes/learn.tsx"),
      // Pages about one person: never cached (`privatePage`), no footer.
      layout("routes/layouts/account-layout.tsx", [
        // Buying the full course (Paystack), and where Paystack sends the learner
        // back. Signed in to pay; private like the dashboards.
        route("pass", "routes/pass.tsx"),
        route("pass/done", "routes/pass-done.tsx"),
        // A free pass the su emailed (owner, 2026-12-18): only the account
        // with that email starts it.
        route("free-pass/:inviteId", "routes/free-pass.tsx"),
        // A learner's schools: the ones waiting for a yes, and the current one.
        route("account/schools", "routes/account-schools.tsx"),
        // What a person hears (owner, 2026-11-30): all of it, and the switches.
        route("account/notifications", "routes/account-notifications.tsx"),
        route(
          "account/notifications/settings",
          "routes/account-notification-settings.tsx",
        ),
        // The leaderboards (owner, 2026-12-03): everyone, my school, theory;
        // the learner's own row always, so private.
        route("leaderboard", "routes/leaderboard.tsx"),
        // Their profile (name, username, public or private), password and
        // sign out (owner, 2026-12-04).
        route("account/settings", "routes/account-settings.tsx"),
        // Learner invites (owner, 2026-12-03): the learner's link, the friends
        // who joined and the free days earned.
        route("account/invites", "routes/account-invites.tsx"),
        // The schools someone runs, to pick a dashboard from.
        route("school", "routes/school-home.tsx"),
      ]),
    ]),
  ]),

  // The game, lessons and dashboards: full screen, behind the wall too.
  layout("routes/layouts/signed-in.tsx", { id: "signed-in-app" }, [
    // Where a nudge's button lands (owner, 2026-12-12): sends the learner on
    // to the next drive, or the level a redo wins most on (`lib/nudges/go`).
    route("go/drive", "routes/go.tsx", { id: "go-drive" }),
    route("go/redo", "routes/go.tsx", { id: "go-redo" }),
    // The game alone, with no page under it. Every way into driving links here.
    route("model-town-board/play", "routes/board-play.tsx"),
    // A lesson level of the board course, in the lesson player (owner,
    // 2026-12-04: lessons teach, drives practise): full screen, as theory's.
    route("model-town-board/learn/:lesson", "routes/board-lesson.tsx"),
    // A theory lesson, a review and a chapter's road test: full screen, with
    // their own bar at the bottom.
    route("theory/review", "routes/theory-session.tsx", {
      id: "theory-review",
    }),
    route("theory/mistakes", "routes/theory-session.tsx", {
      id: "theory-mistakes",
    }),
    route("theory/:chapter/road-test", "routes/theory-road-test.tsx"),
    route("theory/:chapter/:lesson", "routes/theory-lesson.tsx"),

    // A driving school's dashboard (owners and branch admins). Signed in only.
    // A dashboard frame like the console's: one page per section, and the add
    // forms as modal routes over their lists.
    route(
      "school/:schoolId",
      "routes/layouts/school-layout.tsx",
      { id: "school-layout" },
      [
        index("routes/school/overview.tsx"),
        // Pages show and link; every change is a modal route over its page.
        route("students", "routes/school/students.tsx", [
          route("add", "routes/school/student-add.tsx"),
          route("add-many", "routes/school/students-add-many.tsx"),
          route(":linkId/:verb", "routes/school/student-change.tsx"),
        ]),
        // One student's practice, and the roster as a CSV file.
        route("students/:linkId", "routes/school/student.tsx"),
        route("students.csv", "routes/school/students-export.ts"),
        // A month of the school, to print or keep (owner, 2026-12-03).
        route("reports", "routes/school/reports.tsx"),
        route("reports.csv", "routes/school/reports-export.ts"),
        // Who did what (owner, 2026-11-30): the owner all, an admin their own.
        route("activity", "routes/school/activity.tsx"),
        route("theory", "routes/school/theory.tsx"),
        // Live classes, switched on or off by the owner (owner, 2026-12-18).
        route("live", "routes/school/live.tsx", [
          route(":verb", "routes/school/live-switch.tsx"),
        ]),
        // Every invite and where it stands (owner, 2026-12-01).
        route("invites", "routes/school/invites.tsx"),
        // The owner's statement, from the school's book in the ledger.
        route("money", "routes/school/money.tsx"),
        // The school's deal with DriveRush, and its PDF (owner, 2026-12-03).
        route("agreement", "routes/school/agreement.tsx"),
        route("agreement.pdf", "routes/school/agreement-pdf.ts"),
        route("passes", "routes/school/passes.tsx", [
          route("price", "routes/school/pass-price.tsx"),
          route("bank", "routes/school/pass-bank.tsx"),
          route("bank/withdraw", "routes/school/pass-bank-withdraw.tsx"),
        ]),
        route("team", "routes/school/team.tsx", [
          route("add", "routes/school/admin-add.tsx"),
          route(
            "invites/:inviteId/withdraw",
            "routes/school/invite-withdraw.tsx",
          ),
          route(":memberId/:verb", "routes/school/admin-change.tsx"),
        ]),
        // The school's cars in its livery (owner, 2026-12-16).
        route("cars", "routes/school/cars.tsx"),
        route("branches", "routes/school/branches.tsx", [
          route("add", "routes/school/branch-add.tsx"),
          route(":branchId/edit", "routes/school/branch-edit.tsx"),
        ]),
        route("profile", "routes/school/profile.tsx", [
          route("edit", "routes/school/profile-edit.tsx"),
          route("logo/:kind", "routes/school/profile-logo.tsx"),
          route("branches/:branchId", "routes/school/profile-branch.tsx"),
        ]),
      ],
    ),

    // DriveRush staff: schools, owners and staff roles. Signed in only.
    // A dashboard frame (side menu, top bar) around one page per section;
    // "new" and "grant" are modal routes drawn over the list that owns them.
    // Static `new` wins over `:schoolId`.
    route(
      "console",
      "routes/layouts/console-layout.tsx",
      { id: "console-layout" },
      [
        index("routes/console/overview.tsx"),
        // The books: a frame with tabs (child routes), su's changes as modals.
        route("finance", "routes/console/finance.tsx", [
          index("routes/console/finance-overview.tsx"),
          route("journal", "routes/console/finance-journal.tsx", [
            route("adjust", "routes/console/finance-adjust.tsx"),
            route(":entryId/reverse", "routes/console/finance-reverse.tsx"),
          ]),
          route("accounts", "routes/console/finance-accounts.tsx"),
          route("statements", "routes/console/finance-statements.tsx"),
          route("payouts", "routes/console/finance-payouts.tsx", [
            route("record", "routes/console/finance-payout-record.tsx"),
          ]),
          route("periods", "routes/console/finance-periods.tsx", [
            route(":month/:verb", "routes/console/finance-period.tsx"),
          ]),
        ]),
        // The list, and "New school" as a modal route over it.
        // Learners (owner, 2026-11-30): everyone, one in full, the numbers.
        route("learners", "routes/console/learners.tsx"),
        // Free passes the su emails to testers (owner, 2026-12-18).
        route("free-passes", "routes/console/free-passes.tsx", [
          route("new", "routes/console/free-passes-new.tsx"),
          route(
            ":inviteId/withdraw",
            "routes/console/free-passes-withdraw.tsx",
          ),
        ]),
        route("learners/:userId", "routes/console/learner.tsx", [
          route("free-time", "routes/console/learner-free-time.tsx"),
        ]),
        route("insights", "routes/console/insights.tsx"),
        // How learners become paying ones (owner, 2026-12-03).
        route("growth", "routes/console/growth.tsx"),
        route("schools", "routes/console/schools.tsx", [
          route("new", "routes/console/school-new.tsx"),
        ]),
        // One school: a layout route (header and tabs stay put) around a page
        // per tab, every change a modal route over its tab. Static `new` (under
        // the list) wins over `:schoolId`.
        route(
          "schools/:schoolId",
          "routes/console/school.tsx",
          { id: "console-school" },
          [
            layout("routes/console/school-setup.tsx", [
              index("routes/console/school-setup-index.tsx"),
              route("hand-over", "routes/console/school-hand-over.tsx"),
              route("status", "routes/console/school-status.tsx"),
            ]),
            route("livery", "routes/console/school-livery.tsx", [
              route("upload", "routes/console/school-livery-upload.tsx"),
              route(
                ":liveryId/:verb",
                "routes/console/school-livery-confirm.tsx",
              ),
            ]),
            route("payments", "routes/console/school-payments.tsx", [
              route(
                "review/:decision",
                "routes/console/school-bank-review.tsx",
              ),
              route("code", "routes/console/school-code.tsx"),
              route("bank", "routes/console/school-bank.tsx"),
              // A new deal: what DriveRush keeps of each pass (owner, 2026-12-03).
              route("deal", "routes/console/school-deal.tsx"),
              // Live classes on, changed or off (owner, 2026-12-18).
              route("live", "routes/console/school-live.tsx"),
              route("live-off", "routes/console/school-live-off.tsx"),
              // An early bank change (owner, 2026-12-19).
              route("allow-bank", "routes/console/school-allow-bank.tsx"),
            ]),
            route("activity", "routes/console/school-activity.tsx"),
            route("theory", "routes/console/school-theory.tsx"),
            route("reports", "routes/console/school-reports.tsx"),
            route("invites", "routes/console/school-invites.tsx"),
            route("sponsorship", "routes/console/school-sponsorship.tsx", [
              route("new", "routes/console/school-sponsorship-new.tsx"),
            ]),
            // Helping a school set up (owner, 2026-11-28): the owner's own pages
            // and modals, as staff, under the console. Students are read only.
            route("profile", "routes/console/school-profile.tsx", [
              route("edit", "routes/school/profile-edit.tsx", {
                id: "console-profile-edit",
              }),
              route("logo/:kind", "routes/school/profile-logo.tsx", {
                id: "console-profile-logo",
              }),
              route("branches/:branchId", "routes/school/profile-branch.tsx", {
                id: "console-profile-branch",
              }),
            ]),
            route("branches", "routes/console/school-branches.tsx", [
              route("add", "routes/school/branch-add.tsx", {
                id: "console-branch-add",
              }),
              route(":branchId/edit", "routes/school/branch-edit.tsx", {
                id: "console-branch-edit",
              }),
            ]),
            route("team", "routes/console/school-team.tsx", [
              route("add", "routes/school/admin-add.tsx", {
                id: "console-admin-add",
              }),
              route(
                "invites/:inviteId/withdraw",
                "routes/school/invite-withdraw.tsx",
                { id: "console-invite-withdraw" },
              ),
              route(":memberId/:verb", "routes/school/admin-change.tsx", {
                id: "console-admin-change",
              }),
            ]),
            route("students", "routes/console/school-students.tsx"),
          ],
        ),
        // Every school's cars in their liveries (owner, 2026-12-16).
        route("liveries", "routes/console/liveries.tsx"),
        route("payments", "routes/console/payments.tsx", [
          route(":paymentId/refund", "routes/console/payment-refund.tsx"),
        ]),
        // Live classes (owner, 2026-12-18): the schools with them, the su's
        // settings (su only to change) and what they give at each price.
        route("live", "routes/console/live.tsx", [
          route("settings", "routes/console/live-settings.tsx"),
        ]),
        route("pricing", "routes/console/pricing.tsx", [
          route("price/:code", "routes/console/pricing-price.tsx"),
          route("offer", "routes/console/pricing-offer.tsx"),
          route("offer/:offerId/stop", "routes/console/pricing-offer-stop.tsx"),
          route("terms", "routes/console/pricing-terms.tsx"),
        ]),
        // Unit economics (owner, 2026-12-10), su only: spend, categories
        // and targets are modals over the page.
        route("economics", "routes/console/unit-economics.tsx", [
          route("spend/new", "routes/console/economics-spend.tsx", {
            id: "console-economics-spend-new",
          }),
          route("spend/:entryId", "routes/console/economics-spend.tsx", {
            id: "console-economics-spend-edit",
          }),
          route(
            "spend/:entryId/delete",
            "routes/console/economics-spend-delete.tsx",
          ),
          route("categories", "routes/console/economics-categories.tsx"),
          route("categories/new", "routes/console/economics-category.tsx", {
            id: "console-economics-category-new",
          }),
          route(
            "categories/:categoryId",
            "routes/console/economics-category.tsx",
            { id: "console-economics-category-edit" },
          ),
          route("targets", "routes/console/economics-targets.tsx"),
        ]),
        route("staff", "routes/console/staff.tsx", [
          route("grant", "routes/console/staff-grant.tsx"),
        ]),
        // Promotions (owner, 2026-12-03): exclusive liveries and ads, each a
        // modal over its list; advertisers on their own tab.
        route("promos", "routes/console/promos.tsx", { id: "console-promos" }, [
          route("new", "routes/console/promos-new.tsx"),
          route(":promoId", "routes/console/promos-edit.tsx"),
          route(":promoId/:verb", "routes/console/promos-confirm.tsx"),
        ]),
        route(
          "promos/advertisers",
          "routes/console/promos-advertisers.tsx",
          { id: "console-advertisers" },
          [
            route("new", "routes/console/promos-advertiser.tsx", {
              id: "console-advertiser-new",
            }),
            route(":advertiserId", "routes/console/promos-advertiser.tsx", {
              id: "console-advertiser-edit",
            }),
            route(
              ":advertiserId/:verb",
              "routes/console/promos-advertiser-confirm.tsx",
            ),
          ],
        ),
      ],
    ),
  ]),

  // A learner's invite link (`/i/<code>`): sets who invited, then sends on.
  route("i/:code", "routes/invite-link.ts"),

  // Accounts (owner, 2026-12-04): sign in, sign up and its code, a new
  // password, Google's return trip, signing out, then the profile's first
  // questions (/welcome). Server actions; outside the site's frame.
  route("sign-in", "routes/auth/sign-in.tsx"),
  route("sign-in/two-step", "routes/auth/two-step.tsx"),
  route("sign-up", "routes/auth/sign-up.tsx"),
  route("sign-up/confirm", "routes/auth/sign-up-confirm.tsx"),
  route("forgot-password", "routes/auth/forgot-password.tsx"),
  route("reset-password", "routes/auth/reset-password.tsx"),
  route("auth/google", "routes/auth/google.ts"),
  route("auth/callback", "routes/auth-callback.tsx"),
  route("sign-out", "routes/auth/sign-out.ts"),
  // The way in to live.driverush.ke: signs in, then sends on.
  route("auth/live", "routes/auth/live.ts"),
  route("welcome", "routes/welcome.tsx"),

  // Resource routes for fetchers (no page of their own).
  route("api/me/school-invites", "routes/api/me.school-invites.ts"),
  // The bell (owner, 2026-11-30): the person's notifications, marked read.
  route("api/me/notifications", "routes/api/me.notifications.ts"),
  route("api/me/push", "routes/api/me.push.ts"),
  route("api/me/places", "routes/api/me.places.ts"),
  route("api/me/tracks", "routes/api/me.tracks.ts"),
  // The learner's theory lessons as the database counts them (Gonasi's way).
  route("api/me/theory-progress", "routes/api/me.theory-progress.ts"),
  // The learner's place this week (the end card's "You moved up"), and a
  // board's top for the school overview.
  route("api/me/leaderboard-rank", "routes/api/me.leaderboard-rank.ts"),
  // Records who invited a new account, once, from the invite link's cookie.
  route("api/me/referral", "routes/api/me.referral.ts"),
  route("api/leaderboard", "routes/api/leaderboard.ts"),
  // Whether a username is free, as it is typed (onboarding and settings).
  route("api/username-available", "routes/api/username-available.ts"),
  route("api/pass-schools", "routes/api/pass-schools.ts"),
  route("api/paystack-banks", "routes/api/paystack-banks.ts"),
  route("api/school-bank-status", "routes/api/school-bank-status.ts"),
  route("api/school-subaccounts", "routes/api/school-subaccounts.ts"),
  route("api/board-schools", "routes/api/board-schools.ts"),
  route("api/pass-offer", "routes/api/pass-offer.ts"),
  // The promotions shown now (exclusive liveries and ads), as the board's schools.
  route("api/promos", "routes/api/promos.ts"),
  // Asked by the GA head script once a visit, and by the shell after a form:
  // the per-visitor answers the prerendered pages can't carry.
  route("api/visit", "routes/api/visit.ts"),
  route("api/flash", "routes/api/flash.ts"),
  // Retired pages, permanently redirected. See the route file for the targets.
  route("courses/*", "routes/legacy-redirects.ts", { id: "legacy-courses" }),
  route("practice", "routes/legacy-redirects.ts", { id: "legacy-practice" }),
  route("ntsa", "routes/legacy-redirects.ts", { id: "legacy-ntsa" }),
  route("design", "routes/legacy-redirects.ts", { id: "legacy-design" }),
  // Short links for our own social bios, tagged (see the route file).
  route("tiktok", "routes/social-links.ts", { id: "social-tiktok" }),

  // The lane options guide's two pictures, as files (`board-lane-options.tsx`).
  route(
    "model-town-board/lane-options/four-lane-road.svg",
    "routes/board-lane-options-svg.ts",
    { id: "lane-options-svg-four" },
  ),
  route(
    "model-town-board/lane-options/three-lane-road.svg",
    "routes/board-lane-options-svg.ts",
    { id: "lane-options-svg-three" },
  ),

  // SEO resource route — XML sitemap at /sitemap.xml (referenced by robots.txt).
  route("sitemap.xml", "routes/sitemap-xml.ts"),
  // A Markdown map of the site for AI assistants (https://llmstxt.org).
  route("llms.txt", "routes/llms-txt.ts"),

  // Internal authoring tools: open in development and test, a 404 in
  // production (the gate layout, `lib/tools-gate.server.ts`).
  ...prefix("tools", [
    layout("routes/layouts/tools-gate.tsx", [
      layout("routes/layouts/tools-layout.tsx", [
        index("routes/tools/index.tsx"),
        route("image-coords", "routes/tools/image-coords.tsx"),
        route("sign-3d", "routes/tools/sign-3d.tsx"),
        route("share", "routes/tools/share.tsx"),
        route("board-network", "routes/tools/board-network.tsx"),
        route("lessons", "routes/tools/lessons.tsx"),
        route("celebrations", "routes/tools/celebrations.tsx"),
        route("lesson-icons", "routes/tools/lesson-icons.tsx"),
        route("sponsor", "routes/tools/sponsor.tsx"),
        route("shots", "routes/tools/shots.tsx"),
      ]),
      // Outside the dashboard layout on purpose: `?card=<id>` must render the
      // card alone so a 1200×630 screenshot contains nothing else.
      route("og", "routes/tools/og.tsx"),
      // The same, for the small car pictures in the board's car menu.
      route("car-thumb", "routes/tools/car-thumb.tsx"),
      // And the 3D board on one painted part, for the board words' popups.
      route("board-still", "routes/tools/board-still.tsx"),
      // And one school's car on the board, for a cold email's picture.
      route("livery-still", "routes/tools/livery-still.tsx"),
      // And a theory scene in 3D, alone, to check and to photograph.
      route("world", "routes/tools/world.tsx"),
      route("world-assets", "routes/tools/world-assets.tsx"),
      // The car's cabin for theory chapter 5, to look over and to photograph.
      route("cabin", "routes/tools/cabin-tool.tsx"),
      // Every newer lesson block with sample content.
      route("blocks", "routes/tools/blocks.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
