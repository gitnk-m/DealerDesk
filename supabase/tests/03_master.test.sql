-- Master screens: dealer list, dealer changes, and Master visits hidden from dealers.
begin;
\ir _fixtures.sql
select plan(17);

-- Master
select tests.login('10000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.master_dealer_list()), 2, 'Master lists every dealer');
select is((select (admins, executives)::text from public.master_dealer_list() where name = 'Dealer A Motors'),
  '(1,2)', 'Dealer A has 1 admin and 2 executives');
select is((select status from public.master_dealer_list() where name = 'Dealer A Motors'), 'active', 'Status comes with the list');

select lives_ok(
  $$ insert into public.dealers (id, name, city, is_trial, subscription_start, subscription_end)
     values ('20000000-0000-0000-0000-00000000000c', 'Dealer C Motors', 'Chennai', true, public.today_ist(), public.today_ist() + 60) $$,
  'Master adds a dealer');
select is((select (status, admins, executive_limit)::text from public.master_dealer_list() where name = 'Dealer C Motors'),
  '(trial,0,5)', 'New trial dealer: trial, no admins yet, executive limit 5');

update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000b2';
select is((select executives from public.master_dealer_list() where name = 'Dealer B Motors'), 0,
  'A disabled executive is not counted');

update public.dealers set suspended = true where id = '20000000-0000-0000-0000-00000000000b';
select is((select status from public.master_dealer_list() where name = 'Dealer B Motors'), 'suspended', 'Master suspends a dealer');
select ok(exists (select 1 from public.activity_log
                  where dealer_id = '20000000-0000-0000-0000-00000000000b' and action = 'subscription_changed'),
  'Suspending is logged');

select lives_ok($$ select public.master_open_dealer('20000000-0000-0000-0000-00000000000a') $$, 'Master opens a dealer');
select is((select count(*)::int from public.activity_log
           where dealer_id = '20000000-0000-0000-0000-00000000000a' and action = 'master_access'), 1,
  'Master sees their visit in the log');

-- Admin A
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.activity_log where action = 'master_access'), 0,
  'Admin does not see Master visits');
select ok((select count(*) from public.activity_log) > 0, 'Admin still sees the rest of their log');
select throws_ok($$ select * from public.master_dealer_list() $$, '42501', 'Only DealerDesk staff can do this.',
  'Admin cannot list dealers');
select throws_ok($$ select public.master_open_dealer('20000000-0000-0000-0000-00000000000a') $$, '42501', null,
  'Admin cannot log a Master visit');
select throws_ok(
  $$ insert into public.dealers (name, subscription_end) values ('Fake Dealer', public.today_ist() + 365) $$,
  '42501', null, 'Admin cannot add a dealer');
with changed as (update public.dealers set subscription_end = subscription_end + 365 returning 1)
select is((select count(*)::int from changed), 0, 'Admin cannot extend their own subscription');

-- Admin B (suspended dealer) cannot see dealer A's log either
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.activity_log where dealer_id = '20000000-0000-0000-0000-00000000000a'), 0,
  'Another dealer''s admin sees none of dealer A''s log');

select * from finish();
rollback;
