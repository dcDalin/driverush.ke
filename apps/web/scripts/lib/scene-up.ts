/**
 * Brings one 3D scene block of a lesson preview up, for the scripts that
 * watch or photograph them (the lesson sweep, the lesson stills).
 *
 * A lesson has one canvas (`world3d/scene-host.tsx`), taken by the block
 * whose step comes on screen (`useStepShown` in `world-canvas.tsx`). The
 * preview shows every step at once, so the last scene keeps it and
 * scrolling to another does not hand it over. So this hides the block's
 * step a moment and shows it again, as the player does when it moves to a
 * step, and waits until the scene is ready and holds the canvas (a scene
 * stays ready once it was, so ready alone could be one that lost it).
 */
import type { Locator, Page } from "@playwright/test";

export async function bringSceneUp(page: Page, key: string): Promise<Locator> {
  const frame = page.locator(`[data-still-key="${key}"]`).first();
  // The first scene can be reached before the page has hydrated, when no
  // block watches its step yet: hand it over again until it takes.
  const ready = `[data-still-key="${key}"][data-still-ready] canvas`;
  for (let tries = 1; ; tries += 1) {
    await frame.scrollIntoViewIfNeeded({ timeout: 30_000 });
    await frame.evaluate(async (el) => {
      const step = el.closest("[data-block]");
      if (!step) return;
      step.setAttribute("hidden", "");
      await new Promise((done) => setTimeout(done, 300));
      step.removeAttribute("hidden");
    });
    await frame.scrollIntoViewIfNeeded({ timeout: 30_000 });
    try {
      await page.waitForSelector(ready, {
        timeout: tries < 4 ? 20_000 : 120_000,
      });
      break;
    } catch (error) {
      if (tries >= 4) throw error;
    }
  }
  return frame;
}
