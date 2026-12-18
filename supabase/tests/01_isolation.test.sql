-- Who can see and change what: dealers are isolated, executives see only their own records.
begin;
\ir _fixtures.sql
select plan(31);

-- Executive One (dealer A)
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.customers), 1, 'Executive sees only their own customer');
select is((select name from public.customers), 'Arun Kumar', 'It is their customer');
select is((select count(*)::int from public.enquiries), 1, 'Executive sees only their own enquiry');
select is((select count(*)::int from public.profiles), 1, 'Executive sees only their own profile');
select is((select count(*)::int from public.activity_log), 0, 'Executive cannot read the activity log');
select is((select count(*)::int from public.dealers), 1, 'Executive sees only their own dealer');
select is((select count(*)::int from public.models), 1, 'Executive can read the catalogue');
select throws_ok(
  $$ insert into public.customers (dealer_id, owner_id, name, mobile)
     values ('20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a3', 'Someone', '9000000001') $$,
  '42501', 'You can only add customers for yourself.', 'Executive cannot add a customer for another executive');
select lives_ok(
  $$ insert into public.customers (dealer_id, name, mobile) values ('20000000-0000-0000-0000-00000000000a', 'New Person', '9000000002') $$,
  'Executive can add their own customer');
select throws_ok(
  $$ update public.customers set owner_id = '30000000-0000-0000-0000-0000000000a2' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'Executive cannot change a customer''s owner');
with changed as (update public.customers set name = 'Hacked' where id = '50000000-0000-0000-0000-000000000002' returning 1)
select is((select count(*)::int from changed), 0, 'Executive cannot edit another executive''s customer');
select is(public.check_customer_mobile('9876543210') ->> 'status', 'other_executive',
  'Mobile check says "another executive" without revealing the customer');
select is(public.check_customer_mobile('9843122075') ->> 'status', 'found', 'Mobile check finds own customer');
select throws_ok(
  $$ insert into public.enquiries (dealer_id, customer_id, owner_id, model_id, next_follow_up_on)
     values ('20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000002',
             '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000002', public.today_ist()) $$,
  '23503', 'Customer not found.', 'Executive cannot attach an enquiry to another executive''s customer');
select throws_ok(
  $$ insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no)
     values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50XXR1234567', 'JF50E123456') $$,
  '42501', null, 'Executive cannot add vehicles to stock');
select throws_ok(
  $$ insert into public.bookings (dealer_id, customer_id, owner_id, variant_id, colour)
     values ('20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000001',
             '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000003', 'Red') $$,
  '42501', null, 'Bookings cannot be inserted directly, only through create_booking');
select throws_ok(
  $$ update public.enquiries set status = 'booked' where id = '60000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'Executive cannot change an enquiry''s status directly');
select throws_ok($$ select public.move_customer('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-0000000000a3', 'test') $$,
  '42501', 'Only an admin can do this.', 'Executive cannot move customers');
with changed as (update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a3' returning 1)
select is((select count(*)::int from changed), 0, 'Executive cannot disable another user (they cannot even see them)');
select throws_ok($$ update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a2' $$,
  '42501', 'You can''t disable your own login.', 'Nobody can disable their own login');

-- Admin A
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.customers), 3, 'Admin sees every customer of the dealership');
select is((select count(*)::int from public.profiles), 3, 'Admin sees their dealership''s users');
select ok((select count(*) from public.activity_log) > 0, 'Admin can read the activity log');

-- Admin B (another dealer)
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.customers), 0, 'Another dealer sees none of dealer A''s customers');
select is((select count(*)::int from public.models), 0, 'Another dealer sees none of dealer A''s catalogue');
select is(public.check_customer_mobile('9843122075') ->> 'status', 'new', 'Mobile numbers are separate per dealer');

-- Master
select tests.login('10000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.dealers), 2, 'Master sees all dealers');
select is((select count(*)::int from public.customers), 3, 'Master can read dealer data for support');
select throws_ok($$ select public.create_model('40000000-0000-0000-0000-000000000001', 'X', '[{"name":"1st","due_after_days":30}]') $$,
  '42501', 'Master accounts can view dealership records but not change them.', 'Master cannot change dealer records');

-- Nobody signed in
select tests.login(null);
set local role anon;
select throws_ok($$ select count(*) from public.customers $$, '42501', null, 'Anonymous users cannot read anything');
reset role;

-- The activity log is append-only, even for the database owner
select throws_ok($$ delete from public.activity_log $$, '42501', 'The activity log can''t be changed or deleted.',
  'Nobody can delete the activity log');

select * from finish();
rollback;
