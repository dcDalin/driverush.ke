/**
 * `/help/:slug`: one help article for driving schools. The article's text is
 * `app/help/<slug>.mdx`, loaded on this page only; its facts ride in the
 * loader from the server's list (`help.ts`), so the page renders whole in
 * the prerender.
 */
import { Button } from "@workspace/ui/components/ui/button";
import { isRouteErrorResponse, Link } from "react-router";

import { HelpArticleLayout } from "~/components/help/help-article-layout";
import { PageHero } from "~/components/page/page-hero";
import { getHelp, helpInSection, helpNeighbours } from "~/lib/help";
import { HELP_BODIES, helpFile } from "~/lib/help-page";
import { HELP_PATH, HELP_SECTIONS, helpPath } from "~/lib/help-sections";
import { breadcrumbLd, graphLd, guideLd, pageMeta } from "~/lib/site";

import type { Route } from "./+types/help-article";

const PUBLISHED = "2026-12-09";

export async function loader({ params }: Route.LoaderArgs) {
  const article = getHelp(params.slug);
  if (!article) throw new Response("Not found", { status: 404 });
  await HELP_BODIES.load(helpFile(article.slug));
  const section = HELP_SECTIONS.find((s) => s.id === article.section)!;
  const { next } = helpNeighbours(article.slug);
  const link = (a: { slug: string; title: string }) => ({
    slug: a.slug,
    title: a.title,
  });
  return {
    article,
    sectionTitle: section.title,
    inSection: helpInSection(article).map(link),
    next: next ? link(next) : undefined,
  };
}

/** On a move from another page: the article's text arrives with its data. */
export async function clientLoader({
  params,
  serverLoader,
}: Route.ClientLoaderArgs) {
  const file = helpFile(params.slug);
  const [data] = await Promise.all([
    serverLoader(),
    HELP_BODIES.files.includes(file) ? HELP_BODIES.load(file) : undefined,
  ]);
  return data;
}

export function meta({ loaderData: data }: Route.MetaArgs) {
  if (!data) {
    return [
      { title: "Guide not found · DriveRush" },
      { name: "robots", content: "noindex, follow" },
    ];
  }
  const { article, sectionTitle } = data;
  const path = helpPath(article.slug);
  return [
    ...pageMeta({
      title: article.title,
      description: article.description,
      path,
      extraKeywords: article.keywords,
    }),
    graphLd(
      breadcrumbLd([
        { name: "Home", url: "/" },
        { name: "Help for schools", url: HELP_PATH },
        { name: sectionTitle, url: `${HELP_PATH}#${article.section}` },
        { name: article.title, url: path },
      ]),
      guideLd({
        title: article.title,
        description: article.description,
        path,
        published: PUBLISHED,
        checked: article.updated,
      }),
    ),
  ];
}

export default function HelpArticleRoute({ loaderData }: Route.ComponentProps) {
  const { article, sectionTitle, inSection, next } = loaderData;
  return (
    <HelpArticleLayout
      sectionTitle={sectionTitle}
      title={article.title}
      description={article.description}
      role={article.role}
      updated={article.updated}
      inSection={inSection}
      next={next}
    >
      <HELP_BODIES.Body file={helpFile(article.slug)} />
    </HelpArticleLayout>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="min-h-screen text-ink">
      <PageHero
        size="md"
        className="max-w-3xl py-20 sm:py-24"
        eyebrow={missing ? "404 · guide not found" : undefined}
        title={
          missing ? (
            <>
              That guide has <em>moved.</em>
            </>
          ) : (
            <>
              Something went <em>sideways</em>
            </>
          )
        }
        lede={
          missing
            ? "Every guide for schools is on one page."
            : "We could not show this guide. Try again, or open the help centre."
        }
        actions={
          <Button variant="rush" size="lg" asChild className="rounded-full">
            <Link to={HELP_PATH}>Help for schools</Link>
          </Button>
        }
      />
    </main>
  );
}
