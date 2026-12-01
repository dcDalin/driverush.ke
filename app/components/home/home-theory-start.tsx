/**
 * On home, for a learner who has played the board but not begun theory: the
 * theory course, offered in one row with its Start (theory on).
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ChevronRightIcon } from "~/components/brand/icons";
import { SignArt } from "~/components/lesson/kit/sign-art";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "~/components/ui/item";
import {
  lessonPath,
  THEORY_COURSE,
  theoryLessons,
} from "~/content/theory/course";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

export function HomeTheoryStart() {
  const first = theoryLessons()[0];
  if (!first) return null;
  return (
    <section
      aria-labelledby="home-theory"
      className="mx-auto w-full max-w-4xl px-5 pb-10 sm:px-9"
    >
      <h2
        id="home-theory"
        className="m-0 mb-1 font-display text-[clamp(18px,4.4vw,24px)] leading-none font-semibold tracking-tight text-ink"
      >
        {THEORY_COURSE.title}
      </h2>
      <p className="m-0 mb-3 text-[14.5px] leading-snug text-ink-2">
        Short lessons, one step at a time, on what the NTSA test asks.
      </p>
      <Item asChild variant="outline" className="border-ink/25 bg-surface">
        <Link
          prefetch={linkPrefetch()}
          to={lessonPath(first.chapter, first.lesson)}
        >
          <span className="flex shrink-0 gap-1">
            <SignArt slug="stop" size="sm" />
          </span>
          <ItemContent>
            <ItemTitle className="text-[16px]">Start lesson 1</ItemTitle>
            <ItemDescription>{first.lesson.title}</ItemDescription>
          </ItemContent>
          <Icon icon={ChevronRightIcon} size={18} />
        </Link>
      </Item>
    </section>
  );
}
