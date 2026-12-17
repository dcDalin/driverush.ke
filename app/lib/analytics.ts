import * as React from "react";
import { useLocation, useMatches } from "react-router";

import { gaEvent, type GaLanding, gaPageView } from "./ga";
import {
  cleanPath,
  INTERNAL_PATH_RE,
  NOT_FOUND_GROUP,
  pageMeta,
} from "./page-meta";
import type { OfferSurface } from "./pass/offer";
import { getPostHog, reportError, startPostHog, withPostHog } from "./posthog";

/**
 * Two sinks, one taxonomy.
 *
 * PostHog is the product-analytics system of record: it is started in
 * `entry.client.tsx` alongside the page (never blocking it; calls made before
 * it arrives are queued by `withPostHog`) and handles pageviews, autocapture,
 * replay, heatmaps and exceptions on its own. Everything below adds the
 * *semantic* events autocapture can't infer — was the answer right, did the
 * lesson finish, did the learner hit a locked node.
 *
 * Google Analytics 4 gets the same events through `ga.ts`, with two
 * differences: where GA4 has a recommended event for the same thing
 * (`level_start`, `share`) it gets that name, so its built-in reports work,
 * and the few very high-volume events stay in PostHog only. GA page views
 * are sent by the `<head>` script (the landing page) and {@link usePageviews}
 * (every navigation after it). GA only measures driverush.ke; see `ga.ts`.
 *
 * Custom events go through {@link analytics} — a typed dispatch object so
 * call sites can't typo event names or invent ad-hoc params.
 */

/** Make sure PostHog is loading. Safe to call repeatedly. */
export async function initAnalytics() {
  // Normally already started in `entry.client.tsx`.
  await startPostHog();
}

export { getPostHog, reportError, withPostHog };

/**
 * The page being shown, labelled for GA: its cleaned path, content group and
 * route template. Works on the server, which is how the landing page view in
 * `<head>` gets its labels.
 */
export function useGaPage(): GaLanding {
  const location = useLocation();
  const matches = useMatches();
  const leaf = matches[matches.length - 1]?.id;
  return {
    path: cleanPath(location.pathname, location.search),
    ...pageMeta(leaf, location.pathname),
  };
}

/** The last page sent to GA, as a full cleaned URL: the next one's referrer. */
let lastPage: { pathname: string; url: string } | undefined;

/**
 * Sends a GA `page_view` for every in-app navigation to a new path. The
 * landing page is already sent by the `<head>` script, so the first run only
 * records it. A change of query alone (the next level inside the game) is
 * not a new page: level events cover it. Call once, from the root `Layout`,
 * so the error page is counted too.
 */
export function usePageviews() {
  const location = useLocation();
  const page = useGaPage();
  // A layout effect, so the page view is sent before any effect in the new
  // page runs: an event a page sends as it opens (`level_start`) is then
  // reported against that page, not the one before it. By now React has
  // already put the new page's <title> in place.
  React.useLayoutEffect(() => {
    const url = window.location.origin + page.path;
    const previous = lastPage;
    lastPage = { pathname: location.pathname, url };
    if (!previous || previous.pathname === location.pathname) return;
    if (INTERNAL_PATH_RE.test(location.pathname)) return;
    gaPageView({
      page_location: url,
      page_referrer: previous.url,
      page_title: document.title,
      content_group: page.content_group,
      page_template: page.page_template,
    });
    if (page.content_group === NOT_FOUND_GROUP) {
      gaEvent("page_not_found", { missing_path: location.pathname });
    }
  }, [location.pathname, page]);
}

/**
 * What GA gets for an event: `false` keeps it in PostHog only, an object
 * sends it under GA4's recommended name and parameters instead.
 */
type GaMapping = false | { name: string; params: Record<string, unknown> };

function emit(name: string, params?: Record<string, unknown>, ga?: GaMapping) {
  // In DEV, mirror the event to the console so we can verify dispatch
  // without digging through the network tab.
  if (import.meta.env.DEV) {
    console.log(`[analytics] ${name}`, params ?? {});
  }
  // PostHog loads alongside the page: an event before it arrives waits and
  // is sent with the time it happened.
  const at = new Date();
  withPostHog((posthog) => posthog.capture(name, params, { timestamp: at }));
  if (ga === false) return;
  if (ga) gaEvent(ga.name, ga.params);
  else gaEvent(name, params);
}

type RunStarted = {
  signsTotal: number;
  categories: readonly string[];
  scope: string;
};

function startedProps(args: RunStarted) {
  return {
    signs_total: args.signsTotal,
    categories: args.categories.length ? args.categories.join(",") : "all",
    scope: args.scope,
  };
}

type RunCompleted = {
  signsTotal: number;
  scope: string;
  /** Only known when the learner graded themselves. */
  graded?: { knewFirstTry: number; missCount: number };
};

function completedProps(args: RunCompleted) {
  return {
    signs_total: args.signsTotal,
    scope: args.scope,
    self_graded: args.graded != null,
    ...(args.graded
      ? {
          knew_first_try: args.graded.knewFirstTry,
          miss_count: args.graded.missCount,
        }
      : {}),
  };
}

type Level = {
  level: string;
  number: number;
  kind: "warmup" | "slides" | "lanes" | "watch" | "lesson" | "drive";
  unit: string;
};

/** GA4's `level_start` / `level_end` parameters for a course level. */
function gaLevel(args: Level) {
  return {
    level_name: args.level,
    level_number: args.number,
    level_kind: args.kind,
    unit: args.unit,
  };
}

/**
 * Typed event dispatcher. One method per event we care about; the keys are
 * the only names that should ever land in reports. If you need a new
 * event, add a method here rather than calling `emit` directly — it keeps
 * the report taxonomy stable and surfaces the full event list in one place.
 */
export const analytics = {
  // ----- top of funnel -----
  // The homepage sign check. Started → answered → completed → trainer is one
  // activation funnel; going straight to a trainer is the other.

  /** A sign question appeared in the homepage check. */
  signChallengeStarted: (args: { sign_id: string; category: string }) =>
    // One per question shown: PostHog only, the answers say more in GA.
    emit("sign_challenge_started", args, false),

  /** Visitor answered a homepage sign question. */
  signChallengeAnswered: (args: {
    sign_id: string;
    category: string;
    correct: boolean;
    /** 1-based index within this page visit — measures how many they play. */
    question_index: number;
  }) => emit("sign_challenge_answered", args),

  // ----- sign trainers -----

  /** Pelican chart run kicked off. */
  pelicanStarted: (args: RunStarted) =>
    emit("pelican_started", startedProps(args)),

  /** Pelican chart run finished. Hands-free runs have no grades to report. */
  pelicanCompleted: (args: RunCompleted) =>
    emit("pelican_completed", completedProps(args)),

  /** 3D signs run kicked off. */
  signs3dStarted: (args: RunStarted) =>
    emit("signs3d_started", startedProps(args)),

  /** 3D signs run finished. Hands-free runs have no grades to report. */
  signs3dCompleted: (args: RunCompleted) =>
    emit("signs3d_completed", completedProps(args)),

  /**
   * A move to another page failed because the phone lost its connection on
   * the way; the learner is shown "No connection" and "Try again". Counted
   * here, not as an `$exception`: nothing is broken. PostHog only.
   */
  navigationOffline: (args: { path: string }) =>
    emit("navigation_offline", args, false),

  /**
   * The 3D sign trainer could not show something, even after asking twice.
   * `model`: one sign's model (the learner is offered "Try again").
   * `logo`: the Pelican sticker's picture (the sign shows without it).
   * `download`: the trainer's own code (the learner is offered "Try again").
   */
  signs3dLoadFailed: (args: {
    reason: "model" | "logo" | "download";
    model?: string;
  }) => emit("signs3d_load_failed", args),

  /**
   * One "Knew it" or "Missed it" tap. Higher volume than the rest of this file,
   * and deliberately so: it's the only way to see which signs people actually
   * get wrong. PostHog only: in GA it would bury every other event.
   */
  signGraded: (args: {
    trainer: "pelican" | "3d";
    sign_code: string;
    category: string;
    result: "knew" | "missed";
    box_before: number;
    box_after: number;
    first_try: boolean;
    scope: string;
    /** On a miss: whether the tip was the sign's own guide or its class rule. */
    miss_tip?: "guide" | "class_rule";
  }) => emit("sign_graded", args, false),

  // ----- theory drill -----

  /** A theory drill run kicked off (`/theory/drill`). */
  drillStarted: (args: {
    questions: number;
    topics: readonly string[];
    scope: string;
  }) =>
    emit("drill_started", {
      questions: args.questions,
      topics: args.topics.length ? args.topics.join(",") : "all",
      scope: args.scope,
    }),

  /** A theory drill run finished: every question in it known. */
  drillCompleted: (args: {
    questions: number;
    knew_first_try: number;
    miss_count: number;
    scope: string;
  }) => emit("drill_completed", args),

  /**
   * One "Knew it" or "Missed it" in the theory drill: which questions people
   * get wrong. PostHog only, as `sign_graded`.
   */
  drillGraded: (args: {
    question: string;
    topic: string;
    result: "knew" | "missed";
    box_before: number;
    box_after: number;
    first_try: boolean;
  }) => emit("drill_graded", args, false),

  // ----- Model Town Board -----

  /**
   * A board round kicked off. A `round` with no tasks asked for is the mock
   * test (`mock: true`); a `drill` is one task or a chosen few.
   */
  boardStarted: (args: {
    challenges: number;
    scope: "round" | "drill";
    mock: boolean;
  }) => emit("board_started", args),

  /** The referee called a mistake. Shows which rules trip people up. PostHog only. */
  boardFaulted: (args: {
    challenge_id: string;
    rule: string;
    /**
     * Small mistakes cost a star; serious ones end the attempt. "route" is
     * leaving the task's route with no rule broken: the drive goes on, but it
     * cannot pass.
     */
    severity: "small" | "serious" | "route";
    /** 1 for the first fault on this challenge, and so on. */
    fault_number: number;
  }) => emit("board_faulted", args, false),

  /** A challenge was passed, cleanly or after faults. */
  boardChallengePassed: (args: {
    challenge_id: string;
    clean: boolean;
    faults: number;
    stars: number;
    seconds: number;
    /** Which attempt at the task it was passed on, from 1. */
    tries: number;
    /** Out of 1,000, from the mistakes and the time against par. */
    score: number;
    score_version: number;
    par_seconds: number;
    /** The score is the learner's best yet on this task. */
    best: boolean;
  }) =>
    emit("board_challenge_passed", args, {
      name: "post_score",
      params: { ...args, level_name: args.challenge_id },
    }),

  /** The learner stopped in the box after leaving the route: not a pass. */
  boardChallengeMissed: (args: {
    challenge_id: string;
    /** How the car left the route. */
    rule: string;
    tries: number;
    seconds: number;
    score: number;
    score_version: number;
  }) => emit("board_challenge_missed", args),

  /**
   * The learner opened a locked level after the "Skip ahead?" ask, from the
   * levels list or the arrows in the game. `next_level` is where Continue
   * would have taken them.
   */
  boardSkipAhead: (args: {
    to_level: string;
    next_level: string;
    surface: "levels_page" | "levels_sheet";
  }) => emit("board_skip_ahead", args),

  /** The learner left a round before the end. Shows where people give up. */
  boardAbandoned: (args: {
    challenge_id: string;
    /** What was on screen: driving, the examiner's card, the replay. */
    phase: string;
    /** The task's place in the round, from 1, and the round's length. */
    task: number;
    of: number;
    tries: number;
    /** False when they left without ever pushing the joystick. */
    moved: boolean;
    /** The car had left the task's route, so the attempt could not pass. */
    off_route: boolean;
  }) => emit("board_abandoned", args),

  /**
   * A board round finished. For the mock test, `best_before` is the most
   * clean tasks in an earlier mock (0 for the first) and `new_best` says this
   * one beat it.
   */
  boardCompleted: (args: {
    challenges: number;
    clean: number;
    fault_count: number;
    scope: "round" | "drill";
    mock: boolean;
    best_before?: number;
    new_best?: boolean;
  }) => emit("board_completed", args),

  /**
   * The board is drawn and on screen: `ms` from the viewer opening, so it
   * covers the scene download, the car models and the first paint. Shows
   * how long a learner on a cheap phone waits. PostHog only.
   */
  boardLoaded: (args: {
    ms: number;
    tier: "low" | "high";
    start_rung: number;
    weak_gpu: boolean;
  }) => emit("board_loaded", args, false),

  /**
   * The board could not be shown as it should. `no_webgl`: this browser can't
   * draw it at all. `download`: the scene failed to download. `models`: the
   * car models failed, so the plain built car is used.
   */
  boardLoadFailed: (args: {
    reason: "no_webgl" | "download" | "models";
    tier?: "low" | "high";
  }) => emit("board_load_failed", args),

  /**
   * A lesson's 3D scene is drawn and on screen: `ms` from the block asking
   * for it, so it covers code, files, shader compiling and the first frame.
   * `first`: the lesson's first scene (the canvas was made for it); later
   * scenes reuse the lesson's one canvas. PostHog only.
   */
  sceneLoaded: (args: {
    ms: number;
    tier: "low" | "high";
    rung: number;
    first: boolean;
    retried: boolean;
  }) => emit("scene_loaded", args, false),

  /**
   * A lesson's 3D scene could not be shown, so its still picture was.
   * `timeout`: its files stopped arriving for 20 s. `error`: a file or its
   * code failed even after asking again (`url` when a file). `context_lost`:
   * the phone took the drawing surface back. `no_webgl`: this browser can't
   * draw 3D (or saves data). PostHog only.
   */
  sceneLoadFailed: (args: {
    reason: "timeout" | "error" | "context_lost" | "no_webgl";
    tier?: "low" | "high";
    url?: string;
  }) => emit("scene_load_failed", args, false),

  /**
   * How smoothly 3D drew while it played, sent once when it stops: frames
   * a second (the median and the worst tenth) and where the picture's ladder
   * started and ended. `surface`: a lesson scene or a board drive. PostHog
   * only.
   */
  framesMeasured: (args: {
    surface: "scene" | "board";
    tier: "low" | "high";
    fps_p50: number;
    fps_p10: number;
    rung_start: number;
    rung_end: number;
    seconds: number;
  }) => emit("frames_measured", args, false),

  /** A slow phone gave up some picture quality, one rung down. PostHog only. */
  boardQualityDropped: (args: {
    tier: "low" | "high";
    from: number;
    to: number;
  }) => emit("board_quality_dropped", args, false),

  /** A fast device took back some picture quality, one rung up. PostHog only. */
  boardQualityClimbed: (args: {
    tier: "low" | "high";
    from: number;
    to: number;
  }) => emit("board_quality_climbed", args, false),

  /** A board setting was changed in the settings sheet. PostHog only. */
  boardSettingChanged: (args: { setting: string; value: string }) =>
    emit("board_setting_changed", args, false),

  /** Learn mode opened on the board. */
  boardLearnOpened: () => emit("board_learn_opened", {}),

  /** Free drive was opened: the board with no task, every rule still judged. */
  boardFreeDriveStarted: (args: { surface: string }) =>
    emit("board_free_drive_started", args),

  /**
   * A free drive was left. How long it went on, how far the car went, and
   * which rules were broken (unique ids, comma-joined), to see what learners
   * get wrong when nobody tells them where to go.
   */
  boardFreeDriveEnded: (args: {
    seconds: number;
    metres: number;
    rules_broken: number;
    set_backs: number;
    rules: string;
    moved: boolean;
  }) => emit("board_free_drive_ended", args),

  /** A lesson's route was played back, or a board feature looked at. */
  boardLessonViewed: (args: {
    kind: "lane" | "feature" | "route" | "parking";
    lesson_id: string;
    /** Which of the lesson's correct ways was played, where it has more than one. */
    way?: number;
    ways?: number;
    way_kind?: "answer" | "also" | "longer" | "wrong_parking";
  }) => emit("board_lesson_viewed", args),

  /**
   * The landing page's theory question was answered (a first visit, with
   * theory on): the first block of lesson 1, third on the page after the
   * board and the signs. `ms` is how long after the question was drawn.
   */
  homeDemoAnswered: (args: { choice: "roll" | "stop"; ms: number }) =>
    emit("home_demo_answered", args),

  /**
   * One of the landing page's buttons was pressed. `cta` is what it does
   * (`start_board`: the page's one button, into level 1), `surface` where
   * on the page it is (`theory`: the theory question's own button),
   * `answered` whether the theory question had been answered by then.
   */
  homeCtaClicked: (args: {
    cta: "start_board" | "start_lesson" | "keep_going" | "sign_in";
    surface: "hero" | "closing" | "sticky" | "theory";
    answered: boolean;
  }) => emit("home_cta_clicked", args),

  /**
   * A way to the pass was taken: `level_done` the offer at the end of the
   * last free level, `wall` a locked level's card, `home` the landing
   * page's price section. `signed_in` whether the learner already was.
   */
  passOfferClicked: (args: {
    surface: "level_done" | "wall" | "lesson_wall" | "home" | "learn";
    signed_in: boolean;
  }) => emit("pass_offer_clicked", args),

  /**
   * A pass offer was shown (owner, 2026-12-03; PostHog only): `surface` is
   * where (`board_wall`, `lesson_wall`, `signs_limit`: a wall met;
   * `level_done`, `chapter_done`, `streak`: an offer card after value, at
   * most one a session). `school` when the offer was a school's invite.
   */
  offerShown: (args: {
    surface: OfferSurface;
    signed_in: boolean;
    school?: boolean;
  }) => emit("offer_shown", args, false),

  /** The same offer's button was pressed (PostHog only). */
  offerClicked: (args: {
    surface: OfferSurface;
    signed_in: boolean;
    school?: boolean;
  }) => emit("offer_clicked", args, false),

  /**
   * A theory lesson was begun: a new attempt, not a return to one. `from`
   * is `home` when the attempt began with the home page's opening question.
   */
  theoryLessonStarted: (args: {
    lesson: string;
    from: "lesson" | "home" | "again" | "redo";
  }) => emit("theory_lesson_started", args),

  /** A finished lesson opened to revise (step through, answers shown). */
  theoryLessonRevised: (args: { lesson: string }) =>
    emit("theory_lesson_revised", args),

  /**
   * The end card's way to the sign trainer was taken (`drill-card.tsx`):
   * `from` is the lesson, or `road-test:<chapter>`; `to` the trainer link.
   */
  theoryDrillOpened: (args: { from: string; to: string }) =>
    emit("theory_drill_opened", args),

  /**
   * A promotion was shown (owner, 2026-12-03): once per place per view, for
   * the advertiser's numbers. `place` is the slot (`billboard`,
   * `lesson_card`, ...) or `car` for an exclusive livery.
   */
  promoShown: (args: { promo: string; place: string; lesson?: string }) =>
    emit("promo_shown", args),

  /**
   * A board lesson (owner, 2026-12-04: the board taught in the lesson
   * player) was begun, revised or finished: as theory's, by lesson id.
   */
  boardLessonStarted: (args: {
    lesson: string;
    from: "lesson" | "again" | "redo";
  }) => emit("board_lesson_started", args),
  boardLessonRevised: (args: { lesson: string }) =>
    emit("board_lesson_revised", args),
  boardLessonCompleted: (args: {
    lesson: string;
    stars: number;
    score: number;
    seconds: number;
  }) => emit("board_lesson_completed", args),

  /** A theory lesson was finished. `stars` is 1 to 3, `score` 0 to 100. */
  theoryLessonCompleted: (args: {
    lesson: string;
    stars: number;
    score: number;
    seconds: number;
  }) => emit("theory_lesson_completed", args),

  /** A chapter's road test was finished, passed or not. */
  theoryRoadTestFinished: (args: {
    chapter: string;
    passed: boolean;
    first_pass: boolean;
    right: number;
    total: number;
  }) => emit("theory_road_test_finished", args),

  /** A course's tile on the home page was opened. */
  homeCourseClicked: (args: {
    course: "theory" | "board" | "signs";
    /** Whether this learner has begun it. */
    started: boolean;
    surface: "first_visit" | "returning";
  }) => emit("home_course_clicked", args),

  /** A tab in the phone's bottom bar was tapped. Shows how people move about. */
  navTabClicked: (args: { tab: string; from: string }) =>
    emit("nav_tab_clicked", args),

  /** A level of the board course was opened, from the list or from Continue. */
  boardLevelStarted: (args: {
    level: string;
    number: number;
    kind: "warmup" | "slides" | "lanes" | "watch" | "lesson" | "drive";
    unit: string;
  }) =>
    emit("board_level_started", args, {
      name: "level_start",
      params: gaLevel(args),
    }),

  /** A level was finished: read or watched for the first time, or passed. */
  boardLevelCompleted: (args: {
    level: string;
    number: number;
    kind: "warmup" | "slides" | "lanes" | "watch" | "lesson" | "drive";
    unit: string;
  }) =>
    emit("board_level_completed", args, {
      name: "level_end",
      params: { ...gaLevel(args), success: true },
    }),

  /**
   * "Find it on the board", at the end of a level's cards, was answered: a
   * pin on the table or its letter in the panel. `tries` counts this one, so
   * a first-time right answer is 1. PostHog only.
   */
  boardFindAnswered: (args: {
    level: string;
    number: number;
    correct: boolean;
    via: "pin" | "letter";
    tries: number;
  }) => emit("board_find_answered", args, false),

  /** A hint was used on a driving task. */
  boardHintUsed: (args: {
    challenge_id: string;
    kind: "next_step" | "show_me" | "after_fault";
  }) => emit("board_hint_used", args),

  /**
   * The first push of the stick on the first drive. `ms` is from the stick
   * coming alive (after the opening turn round the car) to that push;
   * `nudged` says the stick had started showing how to push it. PostHog only.
   */
  boardFirstMove: (args: {
    challenge_id: string;
    ms: number;
    input: "touch" | "keys";
    nudged: boolean;
  }) => emit("board_first_move", args, false),

  // ----- driving-school sponsors (see ~/lib/board/school-catalog) -----

  /**
   * A sponsoring school was on screen in one place, once per place per
   * visit. What schools are shown when we sell to them. PostHog only.
   */
  sponsorShown: (args: { school: string; place: string }) =>
    emit("sponsor_shown", args, false),

  /** Learner tapped through to a sponsoring school. */
  sponsorLinkClicked: (args: { school: string; place: string }) =>
    emit("sponsor_link_clicked", args),

  /** Outbound click to a credited source site. */
  partnerClicked: (args: { name: string; url: string }) =>
    emit("partner_clicked", {
      partner_name: args.name,
      partner_url: args.url,
    }),

  /**
   * Learner tapped a contact channel in the footer. Small numbers by design;
   * it's a direct-intent signal, so worth its own event rather than digging
   * it out of autocaptured link clicks.
   */
  contactClicked: (args: {
    channel: "phone" | "email" | "whatsapp";
    location: string;
  }) =>
    emit("contact_clicked", args, {
      name: "generate_lead",
      params: { method: args.channel, location: args.location },
    }),

  // ----- sharing -----
  // opened → completed measures how many people who reach for share actually
  // send something; `share_landing_viewed` closes the loop on the other side.

  /** Share affordance tapped (before any channel is chosen). */
  shareOpened: (args: { kind: string; surface: string }) =>
    emit("share_opened", args),

  /**
   * A proud moment was offered for sharing (`proud-share.tsx`): a unit or the
   * course finished, a run of days, a passed test. Once per moment. PostHog only.
   */
  proudShareShown: (args: { moment: string; n: number }) =>
    emit("proud_share_shown", args, false),

  /** A share was actually dispatched to a channel. */
  shareCompleted: (args: { kind: string; channel: string }) =>
    emit("share_completed", args, {
      name: "share",
      params: { method: args.channel, content_type: args.kind },
    }),

  /**
   * Someone opened a shared link. `valid: false` means the payload was junk.
   * A valid one also marks this browser, once and for good, with the kind of
   * share that brought it (`arrived_via_share`, a super property: no person
   * profile), so everything they do later can be tied back to the share.
   */
  shareLandingViewed: (args: { kind: string; valid: boolean }) => {
    if (args.valid) {
      withPostHog((posthog) =>
        posthog.register_once({ arrived_via_share: args.kind }),
      );
    }
    emit("share_landing_viewed", args);
  },

  // ----- learner invites (owner, 2026-12-03; docs/invites.md) -----
  // shared → opened → claimed → a friend's pass is the invite funnel; the
  // reward itself is in the database (referral_rewards).

  /**
   * The learner sent their invite link: `channel` is `copy`, `whatsapp` or
   * `native` (the phone's share sheet); `surface` where they did it.
   */
  inviteShared: (args: {
    channel: "copy" | "whatsapp" | "native";
    surface: string;
  }) =>
    emit("invite_shared", args, {
      name: "share",
      params: { method: args.channel, content_type: "invite" },
    }),

  /**
   * Someone arrived through a friend's invite link (`/i/:code`). Also marks
   * this browser, once and for good (`arrived_via_invite`, a super
   * property), so what they do next can be tied back to the invite.
   */
  inviteOpened: () => {
    withPostHog((posthog) =>
      posthog.register_once({ arrived_via_invite: true }),
    );
    emit("invite_opened", {});
  },

  // ----- accounts (owner, 2026-12-04: accounts are required) -----

  /** The sign-up form was sent (the code email goes next). */
  signUpSubmitted: (args: { next: string }) => emit("sign_up_submitted", args),

  /** /welcome was sent: a name, a username and public or private. */
  onboardingSubmitted: (args: { is_private: boolean }) =>
    emit("onboarding_submitted", args),

  /**
   * A new account finished /welcome: sent once, on the page after it, from
   * the cookie the welcome action sets (`sign-up-beacon.ts`), so a refused
   * username is never counted. GA4's `sign_up`, a key event.
   */
  signUpCompleted: (args: { method: "google" | "email" }) =>
    emit("sign_up_completed", args, { name: "sign_up", params: args }),

  // ----- money (GA4's ecommerce names, so its revenue reports work) -----

  /**
   * A pay button on /pass was pressed, just before Paystack's page.
   * `value` the amount asked, in shillings.
   */
  checkoutStarted: (args: { plan: string; value: number }) =>
    emit("checkout_started", args, {
      name: "begin_checkout",
      params: { currency: "KES", value: args.value, plan: args.plan },
    }),

  /**
   * A payment Paystack confirmed, on /pass/done. Its reference is GA's
   * `transaction_id`, so a reload of the page is never counted twice.
   * GA4's `purchase`, a key event.
   */
  purchased: (args: { reference: string; value: number }) =>
    emit("pass_purchased", args, {
      name: "purchase",
      params: {
        currency: "KES",
        value: args.value,
        transaction_id: args.reference,
      },
    }),

  /**
   * One of `/start`'s two buttons (the ads' landing page): `pass` the main
   * one into sign-up and the pass, `free_levels` the quiet one into the
   * free board. `offer` whether a price offer was showing.
   */
  startCtaClicked: (args: { cta: "pass" | "free_levels"; offer: boolean }) =>
    emit("start_cta_clicked", args),

  /**
   * A new account asked to be recorded as invited (PostHog only):
   * `claimed`, or `refused` with the database's `reason` (an old account,
   * their own link, already invited, a wrong code).
   */
  referralClaimed: (args: { status: "claimed" | "refused"; reason?: string }) =>
    emit("referral_claimed", args, false),

  // ----- the NTSA test itself -----
  // The card on the course page asks when the test is and, once that day has
  // passed, how it went. The result is the number that says DriveRush works.

  /** The learner gave their test date, or said it isn't booked yet. */
  testDateSet: (args: {
    booked: boolean;
    /** Days from today to the test; left out when not booked. */
    days_until?: number;
    /** Where it was asked. */
    surface: "course_page" | "level_done";
  }) => emit("test_date_set", args),

  /** The test card asked its question. PostHog only. */
  testCardShown: (args: {
    stage: "date" | "result";
    surface: "course_page" | "level_done";
  }) => emit("test_card_shown", args, false),

  /** A daily practice reminder was added to the learner's own calendar. */
  testReminderAdded: (args: {
    calendar: "google" | "ics";
    days_until: number;
  }) => emit("test_reminder_added", args),

  // ----- today's drive (one task a day, the same for everyone) -----

  /** A "Today's drive" row or link was tapped. */
  dailyDriveOpened: (args: {
    challenge_id: string;
    surface: "home" | "course_page" | "level_done" | "level_passed";
    /** It had already been passed today. */
    done_today: boolean;
  }) => emit("daily_drive_opened", args),

  /** The game opened on today's drive. */
  dailyDriveStarted: (args: { challenge_id: string }) =>
    emit("daily_drive_started", args),

  /** Today's drive was passed. `streak_days` counts today. */
  dailyDrivePassed: (args: {
    challenge_id: string;
    clean: boolean;
    stars: number;
    tries: number;
    streak_days: number;
  }) => emit("daily_drive_passed", args),

  /** The learner said how their NTSA test went. */
  testResultReported: (args: {
    result: "passed" | "failed" | "not_yet";
    days_after_test: number;
    levels_done: number;
    readiness: number;
    mock_best_clean: number;
  }) => emit("test_result_reported", args),

  /** "Not now" on the test card. PostHog only. */
  testCardDismissed: (args: { stage: "date" | "result" }) =>
    emit("test_card_dismissed", args, false),

  // ----- installing the app -----
  // shown → answered → installed. On iPhone there is no prompt to answer, so
  // only `shown` and a `closed` answer are ever seen there.

  /** The "add to home screen" card appeared. */
  installPromptShown: (args: { platform: "prompt" | "ios"; surface: string }) =>
    emit("install_prompt_shown", args),

  /** The learner answered it: the browser's own prompt, or Not now. */
  installPromptAnswered: (args: {
    platform: "prompt" | "ios";
    surface: string;
    outcome: "accepted" | "dismissed" | "closed";
  }) => emit("install_prompt_answered", args),

  /** The browser reports the app was installed, from our card or its menu. */
  appInstalled: () => emit("app_installed", {}),

  // ----- streaks and nudges (owner, 2026-12-12) -----

  /** The streak sheet opened: from the top bar's chip or a streak spot. PostHog only. */
  streakSheetOpened: (args: {
    surface: "chip" | "theory_today" | "board_levels";
    days: number;
    practised_today: boolean;
    freezes: number;
  }) => emit("streak_sheet_opened", args, false),

  /**
   * A nudge's button was followed (`?nudge=<kind>&ch=<email|push>` on a
   * `/go` link, `notify_nudges`): what each kind brings back.
   */
  nudgeOpened: (args: { kind: string; channel: string; path: string }) =>
    emit("nudge_opened", args, false),

  /**
   * The push opt-in (2026-12-12, `PushOptIn`): shown, and what the learner
   * did (allowed, blocked in the browser's prompt, not now, failed).
   */
  pushOptIn: (args: {
    surface: "home" | "leaderboard" | "streak_sheet" | "settings";
    outcome:
      "shown" | "allowed" | "blocked" | "not_now" | "failed" | "turned_off";
    state: string;
  }) => emit("push_opt_in", args, false),
};
