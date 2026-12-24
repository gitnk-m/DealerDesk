-- Staff names: the Admin keeps the list; enquiries and bookings say who handled them.
begin;
\ir _fixtures.sql
select plan(20);

-- The list
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ insert into public.staff_names (id, dealer_id, name) values
  ('47000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-00000000000a', '  Divya   M ') $$, 'Admin adds a staff name');
select is((select name from public.staff_names where id = '47000000-0000-0000-0000-0000000000a3'), 'Divya M', 'The name is tidied');
select throws_ok($$ insert into public.staff_names (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'karthik r') $$,
  '23505', null, 'The same name cannot be added twice');
select throws_ok($$ insert into public.staff_names (dealer_id, name) values ('20000000-0000-0000-0000-00000000000b', 'Sneaky') $$,
  '42501', null, 'Admin cannot add a name to another dealer');
select is((select count(*)::int from public.staff_names), 3, 'Admin sees only their own dealer''s names, hidden ones too');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ insert into public.staff_names (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'Another') $$,
  '42501', null, 'Backoffice cannot add staff names');
with changed as (update public.staff_names set name = 'Renamed' returning 1)
select is((select count(*)::int from changed), 0, 'nor change them');

-- On an enquiry
select tests.login('30000000-0000-0000-0000-0000000000a2');
select lives_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000002',
  null, null, 'phone', public.today_ist(), '47000000-0000-0000-0000-0000000000a1') $$, 'Sale picks who handled a new enquiry');
select is((select s.name from public.enquiries e join public.staff_names s on s.id = e.staff_name_id
            where e.source = 'phone'), 'Karthik R', 'The enquiry keeps the name');
select throws_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000002',
  null, null, 'phone', public.today_ist(), '47000000-0000-0000-0000-0000000000a2') $$,
  '23503', 'Choose a name from your staff list.', 'A hidden name cannot be picked');
select throws_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000002',
  null, null, 'phone', public.today_ist(), '47000000-0000-0000-0000-0000000000b1') $$,
  '23503', 'Choose a name from your staff list.', 'Another dealer''s name cannot be picked');
select lives_ok($$ update public.enquiries set staff_name_id = '47000000-0000-0000-0000-0000000000a3' where id = '60000000-0000-0000-0000-000000000001' $$,
  'The name on an open enquiry can be changed');

-- On a booking
select lives_ok($$ select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Red',
  p_staff_name_id => '47000000-0000-0000-0000-0000000000a1') $$, 'Sale picks who handled the booking');
select is((select s.name from public.bookings b join public.staff_names s on s.id = b.staff_name_id), 'Karthik R', 'The booking keeps the name');
select lives_ok($$ update public.bookings set staff_name_id = '47000000-0000-0000-0000-0000000000a3' $$, 'It can be corrected');
select throws_ok($$ update public.bookings set staff_name_id = '47000000-0000-0000-0000-0000000000a2' $$,
  '23503', 'Choose a name from your staff list.', 'but not to a hidden name');
select tests.login('30000000-0000-0000-0000-0000000000a4');
with changed as (update public.bookings set staff_name_id = null returning 1)
select is((select count(*)::int from changed), 0, 'Backoffice only views bookings');

-- Hiding a name
select tests.login('30000000-0000-0000-0000-0000000000a1');
update public.staff_names set deleted_at = now() where id = '47000000-0000-0000-0000-0000000000a3';
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select s.name from public.bookings b join public.staff_names s on s.id = b.staff_name_id), 'Divya M', 'A hidden name stays on past records');
select lives_ok($$ update public.bookings set expected_delivery_on = public.today_ist() + 1 $$, 'and those records can still be changed');
select tests.login(null);
select ok(not has_function_privilege('anon', 'public.create_enquiry(uuid, jsonb, uuid, uuid, text, text, date, uuid)', 'execute')
      and not has_function_privilege('anon', 'public.create_booking(uuid, uuid, text, date, uuid, text, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.notify_role(uuid, text, text, text, text, text, uuid)', 'execute'),
  'The new functions are closed to signed-out users, and the internal one to everyone');

select * from finish();
rollback;
