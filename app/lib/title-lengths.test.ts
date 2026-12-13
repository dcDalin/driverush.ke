/**
 * Every page in search keeps its title and description short enough to show
 * whole in a search result: about 60 characters for the title, with the
 * " · DriveRush" suffix, and 155 for the description.
 */
import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import type { BlogFrontmatter } from "./blog";
import { COURSE_LEVELS } from "./board/curriculum";
import {
  BOARD_GUIDES,
  BOARD_LEVELS_DESCRIPTION,
  BOARD_LEVELS_TITLE,
} from "./board-guides";
import { DRIVING_SCHOOL_PAGES } from "./driving-school-pages";
import {
  NTSA_QUESTIONS_DESCRIPTION,
  NTSA_QUESTIONS_TITLE,
} from "./ntsa-questions-page";
import {
  ABOUT_PAGE,
  BLOG_PAGE,
  HOME_PAGE,
  NTSA_TEST_PAGE,
  PRIVACY_PAGE,
} from "./page-titles";
import { isSignConfirmed, SIGN_PAGES, signTitle } from "./road-sign-pages";
import { SIGN_CLASS_PAGES } from "./sign-class-pages";
import { pageTitle } from "./site";

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;

/** The posts' frontmatter, read as files (this suite has no MDX plugin). */
const BLOG_DIR = new URL("../blogs/", import.meta.url);
const POSTS = readdirSync(BLOG_DIR)
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => {
    const text = readFileSync(new URL(file, BLOG_DIR), "utf8");
    const front = parse(text.split(/^---$/m)[1] ?? "") as BlogFrontmatter;
    return [file, front] as const;
  });

describe("titles fit in a search result", () => {
  it.each(BOARD_GUIDES.map((g) => [g.path, g]))("%s", (_, guide) => {
    expect(pageTitle(guide.title).length).toBeLessThanOrEqual(TITLE_MAX);
    expect(guide.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it.each(SIGN_CLASS_PAGES.map((p) => [p.path, p]))("%s", (_, page) => {
    expect(pageTitle(page.title).length).toBeLessThanOrEqual(TITLE_MAX);
    expect(page.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it.each(DRIVING_SCHOOL_PAGES.map((p) => [p.path, p]))("%s", (_, page) => {
    expect(pageTitle(page.title).length).toBeLessThanOrEqual(TITLE_MAX);
    expect(page.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("the NTSA questions page", () => {
    expect(pageTitle(NTSA_QUESTIONS_TITLE).length).toBeLessThanOrEqual(
      TITLE_MAX,
    );
    expect(NTSA_QUESTIONS_DESCRIPTION.length).toBeLessThanOrEqual(
      DESCRIPTION_MAX,
    );
  });

  it("the board's levels page", () => {
    expect(pageTitle(BOARD_LEVELS_TITLE).length).toBeLessThanOrEqual(TITLE_MAX);
    expect(BOARD_LEVELS_TITLE).toContain(String(COURSE_LEVELS.length));
    expect(BOARD_LEVELS_DESCRIPTION.length).toBeLessThanOrEqual(
      DESCRIPTION_MAX,
    );
  });

  it("every sign in search", () => {
    const tooLong = SIGN_PAGES.filter(isSignConfirmed)
      .map((sign) => pageTitle(signTitle(sign.name!)))
      .filter((title) => title.length > TITLE_MAX);
    expect(tooLong).toEqual([]);
  });

  it.each([
    ["/", HOME_PAGE],
    ["/ntsa-test", NTSA_TEST_PAGE],
    ["/about", ABOUT_PAGE],
    ["/privacy", PRIVACY_PAGE],
    ["/blogs", BLOG_PAGE],
  ])("%s", (_, page) => {
    expect(pageTitle(page.title).length).toBeLessThanOrEqual(TITLE_MAX);
    expect(page.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it.each(POSTS)("%s", (_, post) => {
    const title = pageTitle(post.searchTitle ?? post.title);
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(post.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });
});
