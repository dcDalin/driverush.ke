# Accounts, the sign-in wall and profiles

Owner, 2026-12-04: DriveRush is fully a SaaS. Nobody practises signed out.
Every product page needs an account and a finished profile, and the
marketing and SEO pages stay public and indexed. The trade is a harder first
step for a visitor against a simpler codebase (one kind of learner, no guest
progress) and a learner who is easier to upsell.

## The wall

Every product page sits under the `signed-in` layout
(`app/routes/layouts/signed-in.tsx`), used twice in `app/routes.ts`: inside
the site's frame (`signed-in-site`) and around the full-screen pages and the
dashboards (`signed-in-app`). Its middleware, `signedInMiddleware` in
`app/lib/auth/gate.server.ts`, runs once per request, documents and data
requests alike:

| Who                   | Gets                                                         |
| --------------------- | ------------------------------------------------------------ |
| Signed out            | A redirect to `/sign-in?next=<the page>`                     |
| Signed in, no profile | A redirect to `/welcome?next=<the page>`                     |
| Signed in, onboarded  | The page; loaders read the person with `signedInOf(context)` |

The answer is never kept by a cache (`privatePage`), and the layout has a
loader so a move from a public page to a product page always asks the server.
Its data (`useMe()` in `app/lib/auth/use-me.ts`) is the person's name,
username and privacy.

| Behind the wall                                       | Public                                                                                             |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/home`, `/learn`, `/theory` and its lessons          | `/` (the landing page), `/about`, `/privacy`, `/terms`, `/credits`                                 |
| `/model-town-board/play`, `/levels`, `/learn/:lesson` | `/model-town-board` and its guides                                                                 |
| `/road-signs/pelican`, `/road-signs/3d`               | `/road-signs`, its class pages and every sign's page                                               |
| `/leaderboard`, `/pass`, `/account/*`, `/school`      | `/guides`, `/ntsa-test`, `/driving-schools-kenya`, `/blogs`, `/derevaprep-alternative`, `/schools` |
| `/school/:schoolId`, `/console`                       | `/s` (shared results), `/i/:code` (invite links), the account pages                                |

`app/lib/auth/gate-first.test.ts` keeps both columns true. `/:username` sits
outside the wall so an address nothing answers is a plain 404, and asks for
sign-in only for a name someone could have. "Stop these emails"
(`/account/notifications/stop`) and "Unsubscribe from all emails"
(`/account/notifications/unsubscribe`) stay public: their signed links say
who.

`/` is one prerendered file for everyone: a head script
(`app/lib/auth/signed-in-script.ts`) sends a visitor with a session cookie to
`/home` before it paints. Product pages are rendered on request and never
prerendered (`app/lib/prerender-paths.ts`), and kept out of shared caches
(`private-answers.server.ts`).

The wall reads verified claims (`getClaims` checks the token's signature,
not that the account still exists). An account that is gone (deleted, or a
local `db:seed`/`db:reset` under a live session) keeps a token that checks
out, so the wall ends that session on the device before sending it to sign
in (`app/lib/auth/gate.server.ts`); otherwise `/sign-in` would take it for
signed in and send it back, round and round (`ERR_TOO_MANY_REDIRECTS`).
Cookies on `localhost` are shared by every port, so after a local reseed
one page behind the wall on a server with this fix clears it for all.

Offline, the pages behind the wall are the account's own: the service worker
(`public/sw.js`) installs on a visitor's first page, before they sign in, and
keeps no page that ended at sign-in. Once someone is signed in the app asks it
to save them (`savePrivatePages`, the "save-private" message: the game's page
and `/home`), and signing out forgets them ("clear-private").

## The account pages

Server actions on their own pages (`app/routes/auth/`), not a sheet, each a
`useServerForm` with the honeypot and the same zod schema on both sides
(`app/schemas/auth.ts`). The calls are `app/database/auth/sign-in.ts` with the
request's client, so the session's cookies go back on the answer, and a
finished sign-in loads the whole page again at `next` (`redirectDocument`) so
the browser's Supabase client reads the new session.

| Page                | Does                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `/sign-in`          | Google first, then email and password; an unconfirmed account gets a new code               |
| `/sign-up`          | Google, or email and password; the code goes to the email                                   |
| `/sign-up/confirm`  | The 6-digit code; "Send a new code"                                                         |
| `/forgot-password`  | Emails a code; says the same whether or not the email has an account                        |
| `/reset-password`   | The code and the new password in one step, then a password sign-in (staff keep their roles) |
| `/sign-in/two-step` | Staff only: the authenticator's 6-digit code, set up first time with a QR code              |
| `/auth/google`      | Starts Google's round trip on the server (state, nonce, PKCE)                               |
| `/auth/callback`    | Swaps Google's code for an ID token, and that for a session, then `next`                    |
| `/sign-out`         | Ends the session, then `/`; the phone's progress and saved pages are cleared                |
| `/welcome`          | Onboarding: name, username, public or private                                               |

The address a code went to rides between pages in a signed, httpOnly cookie
(`dr_pending_email`, an hour; `app/lib/auth/auth-flow.server.ts`), never the
URL. `next` is always made safe (`safe-next.ts`).

Google's round trip is the site's own (owner, 2026-12-09;
`app/lib/auth/google.server.ts`): the browser goes to Google and comes back
to `/auth/callback` on our address, so Google's page says "to continue to
driverush.ke", not the Supabase project's address. The trip's state, nonce,
PKCE verifier and `next` ride in a signed, httpOnly cookie (`dr_google`, ten
minutes, one try). The server swaps the code for Google's ID token with
`GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_SECRET`, and Supabase Auth makes
the session from it (`signInWithGoogleToken`; the same `oauth` session as
before, so staff roles count). The Google client needs
`<origin>/auth/callback` as a redirect URI for every origin that signs in.

## Two-step sign-in for staff (owner, 2026-12-06)

DriveRush staff (su and admin) give a second step after their password or
Google: the 6-digit code from an authenticator app (TOTP, Supabase Auth's
MFA; `[auth.mfa.totp]` in `supabase/config.toml`). A staff role counts only
on a session that gave it (`aal2`): `private.signed_in_for_staff` (every
`is_staff` check) and the access-token hook's `user_role` claim both ask
for it, so a password alone, or an emailed code, plays as a plain user.
Learners and school owners and admins are never asked.

- After any sign-in (`nextAfterSignIn`), an account holding a staff role
  goes to `/sign-in/two-step?next=` (`app/routes/auth/two-step.tsx`,
  `app/database/auth/two-step.ts`). The first time it sets the app up:
  "Set up" shows a QR code and the key as text, and the first code finishes
  it. The console's gate sends anyone who skipped it there too (state
  `two-step`).
- A lost phone: another su removes the person's factor in the Supabase
  dashboard (Authentication, the user, MFA factors); they set a new one up
  at their next sign-in.
- Locally the two demo staff (and `SEED_SU_EMAIL`'s su) have an
  authenticator on a fixed secret, `DRIVERUSHLOCALSTAFFTWOSTEP234567`
  (`test/support/totp.ts`): add it to an app once to sign in by hand. The
  seeds, the tests and the e2e helpers make its codes
  (`completeTwoStep`, `passTwoStep`). Nothing with a known secret is ever
  on the live project.

## Emails

Supabase Auth sends the codes and the security notice: Mailpit locally
(`http://127.0.0.1:54724`), Resend SMTP on the live project
(`supabase/config.toml`'s `[remotes.production]` block, its password a
project secret). Every one is a React Email component
(`supabase/functions/_shared/emails/code.tsx`: `AUTH_EMAILS` for the codes,
`AUTH_NOTICES` for "Your password was changed"), built into
`supabase/templates/` by `npm run emails:build`; `app/emails/auth-templates.test.ts`
fails if a file drifts. A push to `main` carries them to the live project
(Supabase's GitHub integration applies `config.toml`;
[deploying.md](deploying.md)).

## Onboarding and the profile

Right after sign-up, `/welcome` asks:

- **Name**: Google's is filled in. 2 to 80 characters, a letter, no email,
  link or phone number (`private.valid_full_name`).
- **Username**: one is suggested. 3 to 20 of `a-z`, `0-9` and `_`, with a
  letter, not reserved, one per person whatever its case (`citext`).
  The box says whether it is free as it is typed (`/api/username-available`).
- **Public or private.**

The rules live in `supabase/schemas/_private/usernames.sql` and are mirrored
in `app/lib/profile/username.ts`; the parity test reads the SQL. The reserved
list holds every first part of an address in `routes.ts` (a profile lives at
`/<username>`), which the same test checks.

`profiles` gains `username`, `is_private`, `onboarded_at` and
`username_changed_at`. No client writes the table: the functions do, with the
rules.

| Function                                    | Who        | What                                                                    |
| ------------------------------------------- | ---------- | ----------------------------------------------------------------------- |
| `my_profile()`                              | the person | Their own: name, username, privacy, onboarded (the wall reads it)       |
| `username_available(name)`                  | signed in  | `ok`, `taken`, `invalid` or `reserved`                                  |
| `complete_onboarding(name, username, priv)` | the person | All three, once                                                         |
| `update_my_profile(name, username, priv)`   | the person | Settings; null leaves a field; a new username frees the old one at once |
| `profile_by_username(name)`                 | signed in  | The profile page, masked when private (below)                           |

`/account/settings` changes the three, sets a new password (with the one they
have now; a Google account sets its first through "Forgot your password") and
signs out.

## Who sees a name

| Viewer                                                   | A public learner                           | A private learner             |
| -------------------------------------------------------- | ------------------------------------------ | ----------------------------- |
| Another learner, on a leaderboard                        | `@username`, linked to their profile       | A lock and `m****`, no link   |
| Another learner, at `/<username>`                        | Name, picture, points, places, school      | "This profile is private"     |
| The learner themselves                                   | Everything                                 | Everything                    |
| Owner or admin of a school they are a current student of | Everything, and the full name on its board | Everything, and the full name |
| DriveRush staff                                          | Everything                                 | Everything                    |

A school's roster, dashboard and CSV always show the full name and email
(`school_student_progress`); the student page shows the username too. The
mask is `private.mask_username` (first letter and four asterisks, the same
length for every name) and is applied in the database, so a private username
never reaches another learner's phone. `private.can_see_learner` decides who
sees through it.

## Analytics

PostHog knows a learner by their account id (`app/lib/analytics-identity.ts`:
`identify` once signed in, `reset` on sign-out), never an email or a name.
`sign_up_submitted` and `onboarding_submitted` mark the funnel, and
`sign_up_completed` (GA's `sign_up`) counts an account once `/welcome`
went through (`app/lib/sign-up-beacon.ts`).

## Seeds

Every seeded account is onboarded, as real accounts are: the fixture's
personas with the usernames in `supabase/seeds/local_demo.sql` (Esther is
private; Gift is signed up but not onboarded, for `/welcome`), the demo
seed's people by `seed/src/steps/profiles.ts` (about one learner in seven
private), and test personas
(`tests.make_persona`, `makeAccount`) unless a test asks otherwise.

## Tests

- pgTAP `supabase/tests/database/profiles.test.sql` (rules, onboarding,
  settings, who sees a private profile) and `leaderboards.test.sql` (masks).
- Route tests `test/routes/accounts.test.ts` (sign-in, reset, welcome,
  profiles) and `test/routes/leaderboard.test.ts` (the wall, settings).
- `app/lib/auth/gate-first.test.ts` (the wall's map),
  `app/lib/profile/username.test.ts` (parity with the SQL).
- Playwright: `e2e/specs/sign-in.spec.ts` and `e2e/specs/personas/guest-and-gates.spec.ts`.
- Two-step: `test/db/two-step.test.ts` (the token and the database before
  and after the code, setting one up), the pgTAP checks in
  `security_permission_gaps.test.sql`, `test/seed/totp.test.ts` (RFC 6238
  vectors) and the console journey in `e2e/specs/console.spec.ts`.
