/**
 * XML sitemap served at `/sitemap.xml` (see `routes.ts` and `public/robots.txt`).
 *
 * A resource route: it has a `loader` and no component, so React Router returns
 * the `Response` as-is. List the public, indexable pages here: never a page
 * `robots.txt` closes (the internal `/tools` routes, and the trainers and
 * level map behind the sign-in wall), or Search Console reports it "blocked
 * by robots.txt" (`app/lib/robots.test.ts` checks).
 *
 * Board pages take `BOARD_CHECKED` and sign class pages their own checked
 * date. Other static pages share `STATIC_LAST_MODIFIED`; bump it when those
 * pages get a meaningful content update. Blog posts use their own frontmatter `date` so
 * the sitemap's `lastmod` for each post tracks the source.
 */
import { getAllPosts } from "~/lib/blog";
import { loadListedSchools } from "~/lib/board/school-catalog.server";
import { getAllHelp, helpUpdated } from "~/lib/help";
import { HELP_PATH, helpPath } from "~/lib/help-sections";
import { PUBLIC_DATA_PAGE_CACHE } from "~/lib/http-cache";
import {
  isSignConfirmed,
  SIGN_PAGES,
  signHeading,
  signImagePath,
  signPagePath,
} from "~/lib/road-sign-pages";
import { type ListedSchool, schoolPageEntries } from "~/lib/school-pages";
import { absUrl } from "~/lib/site";
import { page, type SitemapEntry, STATIC_PAGES } from "~/lib/sitemap-pages";

type Entry = SitemapEntry;

/** The post that still works as a hub. These get crawled first. */
const CORNERSTONE_SLUGS = new Set(["learning-to-drive-in-kenya"]);

/**
 * Only the signs confirmed against an official source. The others have pages but
 * are marked noindex until they're checked: see `CONFIRMED_CODES`.
 */
function signEntries(): Entry[] {
  return SIGN_PAGES.filter(isSignConfirmed).map((sign) => ({
    ...page(signPagePath(sign), "0.6"),
    image: {
      loc: signImagePath(sign),
      title: `${signHeading(sign.name!)}, Kenyan road sign ${sign.code}`,
    },
  }));
}

/** The help centre for schools: each guide dated by its last check. */
function helpEntries(): Entry[] {
  return [
    page(HELP_PATH, "0.5", "weekly", helpUpdated()),
    ...getAllHelp().map((a) =>
      page(helpPath(a.slug), "0.4", "monthly", a.updated),
    ),
  ];
}

/**
 * The schools on DriveRush fully set up with no researched page (those are
 * in `STATIC_PAGES`): each page, dated today (it shows the school's live
 * data), with its roof board for image search.
 */
function listedSchoolEntries(listed: readonly ListedSchool[]): Entry[] {
  const today = new Date().toISOString().slice(0, 10);
  return schoolPageEntries(listed).flatMap((entry) => {
    if (entry.researched || !entry.listed) return [];
    const picture =
      entry.listed.livery.topBoard?.src ?? entry.listed.profile.logo?.src;
    return [
      {
        ...page(entry.path, "0.7", "weekly", today),
        ...(picture
          ? {
              image: {
                loc: picture,
                title: `${entry.name} on DriveRush's Model Town Board`,
              },
            }
          : {}),
      },
    ];
  });
}

function blogEntries(): Entry[] {
  return getAllPosts().map((p) => {
    const isCornerstone = CORNERSTONE_SLUGS.has(p.slug);
    return {
      path: `/blogs/${p.slug}`,
      changefreq: isCornerstone ? "weekly" : "monthly",
      priority: isCornerstone ? "0.8" : "0.6",
      lastmod: p.updated ?? p.date,
    };
  });
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function loader() {
  const entries = [
    ...STATIC_PAGES,
    ...listedSchoolEntries(await loadListedSchools()),
    ...signEntries(),
    ...blogEntries(),
    ...helpEntries(),
  ];

  const urls = entries
    .map(
      (p) =>
        `  <url>\n` +
        `    <loc>${absUrl(p.path)}</loc>\n` +
        `    <lastmod>${p.lastmod}</lastmod>\n` +
        `    <changefreq>${p.changefreq}</changefreq>\n` +
        `    <priority>${p.priority}</priority>\n${
          p.image
            ? `    <image:image>\n` +
              `      <image:loc>${absUrl(p.image.loc)}</image:loc>\n` +
              `      <image:title>${escapeXml(p.image.title)}</image:title>\n` +
              `    </image:image>\n`
            : ""
        }  </url>`,
    )
    .join("\n");

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    `${urls}\n` +
    `</urlset>\n`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Rendered on request (it lists the schools fully set up): the CDN
      // keeps it five minutes.
      "Cache-Control": PUBLIC_DATA_PAGE_CACHE,
    },
  });
}
