-- Customer returns a sold bike: retail, booking, vehicle and services; then the bike is sold again.
begin;
\ir _fixtures.sql
select plan(22);

-- Admin A receives a bike; Sale books and retails it, Backoffice saves the insurance
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RTN0000001', 'JF50T000001', public.today_ist() - 30);
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                             'Pearl White', null, '70000000-0000-0000-0000-0000000000f1');
select public.record_retail((select id from public.bookings where vehicle_id = '70000000-0000-0000-0000-0000000000f1'),
                            'INV-R1', public.today_ist() - 20, 'cash', p_amounts => tests.amounts(), p_details => tests.details());
select tests.login('30000000-0000-0000-0000-0000000000a4');
select public.save_insurance((select id from public.retails where invoice_no = 'INV-R1'), 'New India', 'pol-1', public.today_ist() - 20);
create temp table r1 as select id from public.retails where invoice_no = 'INV-R1';
grant select on r1 to authenticated;
-- the first service (30 days) is not done yet; mark nothing done

-- Only an admin can take a bike back
select throws_ok($$ select public.return_retail((select id from r1), public.today_ist(), 'Changed mind') $$,
  '42501', 'Only an admin can do this.', 'Backoffice cannot record a customer return');

select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.return_retail((select id from r1), public.today_ist(), ' ') $$,
  '23514', 'Give a reason for the return.', 'A reason is required');
select throws_ok($$ select public.return_retail((select id from r1), public.today_ist() + 1, 'Changed mind') $$,
  '23514', 'The return date can''t be in the future.', 'Return date cannot be in the future');
select throws_ok($$ select public.return_retail((select id from r1), public.today_ist() - 21, 'Changed mind') $$,
  '23514', 'The return date can''t be before the retail date.', 'Return date cannot be before the retail');
select lives_ok($$ select public.return_retail((select id from r1), public.today_ist() - 2, 'Engine noise, refund given') $$,
  'Admin records the customer return');

select is((select status || ' / ' || return_reason || ' / ' || invoice_no || ' / ' || insurer from public.retails where id = (select id from r1)),
  'returned / Engine noise, refund given / INV-R1 / New India', 'The sale is marked returned and keeps its details');
select is((select status from public.bookings where id = (select booking_id from public.retails where id = (select id from r1))),
  'returned', 'The booking is marked returned');
select is((select status || ' / ' || coalesce(booking_id::text, 'no booking') || ' / ' || returned_by_customer::text
             from public.vehicles where id = '70000000-0000-0000-0000-0000000000f1'),
  'in_stock / no booking / true', 'The bike is back in stock, marked returned by the customer');
select is((select count(*)::int from public.vehicle_services where retail_id = (select id from r1) and outcome = 'cancelled'), 2,
  'Services not done are cancelled');
select ok(exists (select 1 from public.activity_log where action = 'retail_returned' and summary like '%ME4JF50RTN0000001%'),
  'The return is logged');
select throws_ok($$ select public.return_retail((select id from r1), public.today_ist(), 'Again') $$,
  '23514', 'This bike was already returned.', 'A sale cannot be returned twice');
select throws_ok($$ update public.vehicles set returned_by_customer = false where id = '70000000-0000-0000-0000-0000000000f1' $$,
  '42501', null, 'The returned-by-customer mark cannot be removed directly');

-- Paperwork can't continue on a returned sale
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.save_registration((select id from r1), 'TN25AB1234') $$,
  '23514', 'This bike was returned by the customer, so its paperwork can''t be changed.', 'No registration on a returned sale');

-- The bike can be sold again: new enquiry, booking, retail
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_enquiry('50000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000002',
                             null, null, 'walk_in', public.today_ist());
select lives_ok($$ select public.create_booking(
    (select id from public.enquiries where customer_id = '50000000-0000-0000-0000-000000000001' and status = 'open' limit 1),
    '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-0000000000f1') $$,
  'The returned bike can be booked again');
select lives_ok($$ select public.record_retail(
    (select id from public.bookings where vehicle_id = '70000000-0000-0000-0000-0000000000f1' and status = 'vehicle_blocked'),
    'INV-R2', public.today_ist(), 'cash', p_amounts => tests.amounts(), p_details => tests.details()) $$, 'And retailed again');
select is((select count(*)::int from public.retails where vehicle_id = '70000000-0000-0000-0000-0000000000f1'), 2,
  'The bike now has two sales: the returned one and the new one');
select is((select returned_by_customer from public.vehicles where id = '70000000-0000-0000-0000-0000000000f1'), true,
  'It stays marked as once returned by a customer');
select is((select count(*)::int from public.vehicle_services s join public.retails r on r.id = s.retail_id
             where r.invoice_no = 'INV-R2' and s.outcome is null), 2, 'The new sale has its own service schedule');

-- Dealer B cannot see or return dealer A's sale
select tests.login('30000000-0000-0000-0000-0000000000b1');
select throws_ok($$ select public.return_retail((select id from r1), public.today_ist(), 'x') $$,
  '23503', 'Sale not found.', 'Another dealership''s admin cannot return the sale');

-- A returned bike can also go back to the vendor (it is in stock)
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.return_retail((select id from public.retails where invoice_no = 'INV-R2'), public.today_ist(), 'Second return') $$,
  'Admin records a second return');
select lives_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000f1', public.today_ist(), 'Sent back after two returns') $$,
  'A bike returned by a customer can go back to the vendor');
select is((select status from public.vehicles where id = '70000000-0000-0000-0000-0000000000f1'), 'returned_to_vendor', 'It is now with the vendor');

select * from finish();
rollback;
