import { describe, expect, it, vi } from "vitest";

import { loadBodiesFor, mdxBodies, slugAfter } from "./mdx-bodies";

describe("MDX bodies before hydration", () => {
  it("reads one slug after the prefix, and nothing else", () => {
    const file = (slug: string) => `../blogs/${slug}.mdx`;
    expect(slugAfter("/blogs/a-post", "/blogs/", file)).toBe(
      "../blogs/a-post.mdx",
    );
    expect(slugAfter("/blogs/a-post/", "/blogs/", file)).toBe(
      "../blogs/a-post.mdx",
    );
    expect(slugAfter("/blogs/", "/blogs/", file)).toBeUndefined();
    expect(slugAfter("/blogs", "/blogs/", file)).toBeUndefined();
    expect(slugAfter("/blogs/a/b", "/blogs/", file)).toBeUndefined();
    expect(slugAfter("/help/a-post", "/blogs/", file)).toBeUndefined();
  });

  it("loads the body a path shows, only that one, and never rejects", async () => {
    const shown = vi.fn(() => Promise.resolve({ default: () => null }));
    const other = vi.fn(() => Promise.resolve({ default: () => null }));
    const broken = vi.fn(() => Promise.reject(new Error("offline")));
    const bodies = mdxBodies(
      { "/t/shown": shown, "/t/other": other, "/t/broken": broken },
      { fileFor: (pathname) => pathname },
    );

    await loadBodiesFor("/t/shown");
    expect(shown).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    // Loaded once: the page's first render has it without a wait.
    await bodies.load("/t/shown");
    expect(shown).toHaveBeenCalledTimes(1);

    await expect(loadBodiesFor("/t/broken")).resolves.toBeDefined();
    await expect(loadBodiesFor("/t/none")).resolves.toBeDefined();
  });
});
