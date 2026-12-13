import { describe, expect, it } from "vitest";

import { THEORY_COURSE, type TheoryChapter } from "~/content/theory/course";
import { SIGN_CATEGORIES } from "~/lib/image-focus";
import { signPageByCode } from "~/lib/road-sign-pages";

import { chapterDrill, lessonDrill, SIGN_TRAINER_PATH } from "./theory-drills";

const chapters: readonly TheoryChapter[] = THEORY_COURSE.chapters;

const drills = chapters.flatMap((chapter) => [
  ...chapter.lessons.flatMap((lesson) =>
    "drill" in lesson && lesson.drill
      ? [[lesson.id, lesson.drill] as const]
      : [],
  ),
  ...(chapter.drill
    ? [[`road-test:${chapter.id}`, chapter.drill] as const]
    : []),
]);

describe("the way from a signs lesson to the sign trainer", () => {
  it("is offered after the signs chapter's lessons and its road test", () => {
    expect(drills.length).toBeGreaterThanOrEqual(7);
  });

  it.each(drills)("%s shows a real sign and a real class", (_, drill) => {
    expect(signPageByCode(drill.sign), drill.sign).toBeDefined();
    for (const code of drill.codes ?? []) {
      expect(signPageByCode(code), code).toBeDefined();
    }
    if (drill.category) {
      expect(SIGN_CATEGORIES.map((c) => c.id)).toContain(drill.category);
    }
    expect(drill.title.length).toBeLessThanOrEqual(40);
    expect(`${drill.title} ${drill.text}`).not.toMatch(/—|every sign/i);
  });

  it("starts a round of the lesson's class at once", () => {
    expect(lessonDrill("who-may-pass")?.href).toBe(
      `${SIGN_TRAINER_PATH}?cat=prohibitory&go=1`,
    );
    expect(lessonDrill("road-ahead")?.href).toContain("cat=warning");
  });

  it("drills a lesson's own few signs, when it names them", () => {
    const href = lessonDrill("crossings-and-hill-parking")?.href ?? "";
    const params = new URL(href, "https://driverush.ke").searchParams;
    expect(params.get("codes")?.split(",")).toEqual([
      "W.31",
      "W.32",
      "W.34",
      "W.35",
    ]);
    expect(params.get("go")).toBe("1");
  });

  it("opens the trainer's own start card for the whole chart", () => {
    const signs = chapters.find((c) => c.id === "signs-and-signals");
    expect(signs && chapterDrill(signs)?.href).toBe(SIGN_TRAINER_PATH);
  });

  it("offers nothing where a lesson teaches no chart signs", () => {
    expect(lessonDrill("arms-and-lights")).toBeNull();
    // One sign in passing is no reason to leave the course.
    expect(lessonDrill("speed-limits")).toBeNull();
    expect(lessonDrill("no-such-lesson")).toBeNull();
  });
});
