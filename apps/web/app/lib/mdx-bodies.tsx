/**
 * MDX bodies loaded one at a time, for routes where one file serves many
 * pages (the board guides, the sign classes, the blog). Importing every body
 * statically shipped all of them on every one of those pages; with this, a
 * page's JavaScript carries only its own text.
 *
 * - On the server (a request or the prerender), the route's `loader` awaits
 *   `load(file)`, so the body is ready before React renders and the HTML is
 *   complete.
 * - On a move from another page, the route's `clientLoader` awaits
 *   `load(file)` beside `serverLoader()`, so the page appears whole, with no
 *   fallback.
 * - On the first load, `entry.client.tsx` awaits {@link loadBodiesFor} before
 *   React hydrates, so `<Body>` never suspends while the page hydrates. A
 *   boundary still waiting then is thrown away when any update reaches it
 *   (the session, the theme): the body vanished for a frame and came back,
 *   and everything under it jumped (CLS 0.35 to 0.95, Lighthouse
 *   2026-12-13). Each set says which of its files a path shows (`fileFor`).
 *   If the chunk is slow, the Suspense boundary is the fallback.
 */
import * as React from "react";

export type MdxModule = { default: React.ComponentType };
type Importers = Record<string, () => Promise<MdxModule>>;

type Options = {
  /** The file the page at this path shows, if it is one of this set's. */
  fileFor: (pathname: string) => string | undefined;
};

/** Every set's way to load the body a path shows, for {@link loadBodiesFor}. */
const forPath: ((pathname: string) => Promise<unknown> | undefined)[] = [];

/**
 * Loads the MDX body the page at `pathname` shows, if any, so the first
 * render in the browser has it at once. Never rejects: a failed chunk is
 * `<Body>`'s to retry.
 */
export function loadBodiesFor(pathname: string): Promise<unknown> {
  return Promise.all(
    forPath.map((load) => load(pathname)?.catch(() => undefined)),
  );
}

export function mdxBodies(importers: Importers, options: Options) {
  const ready = new Map<string, React.ComponentType>();
  const lazies = new Map<
    string,
    React.LazyExoticComponent<React.ComponentType>
  >();

  async function load(file: string): Promise<React.ComponentType> {
    const known = ready.get(file);
    if (known) return known;
    const importer = importers[file];
    if (!importer) throw new Error(`No MDX body at ${file}`);
    const Loaded = (await importer()).default;
    ready.set(file, Loaded);
    return Loaded;
  }

  function lazyBody(file: string) {
    let Lazy = lazies.get(file);
    if (!Lazy) {
      Lazy = React.lazy(() =>
        load(file).then((Loaded) => ({ default: Loaded })),
      );
      lazies.set(file, Lazy);
    }
    return Lazy;
  }

  /** The body at `file`: at once if loaded, else once its chunk arrives. */
  function Body({ file }: { file: string }) {
    const Loaded = ready.get(file) ?? lazyBody(file);
    return (
      <React.Suspense fallback={null}>
        <Loaded />
      </React.Suspense>
    );
  }

  forPath.push((pathname) => {
    const file = options.fileFor(pathname);
    return file && file in importers ? load(file) : undefined;
  });

  return { load, Body, files: Object.keys(importers) };
}

/**
 * For sets named by one path segment (`/blogs/<slug>`, `/help/<slug>`): the
 * file for `pathname` if it is `prefix` and a slug, else `undefined`.
 */
export function slugAfter(
  pathname: string,
  prefix: string,
  fileOf: (slug: string) => string,
): string | undefined {
  if (!pathname.startsWith(prefix)) return undefined;
  const slug = pathname.slice(prefix.length).replace(/\/$/, "");
  return slug && !slug.includes("/") ? fileOf(slug) : undefined;
}
