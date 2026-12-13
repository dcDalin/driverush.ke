/**
 * The pen test's browser half (the rest is `npm run test:security`):
 * sign-in never sends anyone to another site, pages refuse to be framed,
 * a post from another site is refused, and an owner meets only their own
 * school.
 */
import { DEMO_PASSWORD, ready } from "../../support/flows";
import { expect, schoolId, test } from "../../support/personas";
import { say } from "../../support/teach";

test("the sign-in return never leaves the site", async ({ page, baseURL }) => {
  await say(
    page,
    "Attacker",
    "Sends a sign-in link that would return to another site",
  );
  const evil = [
    "//evil.test",
    "/\\evil.test",
    "/%5Cevil.test",
    "javascript:alert(1)",
  ];
  for (const next of evil) {
    // Google's return with no code: it stays here and offers sign-in.
    await page.goto(`/auth/callback?next=${encodeURIComponent(next)}`);
    expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
    await expect(
      page.getByRole("link", { name: "Back to sign in" }),
    ).toHaveAttribute("href", "/sign-in");
  }
  // Signing in with such a `next` lands at home, on this site.
  await page.goto(`/sign-in?next=${encodeURIComponent(evil[0]!)}`);
  await ready(page);
  await page.getByLabel("Email").fill("amina@learner.test");
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname !== "/sign-in");
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  expect(new URL(page.url()).pathname).toBe("/home");
});

// A page rendered on request: prerendered pages (`/guides`) are files the
// build's server sends as they are, and get these headers from netlify.toml
// (test/security/edges.test.ts holds the two lists equal).
const RENDERED_PAGE = "/driving-schools-kenya";

test("pages say how they may be used: no framing, no sniffing", async ({
  request,
}) => {
  const res = await request.get(RENDERED_PAGE);
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["content-security-policy-report-only"]).toContain(
    "frame-ancestors 'none'",
  );
});

test("a post from another site is refused", async ({ request }) => {
  // A page's action: React Router's own origin check answers first (400).
  await say(
    null,
    "Attacker",
    "Posts to DriveRush's pages from another site: refused",
  );
  const page = await request.post("/pass", {
    headers: { Origin: "https://evil.test" },
    form: { intent: "buy", plan: "learner_pass" },
  });
  expect([400, 403]).toContain(page.status());
  // A resource route: DriveRush's own check (`sameOriginPosts`, 403).
  const api = await request.post("/api/me/school-invites", {
    headers: { Origin: "https://evil.test" },
    form: { intent: "join", linkId: "00000000-0000-0000-0000-000000000000" },
  });
  expect(api.status()).toBe(403);
  expect(await api.text()).toContain("must come from DriveRush");
});

test("an owner meets only their own school", async ({ as }) => {
  const topgear = await schoolId("topgear");
  const owner = await as("owner@heltz.test");
  await say(
    owner,
    "Owner",
    "Tries another school's dashboard: nothing there for them",
  );
  for (const page of ["", "/students", "/money", "/passes"]) {
    await owner.goto(`/school/${topgear}${page}`);
    await expect(
      owner.getByRole("heading", { name: "Not your school" }),
    ).toBeVisible();
  }
});

test("an answer about a person is never kept by a shared cache", async ({
  as,
}) => {
  const owner = await as("owner@heltz.test");
  await owner.goto("/guides");
  const res = await owner.request.get(
    "/api/me/places.data?_routes=routes%2Fapi%2Fme.places",
  );
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  const page = await owner.request.get(RENDERED_PAGE);
  expect(page.headers()["cache-control"]).toBe("private, no-store");
});
