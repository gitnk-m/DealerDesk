-- Customer and nominee details at retail: required, checked, saved on the customer and the sale,
-- editable later by Sale, Backoffice or the admin, and the RTO code checks the registration number.
begin;
\ir _fixtures.sql
select plan(37);

-- Aadhaar checksum: a known-good number passes; one wrong digit, a swap, or a bad start fails
select ok(public.aadhaar_ok('200415225920'), 'A valid Aadhaar number passes');
select ok(not public.aadhaar_ok('200415225921'), 'One wrong digit fails');
select ok(not public.aadhaar_ok('200415252920'), 'Two digits swapped fails');
select ok(not public.aadhaar_ok('100415225920'), 'An Aadhaar number cannot start with 1');
select ok(not public.aadhaar_ok('20041522592'), 'Eleven digits fail');

-- Admin A receives a bike; Sale books it from enquiry 1
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50SVC00000D1', 'JF50S0000D1', public.today_ist() - 20);
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                             'Pearl White', null, '70000000-0000-0000-0000-0000000000d1');
create temp table bk as select id from public.bookings where vehicle_id = '70000000-0000-0000-0000-0000000000d1';
grant select on bk to authenticated;

-- Required and checked at retail
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash') $$,
  '23514', 'Fill in the customer and nominee details.', 'A retail needs the details');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"address": "  "}')) $$,
  '23514', 'Enter the customer''s address.', 'Address is required');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"pincode": "032301"}')) $$,
  '23514', 'Enter the 6-digit pincode.', 'Pincode must be 6 digits, not starting with 0');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"guardian_relation": "F/O"}')) $$,
  '23514', 'Choose S/O, D/O, W/O or C/O.', 'Guardian relation is one of four');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"dob": "31/12/1990"}')) $$,
  '23514', 'Enter the customer''s date of birth.', 'A badly written date of birth is refused');
select throws_ok(format($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"dob": "%s"}')) $$, (public.today_ist() - interval '17 years')::date),
  '23514', 'The customer must be at least 18 years old. Check the date of birth.', 'The customer must be 18 or older');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"aadhaar": "200415225921"}')) $$,
  '23514', 'Enter a valid 12-digit Aadhaar number.', 'A mistyped Aadhaar number is refused');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"pan": "ABCD1234F"}')) $$,
  '23514', 'Enter a valid PAN, like ABCDE1234F, or leave it empty.', 'A badly formed PAN is refused');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"alt_mobile": "9843122075"}')) $$,
  '23514', 'The secondary mobile must be different from the main mobile.', 'Secondary mobile differs from the main one');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"nominee_relation": "Friend"}')) $$,
  '23514', 'Choose the nominee''s relation to the customer.', 'Nominee relation comes from the list');
select throws_ok(format($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"nominee_dob": "%s"}')) $$, public.today_ist() + 1),
  '23514', 'Check the nominee''s date of birth.', 'Nominee date of birth cannot be in the future');
select throws_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"rto_code": "TN"}')) $$,
  '23514', 'Enter the RTO office code, like TN25.', 'RTO code is letters then digits');
select is((select status from public.bookings where id = (select id from bk)), 'vehicle_blocked',
  'A refused retail changes nothing');

-- A good retail saves everything; spaces in Aadhaar and lower-case PAN / RTO are tidied
select lives_ok($$ select public.record_retail((select id from bk), 'INV-D1', public.today_ist(), 'cash',
                   p_amounts => tests.amounts(), p_details => tests.details('{"aadhaar": "2004 1522 5920", "pan": "abcde1234f", "alt_mobile": "9443100000", "rto_code": "tn 25"}')) $$,
  'Sale records the retail with the details');
create temp table rd as select id from public.retails where invoice_no = 'INV-D1';
grant select on rd to authenticated;
select is((select concat_ws(' | ', address, pincode, guardian_relation, guardian_name, aadhaar, pan, alt_mobile)
             from public.customers where id = '50000000-0000-0000-0000-000000000001'),
  '12, Gandhi Road, Arani | 632301 | S/O | Kumar R | 200415225920 | ABCDE1234F | 9443100000',
  'Customer fields are saved on the customer');
select is((select concat_ws(' | ', nominee_name, nominee_relation, rto_code) from public.retails where id = (select id from rd)),
  'Lakshmi K | Spouse | TN25', 'Nominee and RTO code are saved on the sale');
select tests.login(null); -- the log is read here as the database owner
select ok((select summary !~ '200415225920|ABCDE1234F' from public.activity_log where entity_id = (select id from rd)),
  'The activity log has no Aadhaar or PAN');
select tests.login('30000000-0000-0000-0000-0000000000a2');

-- Registration must start with the RTO code
select tests.login('30000000-0000-0000-0000-0000000000a4');
select lives_ok($$ select public.save_insurance((select id from rd), 'New India', 'P-1', public.today_ist()) $$, 'Insurance saved');
select throws_ok($$ select public.save_registration((select id from rd), 'TN31AB1234') $$,
  '23514', 'The registration number must start with the RTO code TN25.', 'Registration from another RTO is refused');
select lives_ok($$ select public.save_registration((select id from rd), 'TN25AB1234') $$, 'Matching registration is saved');

-- Correcting the details later
select throws_ok($$ select public.save_sale_details((select id from rd), tests.details('{"rto_code": "TN31"}')) $$,
  '23514', 'Registration number TN25AB1234 doesn''t start with RTO code TN31.', 'RTO code must still match the registration');
select lives_ok($$ select public.save_sale_details((select id from rd), tests.details('{"nominee_name": "Kavya K", "nominee_relation": "Daughter"}')) $$,
  'Backoffice corrects the nominee');
select is((select nominee_name || ' / ' || nominee_relation from public.retails where id = (select id from rd)), 'Kavya K / Daughter',
  'The correction is saved');
select tests.login(null);
select is((select summary from public.activity_log where entity_id = (select id from rd) and action = 'sale_details_saved'),
  'Customer and nominee details changed', 'The correction is logged, without the details');
select ok((select bool_and(coalesce(details::text, '') !~ '200415225920|ABCDE1234F') from public.activity_log), 'No log entry holds Aadhaar or PAN');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select public.save_sale_details((select id from rd), tests.details()) $$,
  '42501', 'The Service login can''t do this.', 'Service cannot change the details');
select is((select count(*)::int from public.customers where id = '50000000-0000-0000-0000-000000000001'), 0,
  'Service cannot see the customer''s Aadhaar');

select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.save_sale_details((select id from rd), tests.details('{"pan": null}')) $$,
  'The admin can change the details');

-- Edit customer: the same rules on a direct update
select throws_ok($$ update public.customers set aadhaar = '200415225921' where id = '50000000-0000-0000-0000-000000000001' $$,
  '23514', 'This Aadhaar number isn''t valid. Check the 12 digits.', 'Edit customer checks Aadhaar');
select throws_ok($$ update public.customers set guardian_relation = null where id = '50000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'Guardian relation and name go together');

-- A sale returned by the customer can't be changed
select lives_ok($$ select public.return_retail((select id from rd), public.today_ist(), 'Changed mind') $$, 'Admin records a return');
select throws_ok($$ select public.save_sale_details((select id from rd), tests.details()) $$,
  '23514', 'This sale was returned by the customer and can''t be changed.', 'Returned sales are read-only');

select * from finish();
rollback;
