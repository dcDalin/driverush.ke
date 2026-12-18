import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowRightIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Link } from "react-router";

import type { BlogPost } from "~/lib/blog";
import { kenyaDate } from "~/lib/kenya-dates";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

type BlogCardProps = React.ComponentProps<"article"> & {
  post: BlogPost;
  /** Compact layout for the related-posts strip. */
  compact?: boolean;
};

/**
 * A post as a card you tap: its category and date, the title, the lede, and
 * the reading time. The whole card goes to the post (the title's link is
 * stretched over it), so it stands up on the paper lip and sinks when
 * pressed, as every card you tap does.
 */
function BlogCard({ post, compact, className, ...props }: BlogCardProps) {
  return (
    // `h-full` lets the card fill its grid cell; `line-clamp` on the title
    // and lede caps content height so adjacent cards stay the same size
    // regardless of how long the source frontmatter is. `mt-auto` pins the
    // footer to the bottom of the card no matter how short the body is.
    <article
      data-slot="blog-card"
      className={cn(
        "group relative flex h-full raised flex-col rounded-3xl border border-line bg-surface lip-paper hover:border-ink/25 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-rush",
        compact ? "p-5" : "p-6",
        className,
      )}
      {...props}
    >
      <div className="mb-4 flex items-center justify-between gap-3 text-[12.5px] text-ink-3">
        <span className="rounded-full bg-paper-2 px-2.5 py-1 font-semibold text-ink-2">
          {post.category}
        </span>
        <time dateTime={post.date}>{formatDate(post.date)}</time>
      </div>

      <h3
        className={cn(
          "m-0 mb-2.5 font-display font-semibold tracking-tight text-ink",
          compact ? "line-clamp-3 text-[17px]" : "line-clamp-2 text-[20px]",
          "leading-snug",
          "[&_em]:italic",
        )}
      >
        <Link
          prefetch={linkPrefetch()}
          to={`/blogs/${post.slug}`}
          className="outline-none after:absolute after:inset-0 after:rounded-3xl after:content-['']"
        >
          {post.title}
        </Link>
      </h3>

      <p
        className={cn(
          "m-0 line-clamp-3 text-ink-3",
          compact ? "text-[14px]" : "text-[15px]",
          "leading-relaxed",
        )}
      >
        {post.lede}
      </p>

      <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-[13px] text-ink-3">
        <span>{post.readingMinutes} min read</span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-rush transition-[gap] group-hover:gap-2">
          Read
          <Icon icon={ArrowRightIcon} size={14} />
        </span>
      </div>
    </article>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return kenyaDate(d, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export { BlogCard, formatDate };
