-- ===================================================
-- TRIGGERS: billing
-- ===================================================
create or replace trigger learner_subscriptions_set_updated_at
  before update on public.learner_subscriptions
  for each row execute function private.set_updated_at();

create or replace trigger school_subscriptions_set_updated_at
  before update on public.school_subscriptions
  for each row execute function private.set_updated_at();

create or replace trigger school_payment_settings_set_updated_at
  before update on public.school_payment_settings
  for each row execute function private.set_updated_at();

-- A pass's end on its school link (students/functions/current_students.sql):
-- what "current" and "past" students are read by.
create or replace trigger learner_subscriptions_link_pass_end
  after insert or update of status, ends_at on public.learner_subscriptions
  for each row execute function private.on_subscription_link_pass_end();

create or replace trigger school_student_links_pass_end
  before insert or update of status on public.school_student_links
  for each row execute function private.on_link_active_pass_end();
