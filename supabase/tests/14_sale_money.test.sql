-- Money in bike sales: price, receipts, balances, refunds, corrections, and who may do what.
begin;
\ir _fixtures.sql
select plan(76);

-- short names used below
create function tests.money(p_booking uuid) returns public.booking_money language sql security definer as
  $$ select * from public.booking_money where booking_id = p_booking $$;
grant execute on function tests.money(uuid) to authenticated;
create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
grant execute on function tests.id(text) to authenticated;

create function tests.sell(p_method text, p_amounts jsonb) returns uuid language sql as $$
  select public.record_retail(tests.id('b1'), 'INV-M1', public.today_ist(), p_method,
    case when p_method = 'finance' then '46000000-0000-0000-0000-00000000000a'::uuid end, tests.details(), p_amounts) $$;
grant execute on function tests.sell(text, jsonb) to authenticated;

select is(public.inr(0) || public.inr(999) || public.inr(1000) || public.inr(99999) || public.inr(1240000) || public.inr(12345678),
  '₹ 0₹ 999₹ 1,000₹ 99,999₹ 12,40,000₹ 1,23,45,678', 'Rupees are written with lakhs and crores');

select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on)
select ('70000000-0000-0000-0000-0000000000e' || n)::uuid, '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
       '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RTN000010' || n, 'JF50T00010' || n, public.today_ist() - 5
  from generate_series(1, 2) n;

-- ------------------------------------------------------------ Booking advance
select tests.login('30000000-0000-0000-0000-0000000000a2');
insert into t select 'b1', public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-0000000000e1');
insert into t select 'b2', public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-0000000000e2');

select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 0, 'cash', public.today_ist()) $$, '23514', 'Enter the amount in whole rupees.', 'An amount is needed');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 5000, 'gold', public.today_ist()) $$, '23514', 'Choose how the money was paid.', 'The method comes from the list');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 5000, 'cash', public.today_ist() + 1) $$, '23514', 'The payment date can''t be in the future.', 'No future payments');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'financier', 5000, 'cash', public.today_ist()) $$, '23514', 'The financier pays after the retail.', 'No financier money before the retail');
select lives_ok($$ insert into t select 'p1', public.record_payment(tests.id('b1'), 'customer', 5000, 'upi', public.today_ist(), 'Token') $$, 'Sale takes a booking advance');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select lives_ok($$ insert into t select 'p2', public.record_payment(tests.id('b2'), 'customer', 10000, 'cash', public.today_ist()) $$, 'Backoffice takes a booking advance');
select is((select array_agg(number order by number) from public.payments), array[1, 2], 'Receipts are numbered in sequence');
select is((select created_by_role from public.payments where id = tests.id('p1')), 'sale', 'The receipt keeps which login made it');
select is((tests.money(tests.id('b1'))).customer_due, 0, 'Nothing is due before there is a price');
select is((tests.money(tests.id('b1'))).customer_refund, 0, 'An advance on an open booking is not a refund');

-- ------------------------------------------------------------ Service and other dealers see nothing
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.payments), 0, 'Service sees no payments');
select is((select count(*)::int from public.booking_money), 0, 'Service sees no balances');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, '42501', 'The Service login can''t do this.', 'Service takes no payments');
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.payments), 0, 'Another dealer sees no payments');
select is((select count(*)::int from public.booking_money), 0, 'Another dealer sees no balances');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, '42501', 'Record not found.', 'Another dealer adds no payment');
select throws_ok($$ select public.cancel_payment(tests.id('p1'), 'x') $$, '42501', 'Record not found.', 'Another dealer cancels no receipt');
select throws_ok($$ select public.record_refund(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, '42501', 'Record not found.', 'Another dealer records no refund');

-- ------------------------------------------------------------ Price at retail
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select tests.sell('cash', null) $$, '23514', 'Enter the ex-showroom price in whole rupees.', 'A retail needs the price');
select throws_ok($$ select tests.sell('cash', tests.amounts('{"insurance_amount": "12.50"}')) $$, '23514', 'Enter the insurance amount in whole rupees.', 'No paise');
select throws_ok($$ select tests.sell('cash', tests.amounts('{"discount_amount": 102000}')) $$, '23514', 'The discount can''t be as much as the whole price.', 'The discount stays below the price');
select throws_ok($$ select tests.sell('cash', tests.amounts('{"exchange_amount": 100001}')) $$, '23514', 'The exchange amount can''t be more than the on-road price.', 'The exchange stays within the price');
select throws_ok($$ select tests.sell('finance', tests.amounts('{"down_payment": 20000, "finance_amount": 70000}')) $$, '23514',
  'The down payment and finance amount must add up to ₹ 1,00,000.', 'Down payment and finance make up the price');
select throws_ok($$ select tests.sell('finance', tests.amounts('{"down_payment": 4000, "finance_amount": 96000}')) $$, '23514',
  'The advance of ₹ 5,000 is more than the customer has to pay (₹ 4,000). Correct the amounts.', 'The advance fits in the customer''s share');
select is((select count(*)::int from public.retails), 0, 'A refused price leaves no sale behind');
select lives_ok($$ insert into t select 's1', tests.sell('finance', tests.amounts('{"exchange_amount": 10000, "down_payment": 20000, "finance_amount": 70000}')) $$, 'A finance sale with an exchange is recorded');
select is((select on_road_price from public.retails), 100000, 'The on-road price is worked out');
select is((tests.money(tests.id('b1'))).customer_due, 15000, 'The advance carries over to the sale');
select is((tests.money(tests.id('b1'))).financier_due, 70000, 'The financier''s balance is separate');

-- ------------------------------------------------------------ Payments after the retail
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, '42501', 'The Sale login can''t do this.', 'Sale only takes advances');
select throws_ok($$ select public.record_refund(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, '42501', 'The Sale login can''t do this.', 'Sale records no refund');
select throws_ok($$ select public.cancel_payment(tests.id('p1'), 'Wrong') $$, '42501', 'The Sale login can''t do this.', 'Sale cancels no receipt');
select throws_ok($$ select public.save_sale_amounts(tests.id('s1'), tests.amounts(), 'x') $$, '42501', 'The Sale login can''t do this.', 'Sale changes no amounts later');
select is((select count(*)::int from public.payments), 2, 'Sale sees the receipts');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 15001, 'cash', public.today_ist()) $$, '23514', 'Only ₹ 15,000 is due from the customer.', 'No payment above the balance');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'financier', 70001, 'bank_transfer', public.today_ist()) $$, '23514', 'Only ₹ 70,000 is due from the financier.', 'Nor above the financier''s balance');
select lives_ok($$ insert into t select 'p3', public.record_payment(tests.id('b1'), 'customer', 15000, 'card', public.today_ist()) $$, 'Backoffice takes the balance');
select lives_ok($$ insert into t select 'p4', public.record_payment(tests.id('b1'), 'financier', 70000, 'bank_transfer', public.today_ist()) $$, 'And the financier''s money');
select is((tests.money(tests.id('b1'))).customer_due + (tests.money(tests.id('b1'))).financier_due, 0, 'Nothing is due any more');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 1, 'cash', public.today_ist()) $$, '23514', 'Nothing is due from the customer.', 'A paid sale takes no more');

-- ------------------------------------------------------------ Cancelling a receipt
select throws_ok($$ select public.cancel_payment(tests.id('p3'), '  ') $$, '23514', 'Give a reason for cancelling.', 'A reason is needed');
select lives_ok($$ select public.cancel_payment(tests.id('p3'), 'Typed twice') $$, 'Backoffice cancels a wrong receipt');
select is((tests.money(tests.id('b1'))).customer_due, 15000, 'Its amount is due again');
select throws_ok($$ select public.cancel_payment(tests.id('p3'), 'Again') $$, '23514', 'This is already cancelled.', 'Only once');
select lives_ok($$ insert into t select 'p5', public.record_payment(tests.id('b1'), 'customer', 15000, 'cash', public.today_ist()) $$, 'A new receipt is made');
select is((select number from public.payments where id = tests.id('p5')), 5, 'The cancelled receipt keeps its number');
select throws_ok($$ update public.payments set amount = 1 $$, '42501', null, 'The app can''t edit a receipt');
select throws_ok($$ delete from public.payments $$, '42501', null, 'The app can''t delete a receipt');
select throws_ok($$ insert into public.payments (dealer_id, booking_id, kind, number, amount, method) values ('20000000-0000-0000-0000-00000000000a', tests.id('b1'), 'receipt', 99, 1, 'cash') $$, '42501', null, 'Nor write one directly');
select tests.login(null);
reset role;
select throws_ok($$ update public.payments set amount = 1 $$, '42501', 'Receipts and refunds can''t be changed or deleted. Cancel it and make a new one.', 'Even the database refuses an edit');

-- ------------------------------------------------------------ Correcting the amounts
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.save_sale_amounts(tests.id('s1'), tests.amounts('{"exchange_amount": 10000, "down_payment": 18000, "finance_amount": 72000}')) $$, '23514', 'Give a reason for changing the amounts.', 'A correction needs a reason');
select throws_ok($$ select public.save_sale_amounts(tests.id('s1'), tests.amounts('{"exchange_amount": 10000, "down_payment": 20000, "finance_amount": 70000}'), 'x') $$, '23514', 'Nothing was changed.', 'Saving the same amounts is refused');
select lives_ok($$ select public.save_sale_amounts(tests.id('s1'), tests.amounts('{"discount_amount": 5000, "exchange_amount": 10000, "down_payment": 17000, "finance_amount": 70000}'), 'Festival offer') $$, 'Backoffice corrects the amounts');
select is((tests.money(tests.id('b1'))).customer_refund, 3000, 'Money paid above the new price must be paid back');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is((select summary from public.activity_log where action = 'sale_amounts_changed'),
  'Sale amounts changed (invoice INV-M1): discount ₹ 2,000 to ₹ 5,000, down payment ₹ 20,000 to ₹ 17,000, on-road price ₹ 1,00,000 to ₹ 97,000. Reason: Festival offer', 'The log keeps old and new amounts');
select throws_ok($$ select public.record_refund(tests.id('b1'), 'customer', 2000, 'cash', public.today_ist(), 1000, 'Fee') $$, '23514', 'Only money of a cancelled booking or returned bike can be kept.', 'Nothing is kept on a running sale');
select lives_ok($$ select public.record_refund(tests.id('b1'), 'customer', 3000, 'cash', public.today_ist()) $$, 'Admin pays the extra back');
select is((tests.money(tests.id('b1'))).customer_refund + (tests.money(tests.id('b1'))).customer_due, 0, 'The sale is settled');

-- ------------------------------------------------------------ Cancelled booking
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.cancel_booking(tests.id('b2'), 'Changed mind');
select is((tests.money(tests.id('b2'))).customer_refund, 10000, 'The advance of a cancelled booking is to be paid back');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.record_payment(tests.id('b2'), 'customer', 1, 'cash', public.today_ist()) $$, '23514', 'This booking is closed, so no payment can be added.', 'A cancelled booking takes no payment');
select throws_ok($$ select public.record_refund(tests.id('b2'), 'customer', 9000, 'upi', public.today_ist(), 2000, 'Fee') $$, '23514', 'Only ₹ 10,000 is to be paid back to the customer.', 'No more than was paid');
select throws_ok($$ select public.record_refund(tests.id('b2'), 'customer', 9000, 'upi', public.today_ist(), 1000) $$, '23514', 'Give a reason for keeping part of the money.', 'Keeping money needs a reason');
select lives_ok($$ select public.record_refund(tests.id('b2'), 'customer', 9000, 'upi', public.today_ist(), 1000, 'Cancellation charge') $$, 'Refund with a part kept');
select is((tests.money(tests.id('b2'))).customer_refund, 0, 'Nothing is left to pay back');
select is((select number from public.payments where kind = 'refund' and booking_id = tests.id('b2')), 2, 'Refunds have their own numbers');
select throws_ok($$ select public.cancel_payment(tests.id('p2'), 'Wrong') $$, '23514', 'This money was already paid back or kept. Cancel that entry first.', 'A refunded receipt can''t be cancelled');
select lives_ok($$ select public.cancel_payment((select id from public.payments where kind = 'refund' and booking_id = tests.id('b2')), 'Wrong amount') $$, 'A wrong refund is cancelled');
select is((tests.money(tests.id('b2'))).customer_refund, 9000, 'And is to be paid back again');

-- ------------------------------------------------------------ Returned bike
select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.return_retail(tests.id('s1'), public.today_ist(), 'Engine noise');
select is((tests.money(tests.id('b1'))).customer_refund, 17000, 'After a return, the customer''s money is to be paid back');
select is((tests.money(tests.id('b1'))).financier_refund, 70000, 'And the financier''s, separately');
select throws_ok($$ select public.save_sale_amounts(tests.id('s1'), tests.amounts(), 'x') $$, '23514', 'This bike was returned, so its amounts can''t be changed.', 'A returned sale keeps its amounts');
select lives_ok($$ select public.record_refund(tests.id('b1'), 'financier', 70000, 'bank_transfer', public.today_ist()) $$, 'The financier is paid back');

-- ------------------------------------------------------------ A sale from before version 2
select tests.login(null);
reset role;
alter table public.retails disable trigger user;
update public.retails set status = 'active', returned_on = null, return_reason = null, ex_showroom = null, insurance_amount = null, registration_amount = null,
  accessories_amount = null, discount_amount = null, exchange_amount = null, down_payment = null, finance_amount = null;
alter table public.retails enable trigger user;
alter table public.bookings disable trigger user;
update public.bookings set status = 'retailed' where id = tests.id('b1');
alter table public.bookings enable trigger user;
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.record_payment(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, '23514', 'Add the sale amounts first.', 'Without amounts no payment');
select lives_ok($$ select public.save_sale_amounts(tests.id('s1'), tests.amounts('{"down_payment": 20000, "finance_amount": 80000}')) $$, 'Backoffice adds the amounts later, without a reason');
select lives_ok($$ select public.record_payment(tests.id('b1'), 'customer', 100, 'cash', public.today_ist()) $$, 'And then takes payments');

select * from finish();
rollback;
