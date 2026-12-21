-- A retail closes its enquiry as Retailed; a customer return adds to its history.
-- Service follow-ups (call again, done, skipped) and the Admin's reminder window.
begin;
\ir _fixtures.sql
select plan(24);

-- Admin A receives a bike; Exec One books it from enquiry 1 and retails it
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-0000000000f8', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50SVC0000001', 'JF50S000001', public.today_ist() - 60);
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                             'Pearl White', null, '70000000-0000-0000-0000-0000000000f8');
select is((select status from public.enquiries where id = '60000000-0000-0000-0000-000000000001'), 'booked',
  'Before retail the enquiry is Booked');
select lives_ok($$ select public.record_retail((select id from public.bookings where vehicle_id = '70000000-0000-0000-0000-0000000000f8'),
                            'INV-S1', public.today_ist() - 40, 'cash', p_details => tests.details()) $$, 'Exec retails the booking');
create temp table s1 as select id from public.retails where invoice_no = 'INV-S1';
grant select on s1 to authenticated;

select is((select status from public.enquiries where id = '60000000-0000-0000-0000-000000000001'), 'retailed',
  'After retail the enquiry is Retailed');
select is((select note from public.follow_ups where enquiry_id = '60000000-0000-0000-0000-000000000001' and outcome = 'retailed'),
  format('Retailed: invoice INV-S1, %s', to_char(public.today_ist() - 40, 'DD/MM/YYYY')),
  'The enquiry history shows the retail');
select throws_ok($$ update public.enquiries set next_follow_up_on = public.today_ist() where id = '60000000-0000-0000-0000-000000000001' $$,
  '42501', 'This enquiry is closed and can''t be changed.', 'A retailed enquiry cannot be edited');

-- Services: the first one (30 days) is overdue, the second is upcoming
create temp table sv as
  select id, seq from public.vehicle_services where retail_id = (select id from s1);
grant select on sv to authenticated;
select is((select status from public.vehicle_services_view where id = (select id from sv where seq = 1)), 'overdue',
  'The 1st service is overdue');

select throws_ok($$ select public.log_service_follow_up((select id from sv where seq = 1), 'Called', 'follow_up', public.today_ist() - 1) $$,
  '23514', 'Pick the date of the next follow-up (today or later).', 'Next call date cannot be in the past');
select lives_ok($$ select public.log_service_follow_up((select id from sv where seq = 1), 'Busy, call tomorrow', 'follow_up', public.today_ist() + 1) $$,
  'Exec logs a call with the next call date');
select is((select next_follow_up_on from public.vehicle_services where id = (select id from sv where seq = 1)), public.today_ist() + 1,
  'The next call date is saved on the service');
select throws_ok($$ select public.log_service_follow_up((select id from sv where seq = 1), 'Came in', 'done', null, public.today_ist() + 1) $$,
  '23514', 'Enter the date the service was done (not in the future).', 'Done date cannot be in the future');
select lives_ok($$ select public.log_service_follow_up((select id from sv where seq = 1), 'Came in', 'done', null, public.today_ist(), 812) $$,
  'Exec marks the service done');
select is((select status || ' / ' || km_reading from public.vehicle_services_view where id = (select id from sv where seq = 1)),
  'done / 812', 'The service is done with its km reading');
select throws_ok($$ select public.log_service_follow_up((select id from sv where seq = 1), 'Again', 'done', null, public.today_ist()) $$,
  '23514', 'This service is already closed.', 'A closed service takes no more calls');
select is((select count(*)::int from public.follow_ups where service_id = (select id from sv where seq = 1)), 2,
  'Both calls are in the service history');
select throws_ok($$ select public.log_service_follow_up((select id from sv where seq = 2), 'Moved away', 'skipped') $$,
  '23514', 'Give a reason the service was skipped.', 'Skipping needs a reason');

-- Another executive cannot see or log this customer's services
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.vehicle_services_view where retail_id = (select id from s1)), 0,
  'Another executive sees none of these services');

-- Reminder window: Admin only, 0 to 60 days
select throws_ok($$ select public.set_service_reminder_days(10) $$, '42501', 'Only an admin can do this.',
  'An executive cannot change the reminder window');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.set_service_reminder_days(61) $$, '23514', 'Choose between 0 and 60 days.',
  'The reminder window is at most 60 days');
select lives_ok($$ select public.set_service_reminder_days(30) $$, 'Admin sets the reminder window');
select is((select service_reminder_days from public.dealers where id = '20000000-0000-0000-0000-00000000000a'), 30,
  'The reminder window is saved');
select ok(exists (select 1 from public.activity_log where action = 'service_reminder_changed'), 'The change is logged');
update public.dealers set service_reminder_days = 5 where id = '20000000-0000-0000-0000-00000000000a';
select is((select service_reminder_days from public.dealers where id = '20000000-0000-0000-0000-00000000000a'), 30,
  'An admin cannot change the dealer row directly');

-- Customer return: the enquiry stays Retailed and its history gets the return
select lives_ok($$ select public.return_retail((select id from s1), public.today_ist(), 'Refund given') $$, 'Admin records the return');
select is((select status || ' / ' || (select note from public.follow_ups f where f.enquiry_id = e.id and f.outcome = 'bike_returned')
             from public.enquiries e where id = '60000000-0000-0000-0000-000000000001'),
  'retailed / Bike returned by customer: Refund given', 'The enquiry stays Retailed and its history shows the return');

select * from finish();
rollback;
