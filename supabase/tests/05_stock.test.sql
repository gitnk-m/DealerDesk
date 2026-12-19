-- Vehicle stock: return to vendor, remove a vehicle entered by mistake, chassis reuse.
begin;
\ir _fixtures.sql
select plan(19);

-- Admin A receives two vehicles
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50RET0000001', 'JF50R000001', public.today_ist() - 5),
  ('70000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50RET0000002', 'JF50R000002', public.today_ist() - 5);

-- Executive cannot return or remove
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e1', public.today_ist(), 'Damaged') $$,
  '42501', 'Only an admin can do this.', 'Executive cannot return a vehicle to the vendor');
select throws_ok($$ select public.remove_vehicle('70000000-0000-0000-0000-0000000000e1', 'Typo') $$,
  '42501', 'Only an admin can do this.', 'Executive cannot remove a vehicle');
-- Exec One books the second vehicle, which blocks it
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                             'Red', null, '70000000-0000-0000-0000-0000000000e2');

-- Admin A: return to vendor
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e1', public.today_ist(), '  ') $$,
  '23514', 'Give a reason for returning the vehicle.', 'A reason is required');
select throws_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e1', public.today_ist() + 1, 'Damaged') $$,
  '23514', 'The return date can''t be in the future.', 'Return date cannot be in the future');
select throws_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e1', public.today_ist() - 6, 'Damaged') $$,
  '23514', 'The return date can''t be before the vehicle was received.', 'Return date cannot be before it was received');
select throws_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e2', public.today_ist(), 'Damaged') $$,
  '23514', 'Only a vehicle in stock can be returned. Release it from its booking first.', 'A blocked vehicle cannot be returned');
select throws_ok($$ update public.vehicles set status = 'returned_to_vendor' where id = '70000000-0000-0000-0000-0000000000e1' $$,
  '42501', null, 'Status cannot be changed directly');
select throws_ok($$ update public.vehicles set returned_on = public.today_ist() where id = '70000000-0000-0000-0000-0000000000e1' $$,
  '42501', null, 'Return details cannot be set directly');
select lives_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e1', public.today_ist() - 1, 'Scratches on the tank') $$,
  'Admin returns an in-stock vehicle to its vendor');
select is((select status || ' / ' || return_reason from public.vehicles where id = '70000000-0000-0000-0000-0000000000e1'),
  'returned_to_vendor / Scratches on the tank', 'The vehicle is marked returned, with its reason');
select ok(exists (select 1 from public.activity_log where action = 'vehicle_returned_to_vendor'
                  and summary like '%Sri Balaji Motors%'), 'The return is logged with the vendor''s name');
select throws_ok($$ update public.vehicles set colour = 'Blue' where id = '70000000-0000-0000-0000-0000000000e1' $$,
  '42501', 'Only vehicles in stock can be edited.', 'A returned vehicle cannot be edited');
select throws_ok($$ select public.return_vehicle_to_vendor('70000000-0000-0000-0000-0000000000e1', public.today_ist(), 'Again') $$,
  '23514', null, 'A returned vehicle cannot be returned again');

-- The same bike can come back later as a new record
select lives_ok(
  $$ insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no)
     values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
             '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50RET0000001', 'JF50R000001') $$,
  'A returned bike can be received again');
select throws_ok(
  $$ insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no)
     values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
             '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50RET0000001', 'JF50R000099') $$,
  '23505', null, 'But two bikes in stock can''t share a chassis number');

-- Remove a vehicle entered by mistake
select throws_ok($$ select public.remove_vehicle('70000000-0000-0000-0000-0000000000e2', 'Typo') $$,
  '23514', 'Only a vehicle in stock can be removed.', 'A blocked vehicle cannot be removed');
select lives_ok($$ select public.remove_vehicle((select id from public.vehicles where chassis_no = 'ME4JF50RET0000001' and status = 'in_stock'),
  'Entered twice') $$, 'Admin removes a vehicle entered by mistake');
select is((select count(*)::int from public.vehicles where chassis_no = 'ME4JF50RET0000001' and deleted_at is null and status = 'in_stock'), 0,
  'The removed vehicle is no longer in stock');
select ok(exists (select 1 from public.activity_log where action = 'vehicle_removed' and summary like '%Entered twice%'),
  'The removal is logged with its reason');

select * from finish();
rollback;
