/**
 * `/tools/lesson-icons`: every theory lesson's glyph (`lesson-glyphs.ts`)
 * as the course page shows it, in each state, tilted and upright, light and
 * dark, and large, with the chapters' hues. The place to check a new
 * lesson's glyph, and the whole set after changing the drawing standard.
 */
import { cn } from "@workspace/ui/lib/utils";

import { GlyphFace } from "~/components/lesson/course-tree/glyph-face";
import {
  hueStyle,
  LessonGlyph,
  lessonGlyph,
} from "~/components/lesson/lesson-glyph";
import { chapterHue } from "~/components/lesson/lesson-glyphs";
import { THEORY_COURSE, type TheoryChapter } from "~/content/theory/course";

import type { Route } from "./+types/lesson-icons";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Lesson icons · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

const CHAPTERS: readonly TheoryChapter[] = THEORY_COURSE.chapters;

export default function LessonIcons() {
  const drawn = CHAPTERS.flatMap((c) =>
    c.lessons.filter((l) => lessonGlyph(l.id)).map((l) => ({ c, l })),
  );
  const total = CHAPTERS.reduce((n, c) => n + c.lessons.length, 0);
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="m-0 font-display text-[28px] font-semibold text-ink">
          Lesson icons
        </h1>
        <p className="m-0 mt-1 text-[14px] text-ink-2">
          {drawn.length} of {total} drawn. Each row: to do, done, next and
          locked as the path shows them, then upright, then large.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {CHAPTERS.map((c) => (
          <div
            key={c.id}
            style={hueStyle(chapterHue(c.id))}
            className="lesson-hue flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1"
          >
            <span className="flex">
              <span className="size-5 rounded-full bg-[var(--glyph-main)]" />
              <span className="-ml-1.5 size-5 rounded-full bg-[var(--glyph-soft)]" />
            </span>
            <span className="text-[12.5px] font-semibold text-ink-2">
              {c.n}. {c.title}
            </span>
          </div>
        ))}
      </div>

      <div className="grid gap-4">
        {(["light", "dark"] as const).map((theme) => (
          <div
            key={theme}
            className={cn(
              theme,
              "grid gap-1 rounded-3xl border border-line bg-paper p-4 text-ink",
            )}
          >
            {drawn.map(({ c, l }) => {
              const hue = chapterHue(c.id);
              return (
                <div
                  key={l.id}
                  className="group/row flex items-center gap-3 border-b border-line-soft py-3 last:border-b-0"
                >
                  {(["todo", "done", "next"] as const).map((state) => (
                    <GlyphFace
                      key={state}
                      lessonId={l.id}
                      hue={hue}
                      state={state}
                    />
                  ))}
                  <GlyphFace lessonId={l.id} hue={hue} state="todo" locked />
                  <GlyphFace
                    lessonId={l.id}
                    hue={hue}
                    state="todo"
                    tilt={false}
                  />
                  <span
                    style={hueStyle(hue)}
                    className="lesson-hue ml-auto grid place-items-center"
                  >
                    <LessonGlyph lessonId={l.id} size={96} />
                  </span>
                  <span className="w-28 text-[12px] leading-tight text-ink-3">
                    {l.title}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
