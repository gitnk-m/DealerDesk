-- New enquiry: customer and enquiry saved together; ownership and privacy rules.
begin;
\ir _fixtures.sql
select plan(21);

-- Exec One adds a new customer with an enquiry
select tests.login('30000000-0000-0000-0000-0000000000a2');
select lives_ok($$ select public.create_enquiry(null, '{"name":"  Ravi  Shankar ","mobile":"98431 00001","address":"Arani"}',
  '40000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'matte grey', 'phone', public.today_ist() + 2) $$,
  'Executive creates a customer and an enquiry together');
select is((select c.name || ' / ' || c.mobile || ' / ' || (c.owner_id = '30000000-0000-0000-0000-0000000000a2')::text
             from public.customers c where c.mobile = '9843100001'),
  'Ravi Shankar / 9843100001 / true', 'The customer is tidied and owned by the executive');
select is((select e.status || ' / ' || e.colour || ' / ' || e.source from public.enquiries e
             join public.customers c on c.id = e.customer_id where c.mobile = '9843100001'),
  'open / Matte Grey / phone', 'The enquiry is open with the details given');

-- Another enquiry for an existing own customer
select lives_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000001', null,
  '40000000-0000-0000-0000-000000000002', null, null, 'walk_in', public.today_ist()) $$,
  'Executive adds a second enquiry for their own customer');
select is((select count(*)::int from public.enquiries where customer_id = '50000000-0000-0000-0000-000000000001'), 2,
  'The customer now has two enquiries');

-- Edit what an open enquiry is about
select lives_ok($$ update public.enquiries set variant_id = '40000000-0000-0000-0000-000000000003', colour = 'rebel red', source = 'referral'
                   where id = '60000000-0000-0000-0000-000000000001' $$, 'Executive edits their open enquiry');
select is((select colour || ' / ' || source from public.enquiries where id = '60000000-0000-0000-0000-000000000001'),
  'Rebel Red / referral', 'The edit is saved and the colour tidied');
select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000001', 'Bought elsewhere', 'lost', null, 'Price');
select throws_ok($$ update public.enquiries set colour = 'Blue' where id = '60000000-0000-0000-0000-000000000001' $$,
  '42501', 'This enquiry is closed and can''t be changed.', 'A closed enquiry cannot be edited');

-- Someone else's customer
select throws_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000002', null,
  '40000000-0000-0000-0000-000000000002', null, null, 'walk_in', public.today_ist()) $$,
  '23503', 'Customer not found.', 'Executive cannot add an enquiry to another executive''s customer');
select throws_ok($$ select public.create_enquiry(null, '{"name":"Meena","mobile":"9876543210"}',
  '40000000-0000-0000-0000-000000000002', null, null, 'walk_in', public.today_ist()) $$,
  '23505', 'This customer is handled by another executive. Ask your Admin.', 'A mobile owned by another executive is refused without details');

-- Validation
select throws_ok($$ select public.create_enquiry(null, '{"name":"Test","mobile":"12345"}',
  '40000000-0000-0000-0000-000000000002', null, null, 'walk_in', public.today_ist()) $$,
  '23514', 'Enter a 10-digit mobile number.', 'Mobile must be 10 digits');
select throws_ok($$ select public.create_enquiry(null, '{"name":"Test","mobile":"9000000001"}',
  '40000000-0000-0000-0000-000000000002', null, null, 'walk_in', public.today_ist() - 1) $$,
  '23514', 'Pick the date of the first follow-up (today or later).', 'First follow-up cannot be in the past');
select throws_ok($$ select public.create_enquiry(null, '{"name":"Test","mobile":"9000000001"}',
  null, null, null, 'walk_in', public.today_ist()) $$,
  '23514', 'Choose the model the customer is interested in.', 'A model is required');
select is((select count(*)::int from public.customers where mobile = '9000000001'), 0,
  'A refused enquiry leaves no customer behind');

-- Admin can add an enquiry for any executive's customer; it stays with that executive
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000002', null,
  '40000000-0000-0000-0000-000000000002', null, null, 'referral', public.today_ist()) $$,
  'Admin adds an enquiry for an executive''s customer');
select is((select count(*)::int from public.enquiries where customer_id = '50000000-0000-0000-0000-000000000002'
             and owner_id = '30000000-0000-0000-0000-0000000000a3'), 2, 'The enquiry belongs to the customer''s executive');

-- A cancelled booking closes its enquiry as "cancelled", with the reason in its history
select tests.login('30000000-0000-0000-0000-0000000000a3');
select public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Pearl White');
select lives_ok($$ select public.cancel_booking((select id from public.bookings where enquiry_id = '60000000-0000-0000-0000-000000000002'), 'Changed mind') $$,
  'Executive cancels the booking');
select is((select status from public.enquiries where id = '60000000-0000-0000-0000-000000000002'), 'cancelled',
  'The enquiry shows the booking was cancelled');
select is((select note from public.follow_ups where enquiry_id = '60000000-0000-0000-0000-000000000002' and outcome = 'booking_cancelled'),
  'Booking cancelled: Changed mind', 'The enquiry history has the reason');
select throws_ok($$ update public.enquiries set colour = 'Blue' where id = '60000000-0000-0000-0000-000000000002' $$,
  '42501', 'This enquiry is closed and can''t be changed.', 'The cancelled enquiry is closed');

-- Other dealership
select tests.login('30000000-0000-0000-0000-0000000000b2');
select throws_ok($$ select public.create_enquiry(null, '{"name":"Test","mobile":"9000000002"}',
  '40000000-0000-0000-0000-000000000002', null, null, 'walk_in', public.today_ist()) $$,
  '23514', 'Choose the model the customer is interested in.', 'Another dealership''s model cannot be used');

select * from finish();
rollback;
