-- Selling spare parts at the counter: bills, returns, bill numbers, and who may do what.
begin;
\ir _fixtures.sql
select plan(65);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.part(p_no text, p_name text, p_unit text, p_price integer, p_stock numeric) returns uuid language sql as $$
  select public.create_part(jsonb_build_object('part_no', p_no, 'name', p_name, 'category', 'engine', 'unit', p_unit, 'price', p_price), p_stock) $$;
create function tests.stock(p text) returns numeric language sql security definer as $$ select stock from public.parts where id = tests.id(p) $$;
create function tests.line(p text, q numeric) returns jsonb language sql as $$ select jsonb_build_object('part_id', tests.id(p), 'quantity', q) $$;
create function tests.sell(p_lines jsonb, p_total integer, p_method text default 'cash', p_mobile text default null, p_name text default null,
                           p_no integer default null, p_days integer default 0) returns uuid language sql as $$
  select public.sell_parts(p_lines, p_total, p_method, public.today_ist() - p_days, p_mobile, p_name, p_no) $$;
create function tests.back(p text, p_lines jsonb, p_reason text default 'Wrong size') returns uuid language sql as $$
  select public.return_parts(tests.id(p), p_lines, 'cash', p_reason) $$;
grant execute on all functions in schema tests to authenticated;

select tests.login('30000000-0000-0000-0000-0000000000a4');
insert into t select 'plug', tests.part('SP', 'Spark plug', 'piece', 120, 10);
insert into t select 'oil', tests.part('OIL', 'Engine oil', 'litre', 425, 5);
insert into t select 'other', tests.part('HID', 'Old kit', 'set', 500, 3);
select public.set_part_hidden(tests.id('other'), true);
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120) $$, '42501', 'The Backoffice login can''t do this.', 'Backoffice makes no bill');

select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120) $$, '42501', 'The Sale login can''t do this.', 'Nor does Sale');
select throws_ok($$ select public.part_customer_name('9000000001') $$, '42501', 'The Sale login can''t do this.', 'Sale looks up no parts customer');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select tests.sell('[]', 0) $$, '23514', 'Add at least one part.', 'A bill needs parts');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1), tests.line('plug', 2)), 360) $$, '23514', 'A part is listed twice. Put its full quantity on one line.', 'A part is on one line');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 0)), 0) $$, '23514', 'Enter the quantity of Spark plug.', 'With a quantity');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1.5)), 180) $$, '23514', 'Enter a whole number: only litres can have decimals.', 'A whole one for pieces');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 11)), 1320) $$, '23514', 'Only 10 pieces of Spark plug in stock.', 'Never more than the stock');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('other', 1)), 500) $$, '23514', 'Old kit is hidden. Show it again before selling it.', 'Hidden parts are not sold');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 100) $$, '23514', 'A price has changed: the total is now ₹ 120. Check the bill and save again.', 'A changed price is noticed');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cheque') $$, '23514', 'Choose cash, UPI or card.', 'Cheques are not taken');
select throws_ok($$ select public.sell_parts(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', public.today_ist() + 1) $$, '23514', 'The date of the sale can''t be in the future.', 'No future bills');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', '98765') $$, '23514', 'Enter a 10-digit mobile number.', 'A real mobile number');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', '9777700001') $$, '23514', 'Enter the customer''s name.', 'A new customer needs a name');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, 'Ravi') $$, '23514', 'Enter the customer''s mobile number, or leave both empty.', 'And a name needs a mobile');
select is(array[tests.stock('plug'), tests.stock('oil')], array[10.00, 5.00], 'Refused bills change no stock');
select lives_ok($$ insert into t select 'b1', tests.sell(jsonb_build_array(tests.line('plug', 2), tests.line('oil', 0.8)), 580) $$, 'Service sells to a walk-in customer');
select is(array[tests.stock('plug'), tests.stock('oil')], array[8.00, 4.20], 'The stock goes down');
select is((select array[number, total] from public.part_bills where id = tests.id('b1')), array[1, 580], 'The bill has a number and a total');
select is((select customer_name from public.part_bills where id = tests.id('b1')), null::text, 'And no customer');
select lives_ok($$ insert into t select 'b2', tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'upi', '97777 00001', 'Ravi K') $$, 'And to a new customer');
select is(public.part_customer_name('9777700001'), 'Ravi K', 'Who is found by mobile next time');
select is(public.part_customer_name('9777700009'), null::text, 'An unknown mobile gives nothing');
select lives_ok($$ insert into t select 'b3', tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'card', '9777700001', 'Someone else') $$, 'A known customer is used again');
select is((select customer_name from public.part_bills where id = tests.id('b3')), 'Ravi K', 'With the name on record');
select is((select count(*)::int from public.customers), 0, 'Service still sees no customers');
select throws_ok($$ update public.part_bills set total = 1 $$, '42501', null, 'Bills are not edited');
select throws_ok($$ delete from public.part_bill_lines $$, '42501', null, 'Nor deleted');
select throws_ok($$ select public.set_manual_bill_numbers(true) $$, '42501', 'The Service login can''t do this.', 'Service does not choose the numbering');

-- returns
select throws_ok($$ select tests.back('b1', jsonb_build_array(tests.line('plug', 1)), ' ') $$, '23514', 'Give the reason for the return.', 'A return needs a reason');
select throws_ok($$ select tests.back('b1', '[]') $$, '23514', 'Choose the parts that came back.', 'And parts');
select throws_ok($$ select tests.back('b2', jsonb_build_array(tests.line('oil', 1))) $$, '23514', 'That part is not on this bill.', 'From that bill');
select throws_ok($$ select tests.back('b1', jsonb_build_array(tests.line('plug', 3))) $$, '23514', 'Only 2 pieces of Spark plug can come back on this bill.', 'No more than were sold');
select lives_ok($$ select tests.back('b1', jsonb_build_array(tests.line('plug', 1), tests.line('oil', 0.3))) $$, 'Some parts come back');
select is(array[tests.stock('plug'), tests.stock('oil')], array[7.00, 4.50], 'Into stock');
select is((select total from public.part_returns), 248, 'At the price on the bill');
select is((select fully_returned from public.part_bills where id = tests.id('b1')), false, 'The bill still stands');
select throws_ok($$ select tests.back('b1', jsonb_build_array(tests.line('plug', 2))) $$, '23514', 'Only 1 piece of Spark plug can come back on this bill.', 'Earlier returns count');
select lives_ok($$ select tests.back('b1', jsonb_build_array(tests.line('plug', 1), tests.line('oil', 0.5))) $$, 'Then the rest');
select is((select sum(total)::int from public.part_returns), 580, 'Exactly what was paid is given back');
select is((select fully_returned from public.part_bills where id = tests.id('b1')), true, 'The bill is fully returned');
select lives_ok($$ insert into t select 'old', tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, null, 8) $$, 'A bill from 8 days ago is entered late');
select throws_ok($$ select tests.back('old', jsonb_build_array(tests.line('plug', 1))) $$, '23514', 'Parts can be returned within 7 days. After that, ask your admin.', 'Too late for Service');
select lives_ok($$ insert into t select 'week', tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, null, 7) $$, 'One from 7 days ago');
select lives_ok($$ select tests.back('week', jsonb_build_array(tests.line('plug', 1))) $$, 'Can still be returned');

select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select tests.back('old', jsonb_build_array(tests.line('plug', 1))) $$, 'The Admin can take the older one back');
select is((select count(*)::int from public.parts x where x.stock <> (select coalesce(sum(m.quantity), 0) from public.part_movements m where m.part_id = x.id)), 0, 'Stock is the sum of its history');
select is((select count(*)::int from public.activity_log where action in ('parts_sold', 'parts_returned')), 9, 'Every sale and return is in the log');

-- typed bill numbers
select lives_ok($$ select public.set_manual_bill_numbers(true) $$, 'The Admin chooses typed numbers');
select is((select manual_receipt_numbers from public.dealers), false, 'Receipts keep their own choice');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120) $$, '23514', 'Enter the number on the paper bill.', 'The number is then needed');
select lives_ok($$ insert into t select 'm1', tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, 1) $$, 'It may equal one the app gave');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, 1) $$, '23514', 'Bill number 1 is already used.', 'But is typed once');
select lives_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, 5) $$, 'Numbers are skipped');

select tests.login('30000000-0000-0000-0000-0000000000a4');
select is((select array[first_no, last_no, missing::int] from public.missing_bill_numbers), array[2, 4, 3], 'Backoffice sees the gap');
select is((select count(*)::int from public.part_bills), 7, 'And every bill');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select lives_ok($$ select tests.back('m1', jsonb_build_array(tests.line('plug', 1))) $$, 'A bill with a wrong number is returned');
select lives_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, 1) $$, 'Its number can be typed again');

select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.set_manual_bill_numbers(false);
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120, 'cash', null, null, 9) $$, '23514', 'The app now numbers the bills itself. Refresh the page and try again.', 'A typed number is refused when the app numbers');
select lives_ok($$ insert into t select 'auto', tests.sell(jsonb_build_array(tests.line('plug', 1)), 120) $$, 'And the app numbers again');
select is((select number from public.part_bills where id = tests.id('auto')), 6, 'Going on where it stopped');

-- others

select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.part_bills) + (select count(*)::int from public.part_returns) + (select count(*)::int from public.part_bill_lines), 0, 'Sale sees no bills');

select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.part_bills) + (select count(*)::int from public.missing_bill_numbers), 0, 'Nor does another dealer');
select throws_ok($$ select tests.sell(jsonb_build_array(tests.line('plug', 1)), 120) $$, '42501', null, 'Who can sell no part of ours');
select throws_ok($$ select tests.back('b2', jsonb_build_array(tests.line('plug', 1))) $$, '42501', null, 'Nor take one back');

select * from finish();
rollback;
