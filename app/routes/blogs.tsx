import { Link } from "react-router";

import { BlogCard } from "~/components/brand/blog-card";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, PelicanIcon } from "~/components/brand/icons";
import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { PageHero } from "~/components/page/page-hero";
import { PageSection } from "~/components/page/page-section";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { getAllPosts } from "~/lib/blog";
import { BLOG_KEYWORDS } from "~/lib/blog-page";
import { absUrl, breadcrumbLd, keywords, SITE, siteWideMeta } from "~/lib/site";

import type { Route } from "./+types/blogs";

const PATH = "/blogs";

/** Every post's frontmatter; the list itself stays on the server (`blog.ts`). */
export function loader() {
  return { posts: getAllPosts() };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const title =
    "DriveRush Blog · NTSA, road signs and learning to drive in Kenya";
  const description =
    "Honest, practical writing on the NTSA test, Kenyan road signs, getting your driving licence, and surviving Nairobi traffic, from the team behind DriveRush.";
  const url = absUrl(PATH);
  const ogImage = absUrl(SITE.ogImage);
  const posts = loaderData?.posts ?? [];

  return [
    { title },
    { name: "description", content: description },
    ...siteWideMeta(),
    { name: "keywords", content: keywords(...BLOG_KEYWORDS) },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
    { property: "og:image", content: ogImage },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: ogImage },
    {
      "script:ld+json": breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Blog", url: PATH },
      ]),
    },
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@type": "Blog",
        name: `${SITE.name} Blog`,
        url: absUrl(PATH),
        description,
        inLanguage: SITE.lang,
        publisher: {
          "@type": "Organization",
          name: SITE.name,
          url: SITE.url,
          logo: { "@type": "ImageObject", url: absUrl(SITE.logo) },
        },
        blogPost: posts.map((p) => ({
          "@type": "BlogPosting",
          headline: p.title,
          description: p.description,
          datePublished: p.date,
          dateModified: p.updated ?? p.date,
          url: absUrl(`${PATH}/${p.slug}`),
          author: { "@type": "Organization", name: SITE.name },
          mainEntityOfPage: absUrl(`${PATH}/${p.slug}`),
          keywords: p.tags.join(", "),
        })),
      },
    },
    {
      "script:ld+json": {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `${SITE.name} Blog posts`,
        itemListElement: posts.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absUrl(`${PATH}/${p.slug}`),
          name: p.title,
        })),
      },
    },
  ];
}

/** On a phone a one-line label is wider than the screen: it wraps and fills. */
const WRAP_ON_PHONE =
  "max-sm:h-auto max-sm:min-h-14 max-sm:w-full max-sm:px-4 max-sm:py-3 max-sm:text-center max-sm:whitespace-normal";

export default function BlogsIndex({ loaderData }: Route.ComponentProps) {
  const { posts } = loaderData;
  const [hero, ...rest] = posts;

  return (
    <>
      <SiteNav />
      <main className="min-h-screen text-ink">
        <PageHero
          size="md"
          eyebrow={`Blog · ${posts.length} dispatches · Updated weekly`}
          title={
            <>
              DriveRush <em>Dispatch</em>
            </>
          }
          lede="Honest, practical writing on the NTSA test, Kenyan road signs, and the long road from L-plate to licence."
        >
          {/* Featured post: the first one in date order, and the page's one
              main action. */}
          {hero && (
            <article className="mx-auto grid max-w-4xl gap-6 rounded-3xl border border-line bg-surface p-6 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-9 md:grid-cols-[2fr_1fr] md:gap-10">
              <div>
                <div className="mb-5 flex flex-wrap items-center gap-2">
                  <Badge variant="rush" className="rounded-full">
                    Featured · just in
                  </Badge>
                  <Badge variant="outline" className="rounded-full">
                    {hero.category}
                  </Badge>
                </div>
                <h2 className="m-0 font-headline text-[clamp(32px,4.6vw,48px)] leading-[1.05] font-normal tracking-tight text-balance text-ink">
                  <Link
                    to={`/blogs/${hero.slug}`}
                    className="outline-none hover:underline hover:decoration-line hover:underline-offset-4 focus-visible:underline"
                  >
                    {hero.title}
                  </Link>
                </h2>
                <p className="m-0 mt-4 text-[17px] leading-relaxed text-pretty text-ink-3">
                  {hero.lede}
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
                  <Button
                    variant="rush"
                    size="lg"
                    asChild
                    className="rounded-full max-sm:w-full"
                  >
                    <Link to={`/blogs/${hero.slug}`}>
                      Read it
                      <Icon icon={ArrowRightIcon} size={16} />
                    </Link>
                  </Button>
                  <span className="text-[13.5px] text-ink-3">
                    {hero.readingMinutes} min read · By {SITE.byline}
                  </span>
                </div>
              </div>

              <aside className="grid content-start gap-2 md:pt-12">
                <p className="m-0 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
                  Why we wrote this
                </p>
                <p className="m-0 text-[15px] leading-relaxed text-ink-2">
                  {hero.description}
                </p>
                <p className="m-0 mt-1 text-[13px] text-ink-3">
                  Tone: {hero.tone}
                </p>
              </aside>
            </article>
          )}
        </PageHero>

        {/* The rest as a grid. */}
        <PageSection
          title={
            <>
              More from the <em>editors</em>
            </>
          }
          lede={`${rest.length} more`}
          className="pt-4 sm:pt-6"
        >
          <div className="grid gap-5 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((p) => (
              <div key={p.slug} className="dr-reveal h-full">
                <BlogCard post={p} />
              </div>
            ))}
          </div>
        </PageSection>

        {/* The live product within one click, as home closes: one card. */}
        <PageSection className="pt-0 sm:pt-0">
          <div className="grid justify-items-center gap-5 rounded-3xl border border-line bg-surface px-6 py-12 text-center shadow-[0_3px_0_0_var(--color-paper-lip)] md:py-16">
            <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
              The reading is great. The practice is greater.
            </p>
            <h2 className="m-0 max-w-[22ch] font-headline text-[clamp(32px,4.6vw,48px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic">
              Try the live <em>games</em> the blog keeps pointing at.
            </h2>
            <div className="mt-2 flex w-full flex-wrap items-center justify-center gap-3">
              <Button
                variant="rush"
                size="lg"
                asChild
                className={`rounded-full ${WRAP_ON_PHONE}`}
              >
                <Link to="/road-signs/pelican">
                  <Icon icon={PelicanIcon} size={18} />
                  Train on the Pelican chart
                </Link>
              </Button>
              <Button
                variant="paper"
                size="lg"
                asChild
                className={`rounded-full ${WRAP_ON_PHONE}`}
              >
                <Link to="/road-signs/3d">Spin signs in 3D</Link>
              </Button>
            </div>
          </div>
        </PageSection>
      </main>
      <SiteFooter />
    </>
  );
}
