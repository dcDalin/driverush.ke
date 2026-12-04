/**
 * A learner invites a friend (owner, 2026-12-03): "when an invited friend
 * buys a pass, the inviter gets 7 free days". Learner A copies their link;
 * friend B opens it, is welcomed, makes an account (the invite is recorded
 * once, at sign-up) and buys a pass on Paystack (the stand-in); A's page
 * shows one friend joined, one who paid, and 7 days earned.
 */
import type { Page } from "@playwright/test";

import { boardLoaded, freshEmail, open, signUp } from "../../support/flows";
import { expect, test } from "../../support/personas";
import { payOnPaystack } from "../../support/school-flows";
import { say } from "../../support/teach";

/** One of the three numbers on /account/invites, by its label. */
function tally(page: Page, label: string) {
  return page
    .locator("dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })
    .locator("dd");
}

test("a friend who signs up from the link and buys a pass earns the inviter 7 days", async ({
  person,
  db,
}) => {
  const inviter = await person();
  const inviterEmail = freshEmail("inviter");
  await open(inviter, "/guides");
  await say(inviter, "Learner", "Makes an account, then opens Invite friends");
  await signUp(inviter, inviterEmail);
  await open(inviter, "/account/invites");
  const field = inviter.getByRole("textbox", { name: "Your invite link" });
  await expect(field).toHaveValue(/\/i\/[2-9A-HJKMNP-Z]{8}$/);
  const link = new URL(await field.inputValue());
  await inviter.getByRole("button", { name: "Copy link" }).click();
  await expect(tally(inviter, "Joined")).toHaveText("0");

  const friend = await person();
  const friendEmail = freshEmail("invited");
  await say(
    friend,
    "Friend",
    "Opens the link: DriveRush says a friend sent it",
  );
  await open(friend, link.pathname);
  await expect(friend).not.toHaveURL(/\/i\//);
  await expect(
    friend.getByText("A friend invited you to DriveRush"),
  ).toBeVisible();

  await say(
    friend,
    "Friend",
    "Makes an account: the invite is recorded, once, with the inviter's name",
  );
  await open(friend, "/guides");
  await signUp(friend, friendEmail);
  await expect(
    friend.getByText(/You joined through .*'s invite\./),
  ).toBeVisible();
  const { data: friendRow } = await db
    .from("profiles")
    .select("referred_by")
    .eq("email", friendEmail)
    .single();
  const { data: inviterRow } = await db
    .from("profiles")
    .select("id")
    .eq("email", inviterEmail)
    .single();
  expect(friendRow?.referred_by).toBe(inviterRow?.id);

  await say(friend, "Friend", "Buys their own pass on Paystack");
  await open(friend, "/pass");
  await friend.getByRole("button", { name: "Pay KES 1,200" }).click();
  await payOnPaystack(friend);

  await say(
    inviter,
    "Learner",
    "Their page: one friend joined, one got a pass, 7 days earned",
  );
  await inviter.reload();
  await expect(tally(inviter, "Joined")).toHaveText("1");
  await expect(tally(inviter, "Got a pass")).toHaveText("1");
  await expect(tally(inviter, "Days earned")).toHaveText("7");
  await expect(
    inviter
      .getByRole("list", { name: "Friends you invited" })
      .getByText(/Got a pass: \+7 days/),
  ).toBeVisible();

  // The 7 days are a pass of their own: the full course is open.
  await open(inviter, "/model-town-board/play?level=drive-left");
  await boardLoaded(inviter);
  await expect(
    inviter.getByText("Turn left").filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(
    inviter.getByRole("dialog", { name: /needs a pass/ }),
  ).toHaveCount(0);
});
