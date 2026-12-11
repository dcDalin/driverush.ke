-- Tags decide a learner's channel (owner, 2026-12-11; docs/analytics.md,
-- First touch): a paid medium from Meta or TikTok is that network's ad, any
-- other tag a campaign; untagged, a ttclid is a TikTok ad and an fbclid is
-- direct (Facebook adds it to every outbound tap, posts and bios too).
-- `tiktok` is reserved: driverush.ke/tiktok is the bio's tagged short link.
SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.acquisition_channel (
  p_row public.learner_acquisition
)
  RETURNS text
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
  select case
    when p_row.user_id is null then 'direct'
    when p_row.utm_source in ('facebook', 'instagram', 'meta', 'fb', 'ig')
      and p_row.utm_medium ~ '(paid|cpc|ads|ppc)' then 'ads_meta'
    when p_row.utm_source = 'tiktok'
      and p_row.utm_medium ~ '(paid|cpc|ads|ppc)' then 'ads_tiktok'
    when p_row.utm_source is not null then 'campaign'
    when p_row.click_id = 'ttclid' then 'ads_tiktok'
    else 'direct'
  end;
$function$;

CREATE OR REPLACE FUNCTION private.reserved_usernames()
  RETURNS text[]
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
  select array[
    -- addresses (app/routes.ts; the parity test checks every one is here)
    'about', 'account', 'api', 'auth', 'blogs', 'console', 'courses', 'credits',
    'design', 'guides', 'home', 'learn', 'leaderboard', 'ntsa', 'pass', 'practice',
    'privacy', 'school', 'start', 'theory', 'tools', 'welcome', 'signin', 'signup', 'signout',
    'tiktok',
    -- kept for later pages and for names that pretend to be us
    'admin', 'administrator', 'app', 'assets', 'billing', 'blog', 'board', 'contact',
    'dashboard', 'driverush', 'driverushke', 'driving', 'email', 'explore', 'faq',
    'help', 'invite', 'invites', 'join', 'legal', 'login', 'logout', 'mail', 'moderator',
    'news', 'notifications', 'null', 'offline', 'official', 'owner', 'payments',
    'pricing', 'profile', 'register', 'root', 'schools', 'search', 'security',
    'settings', 'share', 'signs', 'staff', 'static', 'support', 'system', 'team',
    'terms', 'test', 'undefined', 'user', 'users', 'www'
  ]::text[];
$function$;
