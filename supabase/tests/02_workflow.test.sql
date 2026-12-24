-- The workflow end to end: catalogue, stock, follow-up, booking, blocking, retail,
-- insurance → registration, services, one login per role and subscriptions.
begin;
\ir _fixtures.sql
select plan(53);

-- ---------- Catalogue (Admin A) ----------
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.create_model('40000000-0000-0000-0000-000000000001', 'Shine', '[]') $$,
  '23514', 'Add at least one service to the schedule.', 'A model needs a service schedule');
select lives_ok($$ select public.create_model('40000000-0000-0000-0000-000000000001', 'Shine 125',
  '[{"name":"1st service","due_after_days":30,"due_after_km":750,"service_type":"free"},
    {"name":"2nd service","due_after_days":180,"service_type":"paid"}]') $$, 'Admin creates a model with its schedule');
select is((select count(*)::int from public.model_services ms join public.models m on m.id = ms.model_id where m.name = 'Shine 125'), 2,
  'The schedule is saved with the model');

-- ---------- Stock ----------
select lives_ok($$ insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no) values
  ('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a',
   'pearl  WHITE', 'me4jf50 axr1234567', 'jf50e1234567') $$, 'Admin adds a vehicle');
select is((select colour || ' ' || chassis_no from public.vehicles where id = '70000000-0000-0000-0000-000000000001'),
  'Pearl White ME4JF50AXR1234567', 'Colour and chassis number are tidied');
select throws_ok($$ insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no) values
  ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Red', 'SHORT', 'JF50E9') $$,
  '23514', null, 'Chassis number must be 17 characters');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000001'), 'in_stock', 'New vehicles are in stock');

-- ---------- Enquiry follow-up (Sale) ----------
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000001', 'Called', 'follow_up', public.today_ist() - 1) $$,
  '23514', 'Pick the date of the next follow-up (today or later).', 'Next follow-up cannot be in the past');
select lives_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000001', 'Asked for white', 'follow_up', public.today_ist() + 3) $$,
  'Sale logs a follow-up');
select is((select next_follow_up_on from public.enquiries where id = '60000000-0000-0000-0000-000000000001'), public.today_ist() + 3,
  'The enquiry''s next follow-up date moves');
select tests.login('30000000-0000-0000-0000-0000000000b2');
select throws_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000002', 'x', 'follow_up', public.today_ist()) $$,
  '42501', 'Record not found.', 'Another dealer''s Sale login cannot log on this enquiry');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select lives_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000001', 'Confirmed the colour', 'follow_up', public.today_ist() + 2) $$,
  'Backoffice logs a follow-up on the same enquiry');
select is((select string_agg(created_by_role, ', ' order by created_by_role) from public.follow_ups where enquiry_id = '60000000-0000-0000-0000-000000000001'),
  'backoffice, sale', 'Each follow-up keeps the login that made it');
select tests.login('30000000-0000-0000-0000-0000000000a2');

-- ---------- Booking with a matching vehicle in stock ----------
select lives_ok($$ select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
  'Pearl White', null, '70000000-0000-0000-0000-000000000001') $$, 'Booking with a matching vehicle blocks it at once');
select is((select status from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000001'), 'vehicle_blocked', 'Booking is "vehicle blocked"');
select is((select status from public.enquiries where id = '60000000-0000-0000-0000-000000000001'), 'booked', 'Enquiry is closed as booked');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000001'), 'blocked', 'Vehicle is blocked');

-- ---------- A second booking of the same variant: no stock left → needs vehicle ----------
select lives_ok($$ select public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Pearl White') $$,
  'Booking without a vehicle is accepted');
select is((select status from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'), 'needs_vehicle', 'Booking is "needs vehicle"');
select throws_ok(
  $$ select public.block_vehicle((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'),
                                 '70000000-0000-0000-0000-000000000001') $$,
  '23514', 'This vehicle was just blocked for another booking. Pick another one.', 'A blocked vehicle cannot be blocked again');
select is((select count(*)::int from public.bookings), 2, 'Sale sees every booking of the dealership');

-- ---------- Backoffice receives a matching vehicle → Sale and Admin are notified ----------
select tests.login('30000000-0000-0000-0000-0000000000a4');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no) values
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a',
   'Pearl White', 'ME4JF50AXR7654321', 'JF50E7654321');
select is((select count(*)::int from public.notifications where kind = 'vehicle_available'), 0, 'Backoffice, which cannot block bikes, is not notified');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.notifications where kind = 'vehicle_available'), 1, 'The admin is notified');
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.notifications where kind = 'vehicle_available'), 1, 'Sale is notified');
select throws_ok(
  $$ select public.block_vehicle((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'),
                                 '70000000-0000-0000-0000-000000000099') $$,
  '23503', 'Vehicle not found.', 'Blocking an unknown vehicle fails');
select lives_ok(
  $$ select public.block_vehicle((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'),
                                 '70000000-0000-0000-0000-000000000002') $$, 'Sale blocks the new vehicle');

-- ---------- Cancel releases the vehicle ----------
select throws_ok($$ select public.cancel_booking((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'), '  ') $$,
  '23514', 'Give a reason for cancelling the booking.', 'Cancelling needs a reason');
select lives_ok($$ select public.cancel_booking((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'), 'Customer changed mind') $$, 'Sale cancels');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000002'), 'in_stock', 'The vehicle is back in stock');

-- ---------- Retail (Sale), then insurance and registration (Backoffice) ----------
select throws_ok($$ select public.record_retail((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000001'), 'INV-1', public.today_ist() + 1, 'cash', p_amounts => tests.amounts(), p_details => tests.details()) $$,
  '23514', 'The retail date can''t be in the future.', 'Retail date cannot be in the future');
select lives_ok($$ select public.record_retail((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000001'), 'inv-1001', public.today_ist() - 40, 'finance', '46000000-0000-0000-0000-00000000000a', p_amounts => tests.amounts('{"down_payment": 20000, "finance_amount": 80000}'), p_details => tests.details()) $$, 'Sale records the retail');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000001'), 'retailed', 'Vehicle is retailed');
select is((select paperwork_status from public.retails), 'insurance_pending', 'Paperwork starts at "insurance pending"');
select is((select count(*)::int from public.vehicle_services), 2, 'Services are created from the model''s schedule');
select is((select due_on from public.vehicle_services where seq = 1), public.today_ist() - 10, '1st service due 30 days after retail');
select is((select status from public.vehicle_services_view where seq = 1), 'overdue', '1st service shows as overdue');
select is((select status from public.vehicle_services_view where seq = 2), 'upcoming', '2nd service shows as upcoming');
select throws_ok($$ select public.save_insurance((select id from public.retails), 'United India', 'pol/123', public.today_ist()) $$,
  '42501', 'The Sale login can''t do this.', 'Sale can see the paperwork but not save it');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.save_registration((select id from public.retails), 'TN25AB1234') $$,
  '23514', 'Enter the insurance details first.', 'Registration cannot come before insurance');
select lives_ok($$ select public.save_insurance((select id from public.retails), 'United India', 'pol/123', public.today_ist() - 40) $$, 'Backoffice saves the insurance');
select lives_ok($$ select public.save_registration((select id from public.retails), 'tn 25 ab 1234') $$, 'Backoffice saves the registration');
select is((select paperwork_status || ' ' || registration_no from public.retails), 'complete TN25AB1234', 'Paperwork complete');

-- ---------- Service follow-up (Service) ----------
select tests.login('30000000-0000-0000-0000-0000000000a3');
select lives_ok($$ select public.log_service_follow_up((select id from public.vehicle_services where seq = 1),
  'Came in today', 'done', null, public.today_ist(), 812) $$, 'Service closes the service as done');
select is((select status from public.vehicle_services_view where seq = 1), 'done', 'Service shows as done');

-- ---------- One active login per role ----------
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a2' $$,
  'Admin disables the Sale login; the records stay');
reset role;
insert into auth.users (id, email) values ('30000000-0000-0000-0000-0000000000a5', 'newsale@a.test'), ('30000000-0000-0000-0000-0000000000a6', 'third@a.test');
select lives_ok($$ insert into public.profiles (id, dealer_id, role, full_name) values
  ('30000000-0000-0000-0000-0000000000a5', '20000000-0000-0000-0000-00000000000a', 'sale', 'New Sale') $$, 'A new Sale login can take its place');
select throws_ok($$ insert into public.profiles (id, dealer_id, role, full_name) values
  ('30000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-00000000000a', 'sale', 'Third Sale') $$,
  'P0001', 'This dealership already has an active Sale login. Disable it first.', 'But not a second active one');
select throws_ok($$ insert into public.profiles (id, dealer_id, role, full_name) values
  ('30000000-0000-0000-0000-0000000000a6', '20000000-0000-0000-0000-00000000000a', 'executive', 'Old Style') $$,
  'P0001', 'Executive logins are no longer used. Add a Sale login instead.', 'Executive logins can no longer be added');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ update public.profiles set active = true where id = '30000000-0000-0000-0000-0000000000a2' $$,
  'P0001', 'This dealership already has an active Sale login. Disable it first.', 'The old one cannot be turned back on beside it');
select tests.login('30000000-0000-0000-0000-0000000000a5');
select is((select count(*)::int from public.retails), 1, 'The new Sale login sees all the earlier work');

-- ---------- Subscription ----------
reset role;
update public.dealers set subscription_end = public.today_ist() - 3 where id = '20000000-0000-0000-0000-00000000000a';
select tests.login('30000000-0000-0000-0000-0000000000a5');
select throws_ok($$ select public.check_customer_mobile('9000000009') $$, '42501', null, 'In the grace period, changes are paused');
select is((select count(*)::int from public.customers), 2, 'In the grace period, records can still be read');
reset role;
update public.dealers set subscription_end = public.today_ist() - 8 where id = '20000000-0000-0000-0000-00000000000a';
select tests.login('30000000-0000-0000-0000-0000000000a5');
select is((select count(*)::int from public.customers), 0, 'After the grace period, the dealership is locked');

select * from finish();
rollback;
