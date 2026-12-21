-- DealerDesk · Stop logging sign-ins (owner's decision, 21/12/2026: option B).
-- The activity log keeps only things people do to records and settings. Sign-ins were most of its growth.
-- 1. record_login() is removed, so the app can no longer write "signed in" entries.
-- 2. The "signed in" entries already written are deleted. The log is otherwise never changed, so its
--    no-change trigger is switched off for this one delete only, inside this migration's transaction.

drop function if exists public.record_login();

alter table public.activity_log disable trigger activity_log_no_update;
delete from public.activity_log where action = 'login';
alter table public.activity_log enable trigger activity_log_no_update;
