-- The workshop: finding a bike, job cards, their parts and stock, the bill, and who may do what.
begin;
\ir _fixtures.sql
select plan(107);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.part(p_no text, p_name text, p_unit text, p_price integer, p_stock numeric) returns uuid language sql as $$
  select public.create_part(jsonb_build_object('part_no', p_no, 'name', p_name, 'category', 'engine', 'unit', p_unit, 'price', p_price), p_stock) $$;
create function tests.stock(p text) returns numeric language sql security definer as $$ select stock from public.parts where id = tests.id(p) $$;
create function tests.card(p text) returns public.job_cards language sql security definer as $$ select * from public.job_cards where id = tests.id(p) $$;
create function tests.amount(p text, p_part text) returns integer language sql security definer as $$
  select amount from public.job_card_parts where job_card_id = tests.id(p) and part_id = tests.id(p_part) $$;
create function tests.outside(p_changes jsonb default '{}') returns jsonb language sql as $$
  select '{"registration_no": "tn 23-aq 5518", "chassis_no": "MBLHA10", "engine_no": "HA10E", "model_name": "Hero Splendor Plus", "colour": "black"}'::jsonb || p_changes $$;
create function tests.open(p_bike jsonb, p_mobile text default '9843122075', p_name text default null, p_type text default 'paid',
                           p_at timestamptz default now() + interval '1 hour', p_km integer default 6420) returns uuid language sql as $$
  select public.open_job_card(p_bike, p_mobile, p_name, p_km, p_type, array[' Clutch slips ', ' ', 'Engine  noise'], p_at) $$;
create function tests.use(p text, p_part text, p_qty numeric, p_warranty boolean default false) returns void language sql as $$
  select public.set_job_card_part(tests.id(p), tests.id(p_part), p_qty, p_warranty) $$;
grant execute on all functions in schema tests to authenticated;

-- a bike sold here to Arun Kumar, and one in stock
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50AAAA000001', 'JF50E0000001', public.today_ist() - 30),
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50AAAA000002', 'JF50E0000002', public.today_ist() - 30);
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-000000000001');
select public.record_retail((select id from public.bookings), 'INV-W1', public.today_ist() - 20, 'cash', p_amounts => tests.amounts(), p_details => tests.details());
select throws_ok($$ select public.find_bikes('ME4JF') $$, '42501', 'The Sale login can''t do this.', 'Sale finds no bikes for the workshop');
select throws_ok($$ select tests.open(tests.outside()) $$, '42501', 'The Sale login can''t do this.', 'And opens no job card');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select public.save_insurance((select id from public.retails), 'New India', 'pol-1', public.today_ist() - 20);
select public.save_registration((select id from public.retails), 'TN25BK1274');
insert into t select 'plug', tests.part('SP', 'Spark plug', 'piece', 120, 10);
insert into t select 'oil', tests.part('OIL', 'Engine oil', 'litre', 425, 5);
insert into t select 'clutch', tests.part('CL', 'Clutch set', 'set', 890, 2);
insert into t select 'hidden', tests.part('HID', 'Old kit', 'set', 500, 3);
select public.set_part_hidden(tests.id('hidden'), true);
select throws_ok($$ select tests.open(tests.outside()) $$, '42501', 'The Backoffice login can''t do this.', 'Backoffice opens no job card');

-- ------------------------------------------------------------ Finding a bike
select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select public.find_bikes(' tn-2 ') $$, '23514', 'Type at least 4 letters or digits.', 'A search needs 4 characters');
select is((select array[customer_name, model_name, registration_no] from public.find_bikes('tn25 bk-1274')), array['Arun Kumar', 'Honda Activa 6G Standard', 'TN25BK1274'], 'A sold bike is found by registration');
select is((select vehicle_id from public.find_bikes('000001')), '70000000-0000-0000-0000-000000000001'::uuid, 'By chassis number');
select is((select vehicle_id from public.find_bikes('+91 98431 22075')), '70000000-0000-0000-0000-000000000001'::uuid, 'And by mobile');
select is((select count(*)::int from public.find_bikes('ME4JF50')), 1, 'A bike in stock is not found');

-- ------------------------------------------------------------ Check-in
select throws_ok($$ select tests.open('{"vehicle_id": "70000000-0000-0000-0000-000000000002"}') $$, '42501', 'Record not found.', 'A bike in stock can''t come in');
select throws_ok($$ select tests.open(tests.outside('{"registration_no": "TN1"}')) $$, '23514', 'Enter the registration number, 6 to 12 letters and digits.', 'An outside bike needs its registration');
select throws_ok($$ select tests.open(tests.outside('{"chassis_no": "AB12"}')) $$, '23514', 'Enter the chassis number, 6 to 20 letters and digits.', 'Its chassis number');
select throws_ok($$ select tests.open(tests.outside('{"engine_no": ""}')) $$, '23514', 'Enter the engine number, 5 to 20 letters and digits.', 'Its engine number');
select throws_ok($$ select tests.open(tests.outside('{"model_name": null}')) $$, '23514', 'Enter the make and model.', 'Its model');
select throws_ok($$ select tests.open(tests.outside('{"colour": " "}')) $$, '23514', 'Enter the colour.', 'And its colour');
select throws_ok($$ select tests.open(tests.outside('{"registration_no": "TN25BK1274"}')) $$, '23514', null, 'A bike sold here is not an outside bike');
select throws_ok($$ select tests.open(tests.outside('{"chassis_no": "ME4JF50AAAA000002"}')) $$, '23514', null, 'Nor is one in stock');
select throws_ok($$ select tests.open(tests.outside(), '98765') $$, '23514', 'Enter a 10-digit mobile number.', 'The customer needs a mobile number');
select throws_ok($$ select tests.open(tests.outside(), '9777700001') $$, '23514', 'Enter the customer''s name.', 'A new customer needs a name');
select throws_ok($$ select tests.open(tests.outside(), p_type => 'wash') $$, '23514', 'Choose the type of job.', 'The type comes from the list');
select throws_ok($$ select tests.open(tests.outside(), p_km => -1) $$, '23514', 'Enter the kilometre reading.', 'The kilometres are needed');
select throws_ok($$ select tests.open(tests.outside(), p_at => now() - interval '1 day') $$, '23514', 'The promised date can''t be in the past.', 'Nothing is promised for yesterday');
select is((select count(*)::int from public.workshop_bikes), 0, 'A refused check-in adds no bike');

select lives_ok($$ insert into t select 'j1', tests.open('{"vehicle_id": "70000000-0000-0000-0000-000000000001"}', p_type => 'warranty') $$, 'A bike sold here comes in');
select is((tests.card('j1')).number, 1, 'Job cards have numbers');
select is((tests.card('j1')).complaints, array['Clutch slips', 'Engine noise'], 'Complaints are tidied');
select is(array[(tests.card('j1')).registration_no, (tests.card('j1')).customer_name, (tests.card('j1')).status], array['TN25BK1274', 'Arun Kumar', 'open'], 'It has the bike and the customer');
select throws_ok($$ select tests.open('{"vehicle_id": "70000000-0000-0000-0000-000000000001"}') $$, '23514', 'This bike is already in the workshop: job card JC-1.', 'One job card at a time');
select is((select open_card_no from public.find_bikes('TN25BK1274')), 1, 'The search shows its open job card');
select lives_ok($$ insert into t select 'j2', tests.open(tests.outside(), '9777700001', 'Velu S') $$, 'An outside bike comes in with a new customer');
select is((tests.card('j2')).registration_no, 'TN23AQ5518', 'Its registration is tidied');
select throws_ok($$ select tests.open(tests.outside('{"chassis_no": "OTHER123", "engine_no": "OTHER"}'), '9777700001') $$, '23514', null, 'The same outside bike is not added twice');
select is((select count(*)::int from public.customers), 0, 'Service still sees no customers');
select throws_ok($$ update public.job_cards set total = 1 $$, '42501', null, 'Job cards are not written directly');
select throws_ok($$ insert into public.job_card_parts (job_card_id, part_id, dealer_id, quantity, price, amount) values (tests.id('j1'), tests.id('plug'), '20000000-0000-0000-0000-00000000000a', 1, 1, 1) $$, '42501', null, 'Nor their parts');
select throws_ok($$ select public.take_bill_number('20000000-0000-0000-0000-00000000000a', false, null) $$, '42501', null, 'Inner steps can''t be called');

-- ------------------------------------------------------------ Work and parts
select lives_ok($$ select tests.use('j1', 'oil', 0.8) $$, 'Oil is used');
select is(array[tests.stock('oil'), tests.amount('j1', 'oil')], array[4.2, 340], 'It leaves the stock, at its price');
select is((tests.card('j1')).status, 'in_progress', 'The first part starts the work');
select lives_ok($$ select tests.use('j1', 'clutch', 1, true) $$, 'A part under warranty');
select is(array[tests.stock('clutch'), tests.amount('j1', 'clutch')], array[1.0, 0], 'Leaves the stock and costs nothing');
select throws_ok($$ select tests.use('j2', 'clutch', 1, true) $$, '23514', 'Only a Warranty job card can have parts under warranty.', 'Only on a Warranty job card');
select lives_ok($$ select tests.use('j1', 'plug', 3) $$, 'Three plugs');
select lives_ok($$ select tests.use('j1', 'plug', 1) $$, 'Then only one');
select is(array[tests.stock('plug'), tests.amount('j1', 'plug')], array[9.0, 120], 'Two go back');
select throws_ok($$ select tests.use('j1', 'plug', 11) $$, '23514', 'Only 10 pieces of Spark plug in stock.', 'Never more than the stock');
select lives_ok($$ select tests.use('j1', 'plug', 10) $$, 'But all of it');
select lives_ok($$ select tests.use('j1', 'plug', 1) $$, 'And back');
select throws_ok($$ select tests.use('j1', 'plug', 1.5) $$, '23514', 'Enter a whole number: only litres can have decimals.', 'Whole pieces');
select throws_ok($$ select tests.use('j1', 'hidden', 1) $$, '23514', 'Old kit is hidden. Show it again before using it.', 'Hidden parts are not used');
select public.set_part_price(tests.id('plug'), 120, 150);
select lives_ok($$ select tests.use('j1', 'plug', 2) $$, 'One more after a price change');
select is(tests.amount('j1', 'plug'), 240, 'Keeps the price of the day it was added');
select lives_ok($$ select tests.use('j1', 'plug', 0) $$, 'A part is taken off');
select is(array[tests.stock('plug'), (select count(*) from public.job_card_parts where part_id = tests.id('plug'))], array[10.0, 0], 'And is back in stock');
select is((select sum(quantity) from public.part_movements where job_card_id = tests.id('j1') and part_id = tests.id('plug')), 0.00, 'The stock history adds up');
select lives_ok($$ select public.add_job_card_work(tests.id('j1'), ' Clutch  replaced ') $$, 'Work is written down');
select throws_ok($$ select public.add_job_card_work(tests.id('j1'), ' ') $$, '23514', 'Type the work done.', 'Not empty work');
select is((select text from public.job_card_work), 'Clutch replaced', 'Tidied');
select lives_ok($$ select public.remove_job_card_work(tests.id('j1'), (select id from public.job_card_work)) $$, 'And taken off');
select is((select count(*)::int from public.job_card_work), 0, 'It is gone');
select lives_ok($$ select public.set_job_card_notes(tests.id('j1'), ' Tyre wearing ') $$, 'Notes are kept');
select throws_ok($$ select public.update_job_card(tests.id('j1'), 1, 6500, 'warranty', '{}', now()) $$, '23514', 'This job card was changed by someone else. Close this and try again.', 'An old copy is not saved');
select lives_ok($$ select public.update_job_card(tests.id('j1'), (tests.card('j1')).version, 6500, 'repair', '{}', now()) $$, 'The type is corrected');
select is(tests.amount('j1', 'clutch'), 890, 'Without warranty its parts are charged');
select lives_ok($$ select public.update_job_card(tests.id('j1'), (tests.card('j1')).version, 6500, 'warranty', '{Noise}', now()) $$, 'Back to Warranty');
select lives_ok($$ select tests.use('j1', 'clutch', 1, true) $$, 'And ticked again');

-- ------------------------------------------------------------ Delivery and its bill
select throws_ok($$ select public.deliver_job_card(tests.id('j1'), 350, 690, 'upi') $$, '23514', 'Mark the bike ready for delivery first.', 'Only a ready bike goes out');
select lives_ok($$ select public.move_job_card(tests.id('j1'), 'ready') $$, 'The bike is ready');
select throws_ok($$ select tests.use('j1', 'plug', 1) $$, '23514', 'This job card is ready for delivery. Take it back to work first.', 'No parts are added to a ready one');
select throws_ok($$ select public.deliver_job_card(tests.id('j1'), null, 340, 'upi') $$, '23514', 'Enter the labour in whole rupees, or 0.', 'Labour is asked');
select throws_ok($$ select public.deliver_job_card(tests.id('j1'), 350, 600, 'upi') $$, '23514', 'The parts have changed: the total is now ₹ 690. Check the bill and save again.', 'The total must match');
select throws_ok($$ select public.deliver_job_card(tests.id('j1'), 350, 690, null) $$, '23514', 'Choose cash, UPI or card.', 'It is paid in full');
insert into t select 'b1', public.sell_parts(jsonb_build_array(jsonb_build_object('part_id', tests.id('plug'), 'quantity', 1)), 150, 'cash', public.today_ist());
select lives_ok($$ select public.deliver_job_card(tests.id('j1'), 350, 690, 'upi') $$, 'The bike goes out');
select is(array[(tests.card('j1')).bill_no, (tests.card('j1')).total, (tests.card('j1')).parts_total], array[2, 690, 340], 'Its bill follows the parts bill');
insert into t select 'b2', public.sell_parts(jsonb_build_array(jsonb_build_object('part_id', tests.id('plug'), 'quantity', 1)), 150, 'cash', public.today_ist());
select is((select number from public.part_bills where id = tests.id('b2')), 3, 'And the next parts bill follows it');
select throws_ok($$ select public.cancel_job_card(tests.id('j1'), 'x') $$, '23514', 'This job card is already delivered.', 'A delivered job card is not cancelled');
select throws_ok($$ select public.move_job_card(tests.id('j1'), 'ready') $$, '23514', null, 'Nor moved back');
select throws_ok($$ select public.reopen_job_card(tests.id('j1'), 'x') $$, '42501', 'The Service login can''t do this.', 'Nor reopened by Service');
select is((select array[visits, last_km] from public.find_bikes('TN25BK1274')), array[1, 6500], 'The visit counts');

-- a new owner, and a bill of zero
select lives_ok($$ insert into t select 'j3', tests.open('{"vehicle_id": "70000000-0000-0000-0000-000000000001"}', '9777700002', 'New Owner', 'free') $$, 'The bike comes back with a new owner');
select is((select customer_name from public.find_bikes('9777700002')), 'New Owner', 'Who is found by mobile');
select public.move_job_card(tests.id('j3'), 'ready');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.reopen_job_card(tests.id('j1'), 'Wrong labour') $$, '23514', 'This bike is in the workshop again: deliver or cancel JC-3 first.', 'One job card at a time, also when reopening');
select is((select customer_id from public.retails), '50000000-0000-0000-0000-000000000001'::uuid, 'The sale stays with the buyer');
select lives_ok($$ select public.deliver_job_card(tests.id('j3'), 0, 0, null) $$, 'Nothing to pay');
select is((tests.card('j3')).bill_no, 4, 'It still has a bill');

-- ------------------------------------------------------------ Reopening and cancelling
select throws_ok($$ select public.reopen_job_card(tests.id('j1'), ' ') $$, '23514', 'Give the reason for reopening.', 'Reopening needs a reason');
select lives_ok($$ select public.reopen_job_card(tests.id('j1'), 'Wrong labour') $$, 'The Admin reopens');
select is((tests.card('j1')).status, 'ready', 'It is ready again');
select throws_ok($$ select public.cancel_job_card(tests.id('j1'), 'x') $$, '23514', 'This job card already has bill 2. Correct it and deliver it again.', 'A billed job card is not cancelled');
select lives_ok($$ select public.deliver_job_card(tests.id('j1'), 300, 640, 'cash') $$, 'And goes out again');
select is(array[(tests.card('j1')).bill_no, (tests.card('j1')).total], array[2, 640], 'With the same bill number');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select tests.use('j2', 'plug', 4);
select throws_ok($$ select public.cancel_job_card(tests.id('j2'), '') $$, '23514', 'Give the reason for cancelling.', 'Cancelling needs a reason');
select lives_ok($$ select public.cancel_job_card(tests.id('j2'), 'Opened twice') $$, 'Service cancels a mistake');
select is(tests.stock('plug'), 8.00, 'Its parts are back in stock');
select throws_ok($$ select tests.use('j2', 'plug', 1) $$, '23514', 'This job card is cancelled.', 'It can''t be used any more');
select lives_ok($$ insert into t select 'j4', tests.open(jsonb_build_object('bike_id', (tests.card('j2')).bike_id), '9777700001') $$, 'The bike can come in again');

-- ------------------------------------------------------------ Typed bill numbers
select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.set_manual_bill_numbers(true);
select tests.login('30000000-0000-0000-0000-0000000000a3');
select public.move_job_card(tests.id('j4'), 'ready');
select throws_ok($$ select public.deliver_job_card(tests.id('j4'), 100, 100, 'cash') $$, '23514', 'Enter the number on the paper bill.', 'The number of the paper bill is asked');
select public.sell_parts(jsonb_build_array(jsonb_build_object('part_id', tests.id('plug'), 'quantity', 1)), 150, 'cash', public.today_ist(), p_bill_no => 501);
select throws_ok($$ select public.deliver_job_card(tests.id('j4'), 100, 100, 'cash', 501) $$, '23514', 'Bill number 501 is already used.', 'Also by a parts bill');
select lives_ok($$ select public.deliver_job_card(tests.id('j4'), 100, 100, 'cash', 504) $$, 'A free one is taken');
select throws_ok($$ select public.sell_parts(jsonb_build_array(jsonb_build_object('part_id', tests.id('plug'), 'quantity', 1)), 150, 'cash', public.today_ist(), p_bill_no => 504) $$, '23514', 'Bill number 504 is already used.', 'And not by a parts bill again');
select is((select array[first_no, last_no] from public.missing_bill_numbers), array[502, 503], 'Missing numbers count both kinds of bill');

-- ------------------------------------------------------------ Who sees what
select tests.login('30000000-0000-0000-0000-0000000000a4');
select is((select count(*)::int from public.job_cards), 4, 'Backoffice sees the job cards');
select throws_ok($$ select public.move_job_card(tests.id('j4'), 'ready') $$, '42501', 'The Backoffice login can''t do this.', 'But doesn''t work on them');
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.job_cards) + (select count(*)::int from public.job_card_parts) + (select count(*)::int from public.workshop_bikes), 0, 'Sale sees none');
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.job_cards) + (select count(*)::int from public.find_bikes('TN25BK1274')), 0, 'Nor does another dealer');
select throws_ok($$ select tests.use('j4', 'plug', 1) $$, '42501', 'Record not found.', 'Who can''t change them either');
select throws_ok($$ select tests.open(jsonb_build_object('bike_id', (tests.card('j2')).bike_id)) $$, '42501', 'Record not found.', 'Nor use its bikes');
reset role;
select is((select array_agg(distinct action order by action) from public.activity_log where entity_type = 'job_card'),
  array['job_card_cancelled', 'job_card_delivered', 'job_card_opened', 'job_card_reopened'], 'The four steps are in the activity log');

select * from finish();
rollback;
