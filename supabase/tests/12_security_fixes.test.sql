-- Security fixes S4, S5, S6 and S8 (docs/REVIEW.md).
begin;
\ir _fixtures.sql
select plan(12);

-- S6: subscription status only for your own dealer, or for Master ------------
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is(public.subscription_status('20000000-0000-0000-0000-00000000000a'), 'active', 'An executive sees their own dealer''s status');
select is(public.subscription_status('20000000-0000-0000-0000-00000000000b'), 'suspended', 'Another dealer''s status reads as suspended');
select is(public.dealer_access('20000000-0000-0000-0000-00000000000b'), 'blocked', 'So does its access');
select tests.login('10000000-0000-0000-0000-000000000001');
select is(public.subscription_status('20000000-0000-0000-0000-00000000000b'), 'active', 'Master sees any dealer''s status');
select tests.login(null);
select is(public.subscription_status('20000000-0000-0000-0000-00000000000b'), 'active', 'Server code (no signed-in user) sees any dealer''s status');

-- The dealer's own work is unaffected
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.customers), 1, 'An executive still reads their own customers');

-- S5: a disabled login can't edit its own profile ----------------------------
select tests.login(null);
update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000b2';
select tests.login('30000000-0000-0000-0000-0000000000b2');
update public.profiles set full_name = 'Changed While Disabled' where id = '30000000-0000-0000-0000-0000000000b2';
select tests.login(null);
select is((select full_name from public.profiles where id = '30000000-0000-0000-0000-0000000000b2'), 'Exec B', 'A disabled login can''t change its own name');
select tests.login('30000000-0000-0000-0000-0000000000a2');
update public.profiles set full_name = 'Exec One Renamed' where id = '30000000-0000-0000-0000-0000000000a2';
select tests.login(null);
select is((select full_name from public.profiles where id = '30000000-0000-0000-0000-0000000000a2'), 'Exec One Renamed', 'An active login still can');

-- S8: the trigger function can't be called directly -------------------------
select ok(not has_function_privilege('authenticated', 'public.check_retail_active()', 'execute'), 'Signed-in users can''t call check_retail_active()');
select ok(not has_function_privilege('anon', 'public.check_retail_active()', 'execute'), 'Signed-out users can''t either');

-- S4: ending a login's sessions -----------------------------------------------
insert into auth.sessions (user_id) values ('30000000-0000-0000-0000-0000000000a2'), ('30000000-0000-0000-0000-0000000000a2'), ('30000000-0000-0000-0000-0000000000a3');
select is(public.end_user_sessions('30000000-0000-0000-0000-0000000000a2'), 2, 'end_user_sessions() ends every session of that login only');
select ok(not has_function_privilege('authenticated', 'public.end_user_sessions(uuid)', 'execute'), 'Only the server can end sessions');

select * from finish();
rollback;
