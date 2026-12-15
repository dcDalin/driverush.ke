# Launch checklist: the one live DriveRush

**Audience: the owner, putting driverush.ke live.** One environment: git
`main`, one Supabase project (`uknkeasnhufgbpmxpcss`, Free), one Netlify
site (owner, 2026-12-08; Netlify since 2026-12-13). Tick a box by editing this file on GitHub
(the pencil) and changing `[ ]` to `[x]`. How a change goes live day to day:
[deploying.md](deploying.md).

## 1. Connect the integrations (once)

- [ ] **Supabase, the project, Settings, Integrations, GitHub**: repository
      `dcDalin/driverush.ke`, working directory `.`, "Deploy to production"
      on, production branch `main`. Leave automatic branching off (Pro).
- [x] **Netlify, the project `driverush-ke`, Build & deploy, Continuous
      deployment**: linked to `dcDalin/driverush.ke`, production branch
      `main` (`netlify.toml` builds `main` only).
- [x] **Netlify, Domain management**: `driverush.ke` (primary) and
      `www.driverush.ke`, with Cloudflare's DNS pointing at Netlify (DNS
      only, no orange cloud) and Netlify's certificate.
- [ ] **Netlify, the team, Usage & billing**: the plan's credits and
      alerts ([deploying.md](deploying.md), Netlify usage).

## 2. The settings

- [ ] `npm run setup:production` in the Terminal panel. It asks for a
      Supabase access token (supabase.com, Account, Access Tokens) and a
      Netlify personal access token (User settings, Applications), then
      once each for:
  - Paystack's live secret key (`sk_live_…`) of DriveRush's business
    (2142058, Gonasi Systems trading as DriveRush; since 2026-12-15)
  - a Resend sending key for `driverush.ke` (`re_…`)
  - Google's "DriveRush" OAuth client id and secret (the one client, also
    used locally)
  - PostHog's project token (`phc_…`)
  - GA's "DriveRush" property (`G-…`)
  - the Meta pixel's number and the TikTok pixel's code

  The first run, before any push, fills Netlify and says the database has
  no schema yet.

## 3. Go live

- [ ] Push `main`. Supabase's log shows the migrations and the Edge
      Function deployed; Netlify's production deploy is Published.
- [ ] `npm run setup:production` again: Realtime, the project secrets
      (the Edge Function's and Auth's), the catalog and the database
      jobs. Auth's settings come with the push (`config.toml`).
- [ ] https://driverush.ke opens the new site.
- [ ] Sign up with your own email, finish `/welcome`.
- [ ] `npm run make-su -- <your email>`; sign out and in again and set up
      the authenticator app. The console opens.
- [ ] `/console/pricing`: the launch offer (`learner_pass`, KES 10, last
      day 31 December). Nothing else creates it.
- [x] **Paystack**, the "Gonasi" business (1556840; DriveRush's until
      2026-12-15, kept for its history and refunds), live mode, Settings,
      API Keys and Webhooks: webhook
      `https://uknkeasnhufgbpmxpcss.supabase.co/functions/v1/payments/webhook`
      (owner, 2026-12-09: Supabase's `payments` function), callback URL
      `https://driverush.ke/pass/done`; the checkout logo is the DriveRush
      icon. Pay once for real (the KES 10 offer): the pass starts once. A
      Starter Business collects at most KES 600,000 without registration
      documents.

## 4. Outside the repo

- [ ] **Google Cloud**, project `driverush`, Google Auth Platform, Clients,
      "DriveRush" (one client for driverush.ke and the local stack):
      origins `https://driverush.ke` and `http://localhost:5730`, redirect
      URIs `https://driverush.ke/auth/callback` (the site runs Google's
      round trip itself, so Google says "to continue to driverush.ke"),
      `http://localhost:5730/auth/callback` and
      `http://localhost:5731/auth/callback`. Branding: app name
      "DriveRush", home page `https://driverush.ke`, authorised domain
      `driverush.ke`. Then Audience, Publish app.
- [ ] **Resend**: `driverush.ke` Verified.
- [x] **DriveRush's own Paystack business** (2142058; owner, 2026-12-15,
      15:36 Nairobi), once approved:
      run `npm run setup:production` and give its `sk_live_` key when
      asked (Supabase alone holds it), set its webhook
      (the `payments` function's, as above) and callback URL, and
      make every school's subaccount again there (a subaccount belongs to
      one business).

## If something goes wrong

- **The site's code needs a migration that has not run yet**: Supabase has
  not finished this push's migrations. Trigger a deploy in Netlify once its
  log is green.
- **Supabase's log fails on a migration**: fix it in a new migration and
  push; never edit one that ran.
- **"cannot be read back (a secret value)"**: a setting was made by hand
  as a secret in Netlify. Delete it there and run setup again.
- **Supabase answers 401 or 404**: the access token is from another
  account. Make it again, signed in to the account that owns the project.
- **A lost authenticator phone**: Supabase, the project, Authentication,
  the user, remove their MFA factor; they set a new one up at next sign-in.
