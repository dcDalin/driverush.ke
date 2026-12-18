/**
 * `/tools/lessons`: every theory lesson, opened as a preview (every block
 * shown, answers marked, nothing saved). For whoever writes lessons: edit the
 * lesson's MDX file with `npm run dev` running and the preview follows each
 * save. The authoring guide is `docs/lessons.md`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ChevronRightIcon } from "@workspace/ui/components/icons/icons";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@workspace/ui/components/ui/item";
import { Link } from "react-router";

import { lessonPath, theoryLessons } from "~/content/theory/course";

import type { Route } from "./+types/lessons";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Theory lessons · Tools · DriveRush" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

export default function LessonsTool() {
  return (
    <div>
      <header className="border-b border-line pb-6">
        <span className="eyebrow text-ink">Internal · authoring</span>
        <h1 className="m-0 mt-3 font-display text-[clamp(28px,4vw,40px)] leading-tight font-semibold">
          Theory lessons
        </h1>
        <p className="mt-3 max-w-2xl text-[16px] text-ink-2">
          Each opens as a preview: every block open, answers marked, nothing
          saved. Files are in <code>app/content/theory/</code>; how to write one
          is in <code>docs/lessons.md</code>; <code>npm run lessons:check</code>{" "}
          lists anything a lesson gets wrong.
        </p>
      </header>
      <div className="mt-6 flex flex-col gap-2.5">
        {theoryLessons().map(({ chapter, lesson }) => (
          <Item key={lesson.id} asChild variant="outline">
            <Link to={`${lessonPath(chapter, lesson)}?preview=1`}>
              <ItemContent>
                <ItemTitle>{lesson.title}</ItemTitle>
                <ItemDescription>
                  Chapter {chapter.n}, {chapter.title} ·{" "}
                  <code>{lesson.file}</code>
                </ItemDescription>
              </ItemContent>
              <Icon icon={ChevronRightIcon} size={18} />
            </Link>
          </Item>
        ))}
      </div>
    </div>
  );
}
