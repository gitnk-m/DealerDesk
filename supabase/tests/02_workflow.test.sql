-- The workflow end to end: catalogue, stock, follow-up, booking, blocking, retail,
-- insurance → registration, services, moving customers, limits and subscriptions.
begin;
\ir _fixtures.sql
select plan(50);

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

-- ---------- Enquiry follow-up (Exec One) ----------
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000001', 'Called', 'follow_up', public.today_ist() - 1) $$,
  '23514', 'Pick the date of the next follow-up (today or later).', 'Next follow-up cannot be in the past');
select lives_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000001', 'Asked for white', 'follow_up', public.today_ist() + 3) $$,
  'Executive logs a follow-up');
select is((select next_follow_up_on from public.enquiries where id = '60000000-0000-0000-0000-000000000001'), public.today_ist() + 3,
  'The enquiry''s next follow-up date moves');
select throws_ok($$ select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000002', 'x', 'follow_up', public.today_ist()) $$,
  '42501', 'Record not found.', 'Executive cannot log on another executive''s enquiry');

-- ---------- Booking with a matching vehicle in stock ----------
select lives_ok($$ select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
  'Pearl White', null, '70000000-0000-0000-0000-000000000001') $$, 'Booking with a matching vehicle blocks it at once');
select is((select status from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000001'), 'vehicle_blocked', 'Booking is "vehicle blocked"');
select is((select status from public.enquiries where id = '60000000-0000-0000-0000-000000000001'), 'booked', 'Enquiry is closed as booked');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000001'), 'blocked', 'Vehicle is blocked');

-- ---------- Exec Two books the same variant: no stock left → needs vehicle ----------
select tests.login('30000000-0000-0000-0000-0000000000a3');
select lives_ok($$ select public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Pearl White') $$,
  'Booking without a vehicle is accepted');
select is((select status from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'), 'needs_vehicle', 'Booking is "needs vehicle"');
select throws_ok(
  $$ select public.block_vehicle((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'),
                                 '70000000-0000-0000-0000-000000000001') $$,
  '23514', 'This vehicle was just blocked for another booking. Pick another one.', 'A blocked vehicle cannot be blocked again');
select is((select count(*)::int from public.vehicles where status = 'blocked'), 1,
  'Exec Two sees the vehicle as blocked (status only)');
select is((select count(*)::int from public.bookings), 1, 'Exec Two cannot see Exec One''s booking');

-- ---------- A matching vehicle arrives → Exec Two is notified ----------
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no) values
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a',
   'Pearl White', 'ME4JF50AXR7654321', 'JF50E7654321');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.notifications where kind = 'vehicle_available'), 1, 'The booking''s executive is notified');
select throws_ok(
  $$ select public.block_vehicle((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'),
                                 '70000000-0000-0000-0000-000000000099') $$,
  '23503', 'Vehicle not found.', 'Blocking an unknown vehicle fails');
select lives_ok(
  $$ select public.block_vehicle((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'),
                                 '70000000-0000-0000-0000-000000000002') $$, 'Exec Two blocks the new vehicle');

-- ---------- Cancel releases the vehicle ----------
select throws_ok($$ select public.cancel_booking((select id from public.bookings limit 1), '  ') $$,
  '23514', 'Give a reason for cancelling the booking.', 'Cancelling needs a reason');
select lives_ok($$ select public.cancel_booking((select id from public.bookings limit 1), 'Customer changed mind') $$, 'Exec Two cancels');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000002'), 'in_stock', 'The vehicle is back in stock');

-- ---------- Retail, insurance, registration (Exec One) ----------
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select public.record_retail((select id from public.bookings limit 1), 'INV-1', public.today_ist() + 1, 'cash', p_details => tests.details()) $$,
  '23514', 'The retail date can''t be in the future.', 'Retail date cannot be in the future');
select lives_ok($$ select public.record_retail((select id from public.bookings limit 1), 'inv-1001', public.today_ist() - 40, 'finance', '46000000-0000-0000-0000-00000000000a', p_details => tests.details()) $$, 'Executive records the retail');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-000000000001'), 'retailed', 'Vehicle is retailed');
select is((select paperwork_status from public.retails), 'insurance_pending', 'Paperwork starts at "insurance pending"');
select is((select count(*)::int from public.vehicle_services), 2, 'Services are created from the model''s schedule');
select is((select due_on from public.vehicle_services where seq = 1), public.today_ist() - 10, '1st service due 30 days after retail');
select is((select status from public.vehicle_services_view where seq = 1), 'overdue', '1st service shows as overdue');
select is((select status from public.vehicle_services_view where seq = 2), 'upcoming', '2nd service shows as upcoming');
select throws_ok($$ select public.save_registration((select id from public.retails), 'TN25AB1234') $$,
  '23514', 'Enter the insurance details first.', 'Registration cannot come before insurance');
select lives_ok($$ select public.save_insurance((select id from public.retails), 'United India', 'pol/123', public.today_ist() - 40) $$, 'Insurance saved');
select lives_ok($$ select public.save_registration((select id from public.retails), 'tn 25 ab 1234') $$, 'Registration saved');
select is((select paperwork_status || ' ' || registration_no from public.retails), 'complete TN25AB1234', 'Paperwork complete');

-- ---------- Service follow-up ----------
select lives_ok($$ select public.log_service_follow_up((select id from public.vehicle_services where seq = 1),
  'Came in today', 'done', null, public.today_ist(), 812) $$, 'Executive closes the service as done');
select is((select status from public.vehicle_services_view where seq = 1), 'done', 'Service shows as done');

-- ---------- Admin moves Exec One's customer to Exec Two ----------
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a2' $$,
  'P0001', 'Move this person''s customers to someone else before disabling them.', 'Cannot disable an executive who still has customers');
select is(public.move_all_customers('30000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a3', 'Exec One left'), 1,
  'Admin moves all of Exec One''s customers');
select lives_ok($$ update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a2' $$, 'Exec One can now be disabled');
select is((select count(*)::int from public.activity_log where action = 'customer_moved'), 1, 'The move is in the activity log');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.retails), 1, 'Exec Two now sees the moved customer''s retail');
select is((select count(*)::int from public.follow_ups where customer_id = '50000000-0000-0000-0000-000000000001'), 4,
  'The follow-up history (calls, booked, retailed) moved with the customer');

-- ---------- Executive limit and subscription ----------
reset role;
update public.dealers set executive_limit = 1 where id = '20000000-0000-0000-0000-00000000000a';
select throws_ok($$ update public.profiles set active = true where id = '30000000-0000-0000-0000-0000000000a2' $$,
  'P0001', null, 'Re-enabling an executive above the limit is refused');
update public.dealers set subscription_end = public.today_ist() - 3 where id = '20000000-0000-0000-0000-00000000000a';
select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select public.check_customer_mobile('9000000009') $$, '42501', null, 'In the grace period, changes are paused');
select is((select count(*)::int from public.customers), 2, 'In the grace period, records can still be read');
reset role;
update public.dealers set subscription_end = public.today_ist() - 8 where id = '20000000-0000-0000-0000-00000000000a';
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.customers), 0, 'After the grace period, the dealership is locked');

select * from finish();
rollback;
