/**
 * A learner's everyday: a reading level of the board course, read card by
 * card and answered on the board (it counts, on the phone and in their
 * progress), and a forgotten password replaced with an emailed code.
 */
import { type Page } from "@playwright/test";

import {
  freshEmail,
  resetPassword,
  signInWithPassword,
  signOut,
  signUp,
} from "../support/flows";
import { serviceDb } from "../support/personas";
import { expect, say, test } from "../support/teach";

/** Reads every card of the open reading level, then answers on the board. */
async function readAndAnswer(page: Page) {
  const next = page.getByRole("button", { name: /^Next card/ });
  const find = page.getByRole("button", { name: /^Find it on the board/ });
  await expect(next.or(find)).toBeVisible();
  while (await next.isVisible()) await next.click();
  await find.click();
  // A wrong pin says what it is and greys out: try the next until it is right.
  const pins = page
    .getByRole("group", { name: "Your answer" })
    .getByRole("button", { disabled: false });
  const done = page.getByText(/^Level \d+ done\.$/);
  for (let i = 0; i < 12 && !(await done.isVisible()); i += 1) {
    await pins.first().click();
    await page.waitForTimeout(300);
  }
  await expect(done).toBeVisible();
}

test(
  "a learner reads a level, answers on the board, and it counts",
  { tag: "@smoke" },
  async ({ page }) => {
    const email = freshEmail("reads");
    await page.goto("/model-town-board");
    await say(page, "Learner", "Makes an account, so progress is kept");
    await signUp(page, email);

    await say(
      page,
      "Learner",
      "Opens level 3, the kerbs: a few cards to read, one at a time",
    );
    await page.goto("/model-town-board/play?level=kerbs");
    await say(
      page,
      "Learner",
      "Reads each card, then finds one of them on the board",
    );
    await readAndAnswer(page);

    await say(
      page,
      "Learner",
      "Level 3 done: kept on the phone, and in their progress for their school",
    );
    // Sent when the phone next sends (30 s after practice, or back online).
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    const db = serviceDb();
    await expect
      .poll(
        async () => {
          const { data: user } = await db
            .from("profiles")
            .select("id")
            .eq("email", email)
            .single();
          const { data } = await db
            .from("learner_level_progress")
            .select("status")
            .eq("user_id", user!.id)
            .eq("level_id", "kerbs");
          return data?.[0]?.status ?? null;
        },
        { timeout: 30_000 },
      )
      .toBe("completed");
  },
);

test("a learner who forgot their password sets a new one with an emailed code", async ({
  page,
}) => {
  const email = freshEmail("forgot");
  await page.goto("/guides");
  await say(page, "Learner", "Has an account, and signs out");
  await signUp(page, email);
  await signOut(page);

  await say(
    page,
    "Learner",
    "Forgot the password: asks for a code by email and sets a new one",
  );
  await resetPassword(page, email, "a-new-password-2026");
  await signOut(page);

  await say(page, "Learner", "Signs in again with the new password");
  await signInWithPassword(page, email, "a-new-password-2026");
});
