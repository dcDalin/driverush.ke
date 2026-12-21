/*
 * DriveRush's service worker: the board is ready to drive with no connection
 * from the moment the app is installed, the pages and levels a learner has
 * opened keep working offline, and the board's big files are not downloaded
 * twice.
 *
 * Four rules:
 *  - On install, only a few small files every screen uses (`SHELL`). The
 *    board (its pages and every file the game needs, `precache`) is saved
 *    once someone is signed in ("save-private"): the board is behind the
 *    wall, so a visitor or a crawler would download about 240 files for
 *    nothing (owner, 2026-12-10: the host's plan counts every request). A learner on data saver gets the two pages
 *    only; the game's files then come with its first open.
 *  - The build's own files carry a hash in their name and never change, so
 *    they are served from the cache once fetched. So are our other versioned
 *    files: named by content (`sky-day.<10 hex>.hdr`) or asked for with a
 *    `?v=` that is bumped when they change (`fileRule`).
 *  - Pages and their data are always asked of the network first. The cache is
 *    only the fallback when there is no connection, so a deploy is seen on the
 *    very next visit. A page never opened shows `/offline.html`.
 *  - Other files of ours with no version (pictures, sounds, the road signs'
 *    models) are served from the cache and refreshed in the background, at
 *    most once a day each (`FILE_FRESH_MS`).
 *  - The theory course is saved the first time a learner opens it: every
 *    lesson, the player and the course's pages (`saveTheory`), so any lesson
 *    plays with no connection, opened before or not. Nothing of it is
 *    downloaded for a learner who never opens the course.
 *  - Driving schools' logos and liveries come from Supabase Storage
 *    (school-media). Their paths are named by content and never change, so
 *    once fetched they are served from the cache; a phone keeps every school
 *    it has seen for offline. The school list (`/api/board-schools`) is
 *    served from the cache and refreshed behind.
 *
 * To throw every cache away after a bad release, bump VERSION.
 */
const VERSION = "v5";
const FILES = `dr-files-${VERSION}`;
const PAGES = `dr-pages-${VERSION}`;
const KEEP = [FILES, PAGES];

// <file-rules> Read whole by `app/lib/offline/sw-file-rules.test.ts`.
/** A file Vite built: `/assets/name-HASH.js`. Its content never changes. */
const HASHED = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?)$/;
const STATIC =
  /\.(?:glb|gltf|bin|ktx2|hdr|png|jpe?g|webp|avif|svg|ico|mp3|ogg|wav|woff2?|json|webmanifest)$/;
/** Named by its content (`scripts/build-lesson-world.mjs`): `name.<10 hex>.ext`. */
const CONTENT_NAMED = /^\/assets\/.+\.[0-9a-f]{10}\.[A-Za-z0-9]+$/;

/**
 * How a file of ours is served: "cache-first" when its address changes
 * whenever it does (built, named by content, or a `?v=`), so the saved copy
 * is never stale and nothing is downloaded again; "refresh-behind" for
 * other static files (the saved copy now, a fresh one for next time); null
 * for anything else.
 *
 * @param {URL} url
 * @returns {"cache-first" | "refresh-behind" | null}
 */
function fileRule(url) {
  if (HASHED.test(url.pathname)) return "cache-first";
  if (!STATIC.test(url.pathname)) return null;
  return CONTENT_NAMED.test(url.pathname) || url.searchParams.has("v")
    ? "cache-first"
    : "refresh-behind";
}
// </file-rules>

/**
 * Where school media lives: `<supabase>/storage/v1/object/public/school-media/`.
 * The page registers this worker as `/sw.js?media=<supabase origin>`.
 */
const MEDIA_ORIGIN = new URL(self.location.href).searchParams.get("media");
const MEDIA_PREFIX = MEDIA_ORIGIN
  ? `${MEDIA_ORIGIN.replace(/\/$/, "")}/storage/v1/object/public/school-media/`
  : null;
/** The board's school list: public, the same for everyone. */
const SCHOOL_LIST = "/api/board-schools";

/**
 * The pages saved on install. The first is where the app opens. Behind the
 * sign-in wall (owner, 2026-12-04): saved only for someone signed in (a
 * page that ended at sign-in is never kept), saved again when they sign in
 * (the "save-private" message), and forgotten when they sign out
 * ("clear-private").
 */
const PAGES_TO_SAVE = ["/home", "/model-town-board/play"];
/** Where the wall sends someone: a page that ends here is never kept. */
const WALL = /^\/(sign-in|sign-up|welcome)(\/|$)/;
const OFFLINE = "/offline.html";
/** Small files every screen uses. */
const SHELL = [
  OFFLINE,
  "/manifest.webmanifest",
  "/favicon.svg",
  "/logo.svg",
  "/logo-dark.svg",
];
/**
 * The board's cars (their light copies: a phone draws those, and a full car
 * never seen before gives way to its light copy offline) and their menu
 * pictures, from `packages/board-core/src/cars.ts`, and
 * the classroom's signs chart (`components/board/table/room.tsx`). The
 * board's still (`app/lib/board/poster.ts`) comes in two sizes and the
 * phone picks one, so it is not saved here: it is kept once seen, like any
 * other picture.
 */
const BOARD_FILES = [
  "/assets/board/cars/saloon-lite.glb?v=1",
  "/assets/board/cars/hatchback-lite.glb?v=1",
  "/assets/board/cars/wagon-lite.glb?v=1",
  "/assets/board/cars/pickup-lite.glb?v=1",
  "/assets/board/cars/suv-lite.glb?v=1",
  "/assets/board/cars/van-lite.glb?v=1",
  "/assets/board/cars/lorry-lite.glb?v=1",
  "/assets/board/cars/crossover-lite.glb?v=1",
  "/assets/board/cars/thumbs/saloon.webp?v=7",
  "/assets/board/cars/thumbs/hatchback.webp?v=7",
  "/assets/board/cars/thumbs/wagon.webp?v=7",
  "/assets/board/cars/thumbs/pickup.webp?v=7",
  "/assets/board/cars/thumbs/suv.webp?v=7",
  "/assets/board/cars/thumbs/van.webp?v=7",
  "/assets/board/cars/thumbs/lorry.webp?v=7",
  "/assets/board/cars/thumbs/crossover.webp?v=7",
  "/assets/board/room/signs-chart.webp",
];
/** Every built file the game needs, lazy ones too. Written by `vite.config.ts`. */
const GAME_LIST = "/sw-board.json";
/** Every built file the theory course needs: its pages, player and lessons. */
const THEORY_LIST = "/sw-theory.json";
/**
 * The lesson player's sounds: saved with the course, so a lesson played
 * with no connection still sounds (about 115 KB in all).
 */
const THEORY_SOUNDS = [
  "tap",
  "next",
  "retry",
  "show",
  "correct",
  "wrong",
  "reveal",
  "whoosh",
  "complete",
  "lesson-complete",
].map((name) => `/assets/sounds/${name}.mp3`);
const THEORY_PAGE = "/theory";
/** Where the course's routes are kept, per build (a cache key, not a page). */
const THEORY_ROUTES = "/sw-theory-routes";

/** The built files a page's HTML loads first: its scripts and stylesheets. */
function assetsIn(html) {
  const found = new Set();
  for (const tag of html.match(/<(?:link|script)\b[^>]*>/g) ?? []) {
    const url = /\b(?:href|src)="(\/assets\/[^"]+)"/.exec(tag)?.[1];
    if (!url) continue;
    if (
      tag.startsWith("<script") ||
      /\brel="(?:modulepreload|stylesheet)"/.test(tag)
    ) {
      found.add(url);
    }
  }
  return [...found];
}

async function save(cacheName, url) {
  const response = await fetch(url, { cache: "no-cache" });
  await put(cacheName, new Request(url), response);
  return response;
}

/** On data saver, only the pages: the game's files come with its first open. */
function lite() {
  return self.navigator.connection?.saveData === true;
}

/** The game's file list for this build, or null (a dev build, no network). */
async function fetchGameList() {
  try {
    const response = await fetch(GAME_LIST, { cache: "no-cache" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** The list the saved files came from, kept to see when a deploy changes it. */
async function savedGameList() {
  const hit = await caches.match(GAME_LIST, { cacheName: PAGES });
  return hit ? hit.json().catch(() => null) : null;
}

/** The few small files every screen uses: all a visitor's phone keeps. */
async function saveShell() {
  await Promise.allSettled(SHELL.map((url) => save(FILES, url)));
}

/**
 * The board for offline: its two pages and every file the game needs. Only
 * for someone signed in (the pages are behind the wall), from
 * "save-private" and, after a deploy, `refresh`.
 */
async function precache(gameList) {
  const assets = new Set();

  await Promise.allSettled([
    ...PAGES_TO_SAVE.map(async (url) => {
      const response = await save(PAGES, url);
      if (!response.ok) return;
      for (const asset of assetsIn(await response.clone().text())) {
        assets.add(asset);
      }
    }),
  ]);

  if (gameList) {
    for (const url of gameList) assets.add(url);
    for (const url of BOARD_FILES) assets.add(url);
  }

  // Already saved by an earlier version: hashed files never change.
  const cache = await caches.open(FILES);
  const missing = [];
  for (const url of assets) {
    if (!(await caches.match(url))) missing.push(url);
  }
  // A few at a time, so a cheap phone on a slow line is not swamped.
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.allSettled(
      missing.slice(i, i + 6).map(async (url) => {
        const response = await fetch(url);
        if (response.ok) await cache.put(url, response);
      }),
    );
  }
  if (gameList) {
    const pages = await caches.open(PAGES);
    await pages.put(
      GAME_LIST,
      new Response(JSON.stringify(gameList), {
        headers: { "content-type": "application/json" },
      }),
    );
  }
}

/**
 * The board for offline, kept up to date: saved the first time someone is
 * signed in on this phone and, after a deploy, saved again. `sw.js` itself
 * rarely changes, so the browser does not install it again: the signed-in
 * page asks for this instead ("save-private", `savePrivatePages`). One small
 * file is fetched; only when the game's list differs are the new files saved
 * and the old build's game files thrown away.
 */
async function saveBoard() {
  const old = await savedGameList();
  const fresh = await fetchGameList();
  if (!fresh) return false;
  if (old && JSON.stringify(old) === JSON.stringify(fresh)) return false;
  await precache(fresh);
  if (!old) return true;
  const keep = new Set(fresh);
  const files = await caches.open(FILES);
  for (const url of old) {
    if (!keep.has(url)) await files.delete(url);
  }
  return true;
}

/** A list of built files (`sw-*.json`), or null (a dev build, no network). */
async function fetchList(url) {
  try {
    const response = await fetch(url, { cache: "no-cache" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * A fetch the browser may put behind the page's own (`priority: "low"`). A
 * browser without fetch priority (Safari before 17.2, Firefox before 132)
 * ignores the option: an unknown member of the init is skipped, not an
 * error, so the same call works everywhere.
 */
function lowFetch(url) {
  return fetch(url, { priority: "low" });
}

/**
 * The theory course, saved for offline. The course page asks for this each
 * time it opens (`app/lib/lesson/theory-offline.ts`):
 *
 *  - the files: every lesson's own chunk, the player and the course's
 *    pages' code, the scenes' models, surfaces and skies. Only the ones not
 *    saved yet are fetched, two at a time at low priority;
 *  - the course page itself;
 *  - the routes: what the app asks the server before moving to a page it
 *    has not loaded. Kept per build, so a lesson never opened still opens.
 *
 * Answers the page with how it went, so it can say "saved on this phone".
 * Old builds' lesson files are not thrown away: a saved page of an old build
 * still needs them.
 */
async function saveTheory({ version, paths }) {
  const list = await fetchList(THEORY_LIST);
  if (!list) return false;
  const files = await caches.open(FILES);
  const missing = [];
  for (const url of [...list, ...THEORY_SOUNDS]) {
    if (!(await caches.match(url))) missing.push(url);
  }
  let failed = 0;
  // Two at a time and at low priority: the scene the learner is watching
  // asks for its own files at the same time, and goes first.
  for (let i = 0; i < missing.length; i += 2) {
    const results = await Promise.allSettled(
      missing.slice(i, i + 2).map(async (url) => {
        const response = await lowFetch(url);
        if (!response.ok) throw new Error(String(response.status));
        await files.put(url, response);
      }),
    );
    failed += results.filter((r) => r.status === "rejected").length;
  }
  if (failed > 0) return false;

  const pages = await caches.open(PAGES);
  try {
    await save(PAGES, THEORY_PAGE);
  } catch {
    // Kept from an earlier visit, or saved when it is next opened.
  }
  if (version && Array.isArray(paths) && paths.length > 0) {
    const query = new URLSearchParams({
      paths: paths.slice().sort().join(","),
      version,
    });
    const response = await fetch(`/__manifest?${query}`);
    if (!response.ok || response.status === 204) return false;
    await pages.put(`${THEORY_ROUTES}?version=${version}`, response);
  }
  await pages.put(
    THEORY_LIST,
    new Response(JSON.stringify(list), {
      headers: { "content-type": "application/json" },
    }),
  );
  return true;
}

/**
 * After a deploy: the new build's lessons, for a learner who has the course.
 * Only when the build changed the course's files: saving fetches the course
 * page, which the server renders, and this runs on every page load.
 */
async function refreshTheory() {
  if (lite()) return;
  const saved = await caches.match(THEORY_LIST, { cacheName: PAGES });
  if (!saved) return;
  const fresh = await fetchList(THEORY_LIST);
  if (!fresh) return;
  const old = await saved.json().catch(() => null);
  if (old && JSON.stringify(old) === JSON.stringify(fresh)) return;
  await saveTheory({});
}

/**
 * A page behind the wall, saved unless this account's copy is already here.
 * Every visit to it saves a fresh copy (`networkFirst`) and a deploy that
 * changes the game saves them again (`refresh`), so asking the server for it
 * on every page load (each one a server render) kept nothing newer.
 */
async function saveIfMissing(url) {
  const pages = await caches.open(PAGES);
  if (await pages.match(url, { ignoreVary: true, ignoreSearch: true })) return;
  await save(PAGES, url);
}

/**
 * Signed in: the pages behind the wall and the board for offline (its list
 * is kept in the pages cache, which signing out empties). On data saver,
 * only the two pages.
 */
async function savePrivate() {
  // `precache` saves the two pages fresh with the board's files.
  if (!lite() && (await saveBoard())) return;
  await Promise.allSettled(PAGES_TO_SAVE.map(saveIfMissing));
}

self.addEventListener("message", (event) => {
  // Signed out: the saved pages were the account's own.
  if (event.data === "clear-private") {
    event.waitUntil(caches.delete(PAGES).catch(() => false));
    return;
  }
  // Signed in: the pages behind the wall and the board's files, for this
  // account. Installed on a visitor's first page, before they signed in,
  // the worker kept none of them (`put` never keeps a page that ended at
  // sign-in). Signing out forgets them ("clear-private"), so a kept copy is
  // this account's.
  if (event.data === "save-private") {
    event.waitUntil(savePrivate().catch(() => {}));
    return;
  }
  // After a deploy, for a phone that saved the theory course. The board is
  // kept up to date by "save-private", sent only by a signed-in page.
  if (event.data === "refresh") {
    event.waitUntil(refreshTheory().catch(() => {}));
    return;
  }
  if (event.data?.type === "theory") {
    event.waitUntil(
      (async () => {
        const saved = lite()
          ? false
          : await saveTheory(event.data).catch(() => false);
        event.source?.postMessage({ type: "theory-saved", saved });
      })(),
    );
  }
});

/*
 * Web push (owner, 2026-12-12): a notification the learner allowed, sent by
 * the Edge Function notification-emails as `{title, body, url, tag}`. A
 * newer one of the same kind (`tag`) replaces the last. A tap opens its
 * page in DriveRush's own window if one is open, else a new one; the page
 * is always ours (only the path of `url` is used), and its `ch=push` is
 * counted and taken off by the page (`useNudgeOpened`).
 */
function pushPath(url) {
  try {
    const parsed = new URL(url, self.location.origin);
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/home";
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title =
    typeof data.title === "string" && data.title ? data.title : "DriveRush";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      tag: typeof data.tag === "string" ? data.tag : undefined,
      icon: "/pwa/icon-maskable-192.png",
      lang: "en-KE",
      data: { path: pushPath(data.url ?? "/home") },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.path ?? "/home";
  const url = new URL(path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const ours = open.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );
      if (ours) {
        try {
          await ours.focus();
          if (await ours.navigate(url)) return;
        } catch {
          // A window this worker does not control: open a new one below.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});

// The browser changed this phone's push address (rare: keys rotated). The
// new one is saved for the signed-in account the same way the page saves it.
self.addEventListener("pushsubscriptionchange", (event) => {
  const key = event.oldSubscription?.options?.applicationServerKey;
  if (!key) return;
  event.waitUntil(
    (async () => {
      const subscription =
        event.newSubscription ??
        (await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      await fetch("/api/me/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "save",
          subscription: subscription.toJSON(),
          replaces: event.oldSubscription?.endpoint ?? null,
        }),
      });
    })().catch(() => {}),
  );
});

self.addEventListener("install", (event) => {
  // Never fails: anything not saved now is saved when it is first opened.
  event.waitUntil(saveShell().catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("dr-") && !KEEP.includes(name)) {
          await caches.delete(name);
        }
      }
      await self.clients.claim();
    })(),
  );
});

async function put(cacheName, request, response) {
  // Our own files, or school media fetched with CORS (the board's loaders
  // ask with crossOrigin "anonymous"); never an opaque answer.
  if (!response || response.status !== 200) return;
  if (response.type !== "basic" && response.type !== "cors") return;
  // Sent to sign in on the way: that page is not this one.
  if (response.redirected && WALL.test(new URL(response.url).pathname)) return;
  const cache = await caches.open(cacheName);
  await cache.put(request, response.clone());
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  await put(FILES, request, response);
  return response;
}

/**
 * How long a saved file with no version is served before it is fetched
 * again. Every fetch is a request the host counts (owner, 2026-12-10), and these
 * files (logos, pictures, sounds) change seldom; a changed one shows within
 * a day.
 */
const FILE_FRESH_MS = 24 * 60 * 60 * 1000;

/** The saved copy is younger than `maxAgeMs` (by the server's `Date`). */
function young(hit, maxAgeMs) {
  const date = Date.parse(hit.headers.get("date") ?? "");
  return Number.isFinite(date) && Date.now() - date < maxAgeMs;
}

async function refreshBehind(request, maxAgeMs = 0) {
  const hit = await caches.match(request);
  if (hit && maxAgeMs > 0 && young(hit, maxAgeMs)) return hit;
  const fresh = fetch(request)
    .then(async (response) => {
      await put(FILES, request, response);
      return response;
    })
    .catch(() => null);
  if (hit) return hit;
  const response = await fresh;
  return response ?? Response.error();
}

/**
 * A page saved on install was fetched by address and followed the server's
 * redirect (`/model-town-board` to `/model-town-board/`). A browser refuses a
 * redirected answer to a navigation, so the copy is handed back as a plain
 * response with the same body and headers.
 */
async function unredirected(response) {
  if (!response.redirected) return response;
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/** The address with its trailing slash added, or taken off. */
function otherSlash(address) {
  const url = new URL(address);
  url.search = "";
  url.pathname = url.pathname.endsWith("/")
    ? url.pathname.slice(0, -1) || "/"
    : `${url.pathname}/`;
  return url.href;
}

// <data-routes> (run by app/lib/offline/sw-data-routes.test.ts)
/**
 * Whether the data saved under `saved` answers a data request for `asked`
 * (two `.data` addresses of one page). React Router names the routes it
 * wants (`?_routes=a,b`) and asks for some of a page's routes apart (a
 * route with a `clientLoader`, a layout not asked again), so one page has
 * several saved answers, each with its own routes. An answer with no
 * `_routes` holds them all; any other must hold every route asked for.
 */
function answersRoutes(asked, saved) {
  const routes = (address) => {
    const list = new URL(address).searchParams.get("_routes");
    return list ? list.split(",") : null;
  };
  const has = routes(saved);
  if (has === null) return true;
  const want = routes(asked);
  return want !== null && want.every((route) => has.includes(route));
}
// </data-routes>

/**
 * A saved answer for a page's data under another query, offline. Only one
 * that holds every route the request names: another would leave a route
 * with no data, and the page would break ("No result found for routeId")
 * where it should say "No connection".
 */
async function savedData(request) {
  const pages = await caches.open(PAGES);
  const saved = await pages.keys(request, {
    ignoreSearch: true,
    ignoreVary: true,
  });
  const key = saved.find((one) => answersRoutes(request.url, one.url));
  return key ? pages.match(key, { ignoreVary: true }) : undefined;
}

/**
 * The network first, the saved copy without a connection. The answer is
 * handed to the page at once and saved behind it (`waitUntil`): saving
 * reads the whole body, and waiting for that would hold back a page the
 * server streams (its skeletons, then each part as it is ready) until the
 * last part had arrived.
 */
async function networkFirst(event, isPage) {
  const { request } = event;
  try {
    const response = await fetch(request);
    // Copied now, before the page starts reading the body.
    const copy = response.clone();
    event.waitUntil(put(PAGES, request, copy).catch(() => {}));
    return response;
  } catch (error) {
    // Pages vary only by compression (`Vary: Accept-Encoding`), and a page
    // saved on install was asked for with other headers than a navigation:
    // matched regardless, or it would never be found.
    const hit =
      (await caches.match(request, { ignoreVary: true })) ??
      // The same page with another query: the game's page is one page
      // whatever level it opens on, and the app opens with `?source=pwa`.
      // A page's data only from an answer that has every route it asks for.
      (isPage
        ? await caches.match(request, { ignoreSearch: true, ignoreVary: true })
        : await savedData(request)) ??
      // The same page with or without its trailing slash: the browser keeps
      // the server's redirect to `/model-town-board/` and asks for that,
      // while the page saved on install is under `/model-town-board`.
      (isPage
        ? await caches.match(otherSlash(request.url), {
            ignoreSearch: true,
            ignoreVary: true,
          })
        : undefined);
    if (hit) return isPage ? unredirected(hit) : hit;
    if (isPage) {
      // A page never opened. Not another page's HTML at this address: it
      // would start up as the wrong page.
      const offline = await caches.match(OFFLINE);
      if (offline) return offline;
    }
    throw error;
  }
}

/**
 * The routes the app asks for before moving to a page it has not loaded
 * (`/__manifest?paths=…&version=…`). The query is the whole answer: which
 * pages, for which build. So only that exact answer may come from the cache.
 * Another one would tell the app the page does not exist ("No route
 * matches"). Without it, the app is told to load the page whole, which the
 * page cache or `/offline.html` then answers.
 */
async function routes(request) {
  try {
    const response = await fetch(request);
    await put(PAGES, request, response);
    return response;
  } catch {
    const hit = await caches.match(request);
    if (hit) return hit;
    // A move inside the saved theory course: its routes were kept whole for
    // this build (`saveTheory`), so any of its pages can be answered. Only
    // when every page asked about is the course's: answering for another
    // page would tell the app that page does not exist.
    const asked = new URL(request.url).searchParams;
    const paths = (asked.get("paths") ?? "").split(",").filter(Boolean);
    if (
      paths.length > 0 &&
      paths.every((p) => p === THEORY_PAGE || p.startsWith(`${THEORY_PAGE}/`))
    ) {
      const kept = await caches.match(
        `${THEORY_ROUTES}?version=${asked.get("version")}`,
        { cacheName: PAGES },
      );
      if (kept) return kept;
    }
    return new Response(null, {
      status: 204,
      headers: { "X-Remix-Reload-Document": "true" },
    });
  }
}

/**
 * Pages the worker leaves alone (school dashboard, console, the account
 * pages: sign in, sign up, a new password, /welcome; paying, the
 * leaderboards: they mark the learner's own row; a friend's invite link,
 * `/i/<code>`: it sets a cookie on its way home).
 */
const PRIVATE =
  /^\/(school|console|auth|api|pass|account|leaderboard|i|sign-in|sign-up|sign-out|forgot-password|reset-password|welcome)(\/|\.data|$)/;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // A school's logo or livery: never changes at that address.
  if (MEDIA_PREFIX && request.url.startsWith(MEDIA_PREFIX)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  // Analytics and anything else not ours is left alone.
  if (url.origin !== self.location.origin) return;
  if (url.pathname === SCHOOL_LIST) {
    event.respondWith(refreshBehind(request));
    return;
  }
  if (url.pathname === "/sw.js") return;
  // Signed-in dashboards and sign-in hold people's details: never kept
  // offline, so the next person on the phone cannot open a saved copy.
  if (PRIVATE.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(event, true));
    return;
  }
  const rule = fileRule(url);
  if (rule === "cache-first") {
    event.respondWith(cacheFirst(request));
    return;
  }
  // Only this worker reads the offline lists, and it keeps its own copies.
  if (url.pathname === GAME_LIST || url.pathname === THEORY_LIST) return;
  if (url.pathname === "/__manifest") {
    event.respondWith(routes(request));
    return;
  }
  // The data a page loads when it is moved to without a full load.
  if (url.pathname.endsWith(".data")) {
    event.respondWith(networkFirst(event, false));
    return;
  }
  if (rule === "refresh-behind") {
    event.respondWith(refreshBehind(request, FILE_FRESH_MS));
  }
});
