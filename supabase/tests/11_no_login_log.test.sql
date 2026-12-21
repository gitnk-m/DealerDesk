-- Sign-ins are not logged, and the activity log is still unchangeable after the clean-up.
begin;
\ir _fixtures.sql
select plan(3);

select hasnt_function('public', 'record_login', 'record_login() is gone');
select is((select count(*)::int from public.activity_log where action = 'login'), 0, 'No sign-in entries are left');
insert into public.activity_log (dealer_id, action, entity_type, summary)
  values ('20000000-0000-0000-0000-00000000000a', 'test', 'dealer', 'x');
select throws_ok($$ delete from public.activity_log where action = 'test' $$, null, null,
  'The log''s no-change trigger is back on');

select * from finish();
rollback;
