-- ===================================================
-- TABLE: push_subscriptions (owner, 2026-12-12)
-- ===================================================
-- A phone or browser that allowed DriveRush's notifications: where its push
-- service takes a message (endpoint) and the keys a message is encrypted
-- with. Written by save_push_subscription (the phone, on Allow) and
-- remove_push_subscription (on Not now in settings, and at sign-out); read
-- by the Edge Function through claim_notification_emails. A push service
-- that answers "gone" deletes it (ack_notification_push); one not seen for
-- 60 days goes in the nightly prune.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The push service's address for this phone (Google's, Apple's,
  -- Mozilla's): https only, and one row per address.
  endpoint text not null unique
    check (endpoint ~ '^https://[^/\s]+/' and length(endpoint) <= 1024),
  -- The phone's public key and secret (base64url), for the encryption.
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_=+/-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_=+/-]{16,32}$'),
  user_agent text check (length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  -- Saved again by the phone (each signed-in visit refreshes it).
  seen_at timestamptz not null default now(),
  -- The last push it took, and failures since (3 in a row: not used).
  last_ok_at timestamptz,
  failures smallint not null default 0 check (failures between 0 and 100)
);

-- A person's phones (the sender's read, the cap of 10).
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, seen_at desc);

comment on table public.push_subscriptions is
  'Phones that allowed notifications: push service endpoint and keys. Written by save/remove_push_subscription only.';
