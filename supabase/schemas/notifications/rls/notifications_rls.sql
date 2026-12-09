-- ===================================================
-- ACCESS: notifications (owner, 2026-11-30)
-- ===================================================
-- notification_kinds:       anyone signed in reads the catalogue (words for
--                           the preferences page); no client writes.
-- notifications:            the person told reads their own; no client
--                           writes (private.notify; marked read through
--                           mark_notifications_read).
-- notification_preferences: the person reads their own; writes through
--                           set_notification_preference.
-- notification_scopes:      the person reads their own; writes through
--                           set_notification_scope.
-- outbound_emails:          no client reads or writes (queued by the SQL
--                           that makes a change; sent by the Edge Function
--                           with the service role).
-- Grants: anon: none; authenticated: SELECT on the first four.
alter table public.notification_kinds enable row level security;
alter table public.outbound_emails enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_scopes enable row level security;

create policy "outbound_emails: clients no access"
  on public.outbound_emails for all to anon, authenticated
  using (false) with check (false);

create policy "notification_kinds: signed-in read"
  on public.notification_kinds for select to authenticated
  using (true);

create policy "notifications: own read"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy "notification_preferences: own read"
  on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notification_scopes: own read"
  on public.notification_scopes for select to authenticated
  using (user_id = (select auth.uid()));
