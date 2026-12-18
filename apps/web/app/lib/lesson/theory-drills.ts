/**
 * Where a theory lesson or road test leads outside the course: a round on
 * the Pelican sign trainer for the signs it taught (`TheoryDrill` in
 * `content/theory/course.ts`), shown on the end card (`drill-card.tsx`).
 * Named signs, or a class, start on arrival; with neither the trainer
 * opens on its own start card, where the learner picks.
 */
import {
  THEORY_COURSE,
  type TheoryChapter,
  type TheoryDrill,
} from "~/content/theory/course";
import { trainerHref } from "~/lib/trainer-rounds";

export const SIGN_TRAINER_PATH = "/road-signs/pelican";

export type DrillLink = Omit<TheoryDrill, "category" | "codes"> & {
  href: string;
};

function link(drill: TheoryDrill | undefined): DrillLink | null {
  if (!drill) return null;
  const { category, codes, ...rest } = drill;
  return {
    ...rest,
    href: codes?.length
      ? trainerHref(SIGN_TRAINER_PATH, { codes, go: true })
      : category
        ? trainerHref(SIGN_TRAINER_PATH, { category, go: true })
        : SIGN_TRAINER_PATH,
  };
}

/** The drill a lesson's end card offers, if it has one. */
export function lessonDrill(lessonId: string): DrillLink | null {
  for (const chapter of THEORY_COURSE.chapters) {
    const lesson = chapter.lessons.find((l) => l.id === lessonId);
    if (lesson) return link("drill" in lesson ? lesson.drill : undefined);
  }
  return null;
}

/** The drill a chapter's road test result offers, if it has one. */
export function chapterDrill(chapter: TheoryChapter): DrillLink | null {
  return link(chapter.drill);
}
