-- Admin screens: vendors, financiers, payment method at retail, and the user list.
begin;
\ir _fixtures.sql
select plan(30);

-- ---------- Admin A: vendors ----------
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.vendors), 1, 'Admin sees only their own vendors');
select is((select count(*)::int from public.financiers), 1, 'Admin sees only their own financiers');
select lives_ok(
  $$ insert into public.vendors (id, dealer_id, name, contact_person, mobile, city, gstin)
     values ('45000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-00000000000a',
             '  Velan   Auto Agencies ', 'Velan', '9843100001', 'Arani', '33 aaacv1234c1z5') $$,
  'Admin adds a vendor');
select is((select name || ' / ' || gstin from public.vendors where id = '45000000-0000-0000-0000-0000000000a2'),
  'Velan Auto Agencies / 33AAACV1234C1Z5', 'Name and GSTIN are tidied');
select throws_ok(
  $$ insert into public.vendors (dealer_id, name, gstin) values ('20000000-0000-0000-0000-00000000000a', 'Bad GST', '33ABC') $$,
  '23514', null, 'A wrong GSTIN is refused');
select throws_ok(
  $$ insert into public.vendors (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'sri balaji motors') $$,
  '23505', null, 'The same vendor name cannot be added twice');
select throws_ok(
  $$ insert into public.vendors (dealer_id, name) values ('20000000-0000-0000-0000-00000000000b', 'Sneaky Vendor') $$,
  '42501', null, 'Admin cannot add a vendor to another dealer');

-- ---------- Admin A: vehicles need a vendor ----------
select throws_ok(
  $$ insert into public.vehicles (dealer_id, variant_id, colour, chassis_no, engine_no)
     values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', 'Red', 'ME4JF50XXR0000001', 'JF50E000001') $$,
  '23514', 'Choose the vendor this vehicle came from.', 'A vehicle cannot be added without a vendor');
select throws_ok(
  $$ insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no)
     values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000b',
             'Red', 'ME4JF50XXR0000002', 'JF50E000002') $$,
  '23503', 'Choose a vendor from your vendor list.', 'Another dealer''s vendor cannot be used');
select lives_ok(
  $$ insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no)
     values ('70000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
             '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50XXR0000003', 'JF50E000003') $$,
  'A vehicle is added with its vendor');
update public.vendors set deleted_at = now() where id = '45000000-0000-0000-0000-0000000000a2';
select throws_ok(
  $$ insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no)
     values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-0000000000a2',
             'Red', 'ME4JF50XXR0000004', 'JF50E000004') $$,
  '23503', 'Choose a vendor from your vendor list.', 'A hidden vendor cannot be picked');
select lives_ok(
  $$ update public.vendors set deleted_at = null where id = '45000000-0000-0000-0000-0000000000a2' $$,
  'A hidden vendor can be shown again');

-- ---------- Admin A: financiers ----------
select lives_ok(
  $$ insert into public.financiers (dealer_id, name, city) values ('20000000-0000-0000-0000-00000000000a', 'HDB Financial', 'Arani') $$,
  'Admin adds a financier');
select throws_ok(
  $$ insert into public.financiers (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'SHRIRAM FINANCE') $$,
  '23505', null, 'The same financier name cannot be added twice');

-- ---------- Admin A: user list ----------
select is((select count(*)::int from public.user_list()), 4, 'Admin lists their dealership''s logins');
select is((select string_agg(role, ', ') from public.user_list()), 'admin, sale, service, backoffice', 'Logins are listed by role, admin first');
select throws_ok($$ select * from public.user_list('20000000-0000-0000-0000-00000000000b') $$,
  '42501', 'Only an admin can do this.', 'Admin cannot list another dealer''s logins');

-- ---------- Sale: can read the lists and add a vendor with a delivery, but not change them ----------
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.vendors where deleted_at is null), 2, 'Sale can read the vendor list');
select lives_ok(
  $$ insert into public.vendors (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'New Vendor') $$,
  'Sale can add a vendor when a delivery arrives');
with changed as (update public.vendors set name = 'Renamed' returning 1)
select is((select count(*)::int from changed), 0, 'Sale cannot change vendors');
select throws_ok(
  $$ insert into public.financiers (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'New Bank') $$,
  '42501', null, 'Sale cannot add financiers');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok(
  $$ insert into public.vendors (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'Service Vendor') $$,
  '42501', null, 'Service cannot add bike vendors');
select tests.login('30000000-0000-0000-0000-0000000000a2');
with changed as (update public.financiers set name = 'Renamed' returning 1)
select is((select count(*)::int from changed), 0, 'Sale cannot change financiers');
select throws_ok($$ select * from public.user_list() $$, '42501', null, 'Sale cannot list logins');

-- ---------- Sale: payment method at retail ----------
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                             'Red', null, '70000000-0000-0000-0000-0000000000f1');
select throws_ok(
  $$ select public.record_retail((select id from public.bookings), 'INV-9', public.today_ist(), 'finance', p_amounts => tests.amounts('{"down_payment": 20000, "finance_amount": 80000}'), p_details => tests.details()) $$,
  '23514', 'Choose the financier.', 'Finance without a financier is refused');
select throws_ok(
  $$ select public.record_retail((select id from public.bookings), 'INV-9', public.today_ist(), 'cash',
                                 '46000000-0000-0000-0000-00000000000a', p_amounts => tests.amounts(), p_details => tests.details()) $$,
  '23514', 'A cash sale has no financier.', 'Cash with a financier is refused');
select throws_ok(
  $$ select public.record_retail((select id from public.bookings), 'INV-9', public.today_ist(), 'finance',
                                 '46000000-0000-0000-0000-00000000000b', p_amounts => tests.amounts('{"down_payment": 20000, "finance_amount": 80000}'), p_details => tests.details()) $$,
  '23503', 'Choose a financier from your financier list.', 'Another dealer''s financier cannot be used');
select throws_ok(
  $$ select public.record_retail((select id from public.bookings), 'INV-9', public.today_ist(), 'card', p_amounts => tests.amounts(), p_details => tests.details()) $$,
  '23514', 'Choose how the customer paid: cash or finance.', 'Only cash or finance');
select lives_ok(
  $$ select public.record_retail((select id from public.bookings), 'INV-9', public.today_ist(), 'cash', p_amounts => tests.amounts(), p_details => tests.details()) $$,
  'A cash retail is recorded');
select is((select payment_method || coalesce(financier_id::text, ' (no financier)') from public.retails),
  'cash (no financier)', 'The retail keeps its payment method');

select * from finish();
rollback;
