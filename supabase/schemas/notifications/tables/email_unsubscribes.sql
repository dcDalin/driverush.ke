-- ===================================================
-- email_unsubscribes: addresses that asked for no more email (owner, 2026-12-21)
-- ===================================================
-- One row per address that tapped "Unsubscribe from all emails" in an
-- email, used a mail app's own Unsubscribe button, or turned "Emails from
-- DriveRush" off in notification settings. While the row is there nothing
-- DriveRush sends by email goes to that address: no notification, nudge or
-- follow-up (private.notify, the nudges, the claim), and none of
-- DriveRush's own emails (private.queue_email, the claim) except the few
-- about a school's money and agreement (private.essential_email). Sign-in
-- codes are Supabase Auth's and always go.
--
-- Keyed on the address, not the account: a school's invite to someone
-- with no account is stopped the same way, and a person who changes their
-- email starts with emails on at the new one. No client reads or writes it.
-- ===================================================

create table public.email_unsubscribes (
  email extensions.citext primary key,
  -- How they asked: settings (the switch), link (the email's button),
  -- mail_app (RFC 8058 one-click, the mail app's own Unsubscribe).
  source text not null check (source in ('settings', 'link', 'mail_app')),
  created_at timestamptz not null default now()
);

comment on table public.email_unsubscribes is
  'Addresses that asked for no more DriveRush email (owner, 2026-12-21); only the essential school money and agreement emails still go.';
