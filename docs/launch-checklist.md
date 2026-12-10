# Launch checklist: the one live DriveRush

**Audience: the owner, putting driverush.ke live.** One environment: git
`main`, one Supabase project (`uknkeasnhufgbpmxpcss`, Free), Vercel's
Production (owner, 2026-12-08). Tick a box by editing this file on GitHub
(the pencil) and changing `[ ]` to `[x]`. How a change goes live day to day:
[deploying.md](deploying.md).

## 1. Connect the integrations (once)

- [ ] **Supabase, the project, Settings, Integrations, GitHub**: repository
      `dcDalin/driverush.ke`, working directory `.`, "Deploy to production"
      on, production branch `main`. Leave automatic branching off (Pro).
- [ ] **Supabase, the organisation, Integrations, Vercel**: connect the
      project to Vercel's `driverush-ke`, Production only, no public prefix.
      Vercel then holds `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and
      `SUPABASE_SECRET_KEY`.
- [ ] **Vercel, the project, Settings, Git**: connected to
      `dcDalin/driverush.ke`, production branch `main` (`vercel.json`
      deploys `main` only).
- [ ] **Vercel, the team, Settings, Billing**: on Pro (owner, 2026-12-10).
      Spend Management: a budget of $40 with emails at 50, 75 and 100
      percent, and "Pause production deployments" off, so the site never
      stops for a bill. [deploying.md](deploying.md), Vercel Pro.
- [ ] **Vercel, the project, Analytics and Speed Insights**: enable both
      ([analytics.md](analytics.md)).

## 2. The settings

- [ ] `npm run setup:production` in the Terminal panel. It asks for a
      Supabase access token (supabase.com, Account, Access Tokens) and a
      Vercel token (Account Settings, Tokens), then once each for:
  - Paystack's live secret key (`sk_live_…`) of the "Gonasi" business
    (1556840), handed over to DriveRush until DriveRush's own business is
    approved (owner, 2026-12-08)
  - a Resend sending key for `driverush.ke` (`re_…`)
  - Google's "DriveRush" OAuth client id and secret (the one client, also
    used locally)
  - PostHog's project token (`phc_…`)
  - GA's "DriveRush" property (`G-…`)
  - the Meta pixel's number and the TikTok pixel's code

  The first run, before any push, fills Vercel and says the database has
  no schema yet.

## 3. Go live

- [ ] Push `main`. Supabase's log shows the migrations and the Edge
      Function deployed; Vercel's Production deployment is Ready.
- [ ] `npm run setup:production` again: Realtime, the project secrets
      (the Edge Function's and Auth's), the catalog and the database
      jobs. Auth's settings come with the push (`config.toml`).
- [ ] https://driverush.ke opens the new site.
- [ ] Sign up with your own email, finish `/welcome`.
- [ ] `npm run make-su -- <your email>`; sign out and in again and set up
      the authenticator app. The console opens.
- [ ] `/console/pricing`: the launch offer (`learner_pass`, KES 10, last
      day 31 December). Nothing else creates it.
- [ ] **Paystack**, the "Gonasi" business (1556840), live mode, Settings,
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
- [ ] **DriveRush's own Paystack business** (2142058), once approved:
      run `npm run setup:production` and give its `sk_live_` key when
      asked (Supabase alone holds it), set its webhook
      (the `payments` function's, as above) and callback URL, and
      make every school's subaccount again there (a subaccount belongs to
      one business).

## If something goes wrong

- **The Vercel build fails on the catalog push**: Supabase has not finished
  this push's migrations yet. Redeploy once its log is green.
- **Supabase's log fails on a migration**: fix it in a new migration and
  push; never edit one that ran.
- **"cannot be read back (a sensitive value)"**: a setting was made by hand
  as Sensitive in Vercel. Delete it there and run setup again.
- **Supabase answers 401 or 404**: the access token is from another
  account. Make it again, signed in to the account that owns the project.
- **A lost authenticator phone**: Supabase, the project, Authentication,
  the user, remove their MFA factor; they set a new one up at next sign-in.
