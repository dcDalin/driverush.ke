import "./app.css";
import "./motion.css";
import "./pwa.css";
// Catches the browser's install prompt from the first load.
import "~/lib/install";

import headlineFont from "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2?url";
import interFont from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import { Toaster } from "@workspace/ui/components/ui/sonner";
import * as React from "react";
import { ViewTransition } from "react";
import { preload } from "react-dom";
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  UNSAFE_FrameworkContext,
  useMatches,
  useRouteLoaderData,
} from "react-router";
import { HoneypotProvider } from "remix-utils/honeypot/react";

import { EntitlementLivery } from "~/components/account/entitlement-livery";
import { ProgressSync } from "~/components/account/progress-sync";
import {
  InviteWelcome,
  ReferralClaim,
} from "~/components/account/referral-claim";
import { NavigationProgressBar } from "~/components/brand/navigation-progress-bar";
import { RouteError } from "~/components/brand/route-error";
import { SiteFrame } from "~/components/brand/site-frame";
import { AdConsentBar } from "~/components/consent/ad-consent-bar";
import { useFirstTouch } from "~/lib/acquisition";
import { usePixelPageviews } from "~/lib/ad-pixels";
import { useGaPage, usePageviews } from "~/lib/analytics";
import { useAnalyticsIdentity } from "~/lib/analytics-identity";
import { signedInHomeScript } from "~/lib/auth/signed-in-script";
import {
  primeCatalog,
  type Sponsor,
  useCatalogRefresh,
} from "~/lib/board/school-catalog";
import { readBoardSchools } from "~/lib/board/school-catalog.server";
import { listsReadAt } from "~/lib/build-read.server";
import { clientEnv, clientEnvScript } from "~/lib/env/client";
import { honeypot } from "~/lib/forms/honeypot.server";
import { useFlashToasts } from "~/lib/forms/use-flash-toasts";
import { useFreshBuild } from "~/lib/fresh-build";
import { gaHeadScript } from "~/lib/ga";
import { PUBLIC_PAGE_CACHE } from "~/lib/http-cache";
import { useNudgeOpened } from "~/lib/nudges/use-nudge-opened";
import { loadPassPrices } from "~/lib/pass/pass-prices.server";
import { readActivePromos } from "~/lib/promos/catalog.server";
import { primePromos, usePromosRefresh } from "~/lib/promos/store";
import type { Promo } from "~/lib/promos/types";
import { formBodies } from "~/lib/server/form-bodies.server";
import { privateAnswers } from "~/lib/server/private-answers.server";
import { sameOriginPosts } from "~/lib/server/same-origin.server";
import { securityHeaders } from "~/lib/server/security-headers.server";
import { serverTiming } from "~/lib/server/server-timing.server";
import { sessionCookieMove } from "~/lib/server/session-cookies.server";
import { useSignUpBeacon } from "~/lib/sign-up-beacon";
import { SIGNS_INIT_SCRIPT } from "~/lib/signs-hint";
import { absUrl, appMeta, SITE } from "~/lib/site";
import {
  THEME_COLOR_SCRIPT,
  THEME_INIT_SCRIPT,
  useThemeColorSync,
  useThemeSync,
} from "~/lib/theme";
import { frameKey } from "~/lib/ui/frame-key";
import { useLearnerAnalytics } from "~/lib/use-learner-analytics";

import type { Route } from "./+types/root";

/**
 * The two bars drawn in the first paint, hidden before it when they have
 * nothing to say: the offer banner for a visitor who closed it this visit
 * or holds a pass (`offer-banner.tsx` keeps the flags), the ad consent bar
 * once the device has answered (`ad-consent-bar.tsx`).
 */
/**
 * Zod parses without compiling (`jitless`), set before any module makes a
 * schema: its check for whether it may compile (`Function("")`) is refused
 * by the site's CSP (no 'unsafe-eval'), so every page logged a CSP report
 * and Lighthouse marked best practices down.
 */
const ZOD_SCRIPT = `globalThis.__zod_globalConfig={jitless:true};`;

const BARS_INIT_SCRIPT = `try{var d=document.documentElement.dataset;if(sessionStorage.getItem("dr:offer-bar-closed")!==null||localStorage.getItem("dr:has-pass")==="1")d.offerHidden="";if(localStorage.getItem("dr:ad-consent")!==null)d.adAnswered=""}catch(e){}`;

const BOARD_INIT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem("driverush:board")||"{}").state;if(s&&((s.learned&&s.learned.length)||(s.bestStars&&Object.keys(s.bestStars).length)))document.documentElement.dataset.board="started"}catch(e){}`;

/**
 * The same for every visitor, so every public page can be prerendered and
 * cached: the board's schools (a snapshot, refreshed in the browser when old,
 * `useCatalogRefresh`) and the bot trap's fields for server forms (remix-utils
 * honeypot; a build-time timestamp still passes its check). What is about one
 * visitor is asked for separately: GA's bot check (`/api/visit`), an action's
 * message (`/api/flash`), the person (the wall's layout, `signed-in.tsx`).
 */
export async function loader() {
  // Primed here too so `meta` functions drawn on the server see the schools.
  const [schools, promos, passPrices] = await Promise.all([
    readBoardSchools(),
    readActivePromos(),
    // The offer banner draws from the first paint (`usePassOffer`), so it
    // never pushes the page down when it arrives.
    loadPassPrices(),
  ]);
  primeCatalog(schools.list);
  primePromos(promos.list);
  return {
    schools: schools.list,
    // The promotions shown now (exclusive liveries, ads): `~/lib/promos/store`.
    promos: promos.list,
    schoolsAt: listsReadAt(schools.ok && promos.ok, Date.now()),
    passPrices,
    honeypotInputProps: await honeypot.getInputProps(),
  };
}

/** Nothing in it changes with a navigation or a form. */
export function shouldRevalidate() {
  return false;
}

/**
 * Public pages are the same for everyone (product pages sit behind the
 * wall, which never lets a cache keep them), so Netlify's CDN may keep a
 * server-rendered one for an hour and
 * serve it stale while it renders the next. Prerendered pages are files and
 * never get here. Pages about one person override this with `privatePage`
 * middleware (`lib/auth/private-page.server.ts`).
 */
export function headers() {
  return { "Cache-Control": PUBLIC_PAGE_CACHE };
}

/**
 * Every request: posts only from this site (CSRF) and only with a body an
 * action can read (a form or JSON, else 400), the security headers on
 * every answer (prerendered files get them from netlify.toml), and no answer
 * about a person kept by a shared cache (`lib/server/`).
 */
export const middleware: Route.MiddlewareFunction[] = [
  serverTiming,
  securityHeaders,
  sessionCookieMove,
  privateAnswers,
  sameOriginPosts,
  formBodies,
];

export const links: Route.LinksFunction = () => [
  // The two fonts the first screen draws (`packages/ui/src/styles/fonts.css`): the text and the
  // headline. The rest arrive as the page uses them.
  {
    rel: "preload",
    href: interFont,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
  {
    rel: "preload",
    href: headlineFont,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
  // Favicons. Explicit links so browsers and crawlers pick the right size
  // instead of guessing from /favicon.ico alone.
  { rel: "icon", href: "/favicon.ico", sizes: "any" },
  // Sharp at any size and any screen density; browsers that read SVG
  // favicons prefer it to the PNGs below. All drawn by `npm run build:brand`.
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  {
    rel: "icon",
    type: "image/png",
    sizes: "32x32",
    href: "/favicon-32x32.png",
  },
  {
    rel: "icon",
    type: "image/png",
    sizes: "16x16",
    href: "/favicon-16x16.png",
  },
  { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/manifest.webmanifest" },
];

/**
 * Site-wide meta defaults. Route-level `meta()` exports merge with these and
 * override by `name` / `property` / `title`. The default OG/Twitter image is
 * the DriveRush lockup; routes with a better card override `og:image`.
 */
export function meta({ error }: Route.MetaArgs) {
  const ogImage = absUrl(SITE.ogImage);
  return [
    ...appMeta(),
    // An error page (a 404 above all) is never indexed, whatever its status.
    { name: "robots", content: error ? "noindex, follow" : "index, follow" },
    { name: "format-detection", content: "telephone=no" },
    { property: "og:site_name", content: SITE.name },
    { property: "og:locale", content: SITE.locale },
    { property: "og:type", content: "website" },
    { property: "og:image", content: ogImage },
    { property: "og:image:width", content: String(SITE.ogImageWidth) },
    { property: "og:image:height", content: String(SITE.ogImageHeight) },
    { property: "og:image:alt", content: SITE.ogImageAlt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: ogImage },
    { name: "twitter:image:alt", content: SITE.ogImageAlt },
  ];
}

/** The worker was asked to refresh in this tab already (`sessionStorage`). */
function askedThisTab(): boolean {
  try {
    if (window.sessionStorage.getItem("dr:sw-refresh")) return true;
    window.sessionStorage.setItem("dr:sw-refresh", "1");
  } catch {
    // Storage blocked: ask every time, as before.
  }
  return false;
}

export function Layout({ children }: { children: React.ReactNode }) {
  // The deployment's public settings: from the server's checked settings on
  // the server, from the page's own `window.ENV` in the browser.
  const env = clientEnv();
  const signedInHome = signedInHomeScript(env.SUPABASE_URL);
  // Track live OS changes / cross-tab choices. The toggle itself lives in the
  // main nav (see <AppBar>) — it used to float over every page, which got in
  // the way of the games on mobile.
  useThemeSync();
  useThemeColorSync();
  // Google Analytics: the landing page is sent from <head> (below), every
  // navigation after it from here. In Layout, not App, so the error page is
  // counted too. The landing labels are kept from the first render: the
  // script has run by then, and its text must not change.
  const gaPage = useGaPage();
  const [gaLanding] = React.useState(gaPage);
  usePageviews();
  // A sign-up /welcome just finished: counted once, here (`sign-up-beacon.ts`).
  useSignUpBeacon();
  // An app left open loads a newer deploy on its next move to another page.
  useFreshBuild();
  // The service worker (`public/sw.js`) keeps opened pages and the board's
  // files for when there is no connection. Not in development, where it would
  // serve stale files.
  React.useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    let checked = Date.now();
    const register = () => {
      navigator.serviceWorker
        .register(swUrl(env.SUPABASE_URL))
        .then((r) => {
          registration = r;
          // After a deploy: the worker saves the theory course's new files
          // if the build changed them (`refresh` in `public/sw.js`; the
          // board's are a signed-in page's "save-private"). Once per tab:
          // each ask is a request to the host (owner, 2026-12-10).
          if (!askedThisTab()) r.active?.postMessage("refresh");
        })
        .catch(() => {
          // No worker only means no offline copy.
        });
    };
    // Opened from the home screen, the app can stay open for days and moves
    // between pages without loading a new document, so the browser seldom
    // asks for a new worker. Ask when it comes back to the front, at most
    // hourly. The worker takes over by itself, and pages are always fetched
    // fresh, so no "new version" notice is needed.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !registration) return;
      if (Date.now() - checked < 60 * 60 * 1000) return;
      checked = Date.now();
      registration.update().catch(() => {});
      registration.active?.postMessage("refresh");
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("load", register);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [env.SUPABASE_URL]);
  return (
    // The theme init script writes `style="color-scheme: …"` on <html> before
    // React hydrates (so light/dark settles without a flash). That edit comes
    // from outside React's tree, so suppress the hydration diff on this node.
    <html lang={SITE.lang} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <PreloadRootStyleSheet />
        {/* The page's settings, before any module reads them. */}
        <script dangerouslySetInnerHTML={{ __html: clientEnvScript(env) }} />
        {/* `viewport-fit=cover` lets the page run under the notch and the
            home bar, so the `env(safe-area-inset-*)` padding on the tab bar,
            the top bar and the game's controls takes effect. */}
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        {/* Settle light/dark before first paint — no flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* The status bar's colour, by the same theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_COLOR_SCRIPT }} />
        {/* Signed in on `/`: on to their own home before anything paints;
            elsewhere `<html data-session>`, so the top bar shows the
            account's skeleton (`~/lib/auth/signed-in-script.ts`). */}
        {signedInHome && (
          <script dangerouslySetInnerHTML={{ __html: signedInHome }} />
        )}
        {/* A learner who has started the board course: marked before first
            paint, so the page opens as theirs (`course-label.css`). */}
        <script dangerouslySetInnerHTML={{ __html: BOARD_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: ZOD_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BARS_INIT_SCRIPT }} />
        {/* The same for the road signs (`~/lib/signs-hint.ts`). */}
        <script dangerouslySetInnerHTML={{ __html: SIGNS_INIT_SCRIPT }} />
        <Meta />
        {/* After <Meta />, so the landing page view has the page's title. */}
        {env.APP_ENV !== "test" && (
          <script
            dangerouslySetInnerHTML={{
              __html: gaHeadScript(gaLanding, env.GA_MEASUREMENT_ID),
            }}
          />
        )}
        <Links />
      </head>
      <body>
        <NavigationProgressBar />
        {children}
        <Toaster />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Asks for the root's stylesheet (every page's) first: a preload React
 * writes near the top of <head>, ahead of the ~100 module preloads it
 * hoists there, which the stylesheet shared the connection with (round-2
 * audit, desktop). Only a preload: the stylesheet itself stays where
 * `<Links />` puts it, after the head's inline scripts, because a script
 * after a stylesheet waits for it, and the page would stop parsing until it
 * arrived (on a slow phone, about 0.9 s later; d884d3f did that).
 */
function PreloadRootStyleSheet() {
  const framework = React.useContext(UNSAFE_FrameworkContext);
  for (const href of framework?.manifest.routes.root?.css ?? []) {
    preload(href, { as: "style" });
  }
  return null;
}

const NO_SCHOOLS: readonly Sponsor[] = [];
const NO_PROMOS: readonly Promo[] = [];

/**
 * The worker's address tells it where school media lives (Supabase Storage),
 * so it can keep schools a phone has seen for offline.
 */
function swUrl(supabase: string) {
  return `/sw.js?media=${encodeURIComponent(new URL(supabase).origin)}`;
}

/**
 * A page change in a hidden tab (or one cut short by the next) aborts its
 * View Transition: the browser rejects a promise (`ready`, `finished`) that
 * React does not catch, "InvalidStateError: Transition was aborted because
 * of invalid state" or an AbortError "Transition was skipped". Nothing is
 * wrong, the page still changes, so it never reaches error tracking. Set up
 * as this module loads, before the page is hydrated, and as a capture
 * listener on the window, which runs ahead of PostHog's own (it stops the
 * event there).
 */
function isAbortedTransition(reason: unknown): boolean {
  if (!reason || typeof reason !== "object") return false;
  const { name, message } = reason as { name?: unknown; message?: unknown };
  return (
    (name === "InvalidStateError" || name === "AbortError") &&
    typeof message === "string" &&
    /transition/i.test(message)
  );
}

if (typeof window !== "undefined") {
  window.addEventListener(
    "unhandledrejection",
    (e) => {
      if (!isAbortedTransition(e.reason)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true },
  );
}

export default function App() {
  // Keeps PostHog person properties (signs mastered) in step with the local
  // progress stores. PostHog itself is started in `entry.client.tsx`,
  // alongside the page.
  useLearnerAnalytics();
  // One PostHog person per account, never an email (owner, 2026-12-04).
  useAnalyticsIdentity();
  // The ad or campaign that first brought this phone, and the ads' pixels
  // once the visitor allows them (owner, 2026-12-06).
  useFirstTouch();
  usePixelPageviews();
  const loaderData = useRouteLoaderData<typeof loader>("root");
  // The board's schools, set before any child renders (server and browser
  // alike), then kept fresh in a page the installed app has kept for long.
  primeCatalog((loaderData?.schools ?? NO_SCHOOLS) as readonly Sponsor[]);
  useCatalogRefresh(loaderData?.schoolsAt ?? null);
  // The promotions shown now, primed the same way (`usePromos()` reads them).
  primePromos((loaderData?.promos ?? NO_PROMOS) as readonly Promo[]);
  usePromosRefresh(loaderData?.schoolsAt ?? null);
  // Show the message an action left (remix-toast) with the house toaster.
  useFlashToasts();
  // A nudge's button followed (`?nudge=&ch=`): counted once, then taken off.
  useNudgeOpened();
  const frame = frameKey(useMatches());
  const shell = (
    <>
      {/* A View Transition per frame (`motion.css`, `frameKey`): moving
          from the site to a dashboard, the game or another school's
          dashboard cross-fades the whole screen. Inside a frame, the frame
          decides: the site's layout fades only its page (`PageTransition`),
          a dashboard swaps its outlet without a fade. The first load isn't
          animated (hydration is not a transition). */}
      <ViewTransition
        key={frame}
        enter="dr-page-in"
        exit="dr-page-out"
        update="none"
        default="none"
      >
        <div>
          <Outlet />
        </div>
      </ViewTransition>
      {/* Saves a signed-in learner's progress. */}
      <ProgressSync />
      {/* "Allow ad measurement?", once a device (owner, 2026-12-06). */}
      <AdConsentBar />
      {/* A friend's invite link: the welcome, then the claim once signed in. */}
      <InviteWelcome />
      <ReferralClaim />
      {/* The board's livery for the learner's school, plan or neither. */}
      <EntitlementLivery />
    </>
  );
  return loaderData?.honeypotInputProps ? (
    <HoneypotProvider {...loaderData.honeypotInputProps}>
      {shell}
    </HoneypotProvider>
  ) : (
    shell
  );
}

/**
 * An address no route knows, or a failure no frame caught: the error page
 * inside the site's chrome, so the way around stays (`RouteError`).
 */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <SiteFrame>
      <RouteError error={error} />
    </SiteFrame>
  );
}
