-- Spare parts: the list, receiving, adjusting, the stock history, and who may do what.
begin;
\ir _fixtures.sql
select plan(61);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.part(p_changes jsonb default '{}') returns jsonb language sql as $$
  select '{"part_no": "bs-100", "name": "Brake shoe set", "category": "brakes", "unit": "set", "price": 450, "reorder_level": 5}'::jsonb || p_changes $$;
create function tests.stock(p text) returns numeric language sql security definer as $$ select stock from public.parts where id = tests.id(p) $$;
create function tests.line(p text, q numeric) returns jsonb language sql as $$ select jsonb_build_object('part_id', tests.id(p), 'quantity', q) $$;
create function tests.receive(p_invoice text, p_lines jsonb) returns uuid language sql as $$
  select public.receive_parts('45000000-0000-0000-0000-00000000000a', p_invoice, public.today_ist(), p_lines) $$;
grant execute on all functions in schema tests to authenticated;

-- ------------------------------------------------------------ The parts list
select tests.login('30000000-0000-0000-0000-0000000000a4');
select lives_ok($$ insert into t select 'shoe', public.create_part(tests.part(), 12) $$, 'Backoffice adds a part with the stock on the shelf');
select is((select part_no from public.parts), 'BS-100', 'Part numbers are kept in capitals');
select is(tests.stock('shoe'), 12.00, 'The opening stock counts');
select throws_ok($$ select public.create_part(tests.part()) $$, '23505', 'Part number BS-100 is already on your list: Brake shoe set.', 'A part number is used once');
select throws_ok($$ select public.create_part(tests.part('{"part_no": " "}')) $$, '23514', 'Enter the part number.', 'A part number is needed');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X", "price": "12.5"}')) $$, '23514', 'Enter the selling price in whole rupees.', 'Prices have no paise');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X", "price": 0}')) $$, '23514', 'Enter the selling price in whole rupees.', 'A price is needed');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X", "category": "x"}')) $$, '23514', 'Choose the category.', 'The category comes from the list');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X"}'), 1.5) $$, '23514', 'Enter a whole number: only litres can have decimals.', 'Sets are whole');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X", "model_ids": ["40000000-0000-0000-0000-0000000000ff"]}')) $$, '23514', 'Choose models from your catalogue.', 'Models come from the catalogue');
select lives_ok($$ insert into t select 'oil', public.create_part(tests.part('{"part_no": "OIL-1", "name": "Engine oil", "category": "oils", "unit": "litre", "price": 420, "model_ids": ["40000000-0000-0000-0000-000000000002"]}'), 0.8) $$, 'Litres can have decimals, and a part can fit chosen models');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X", "unit": "litre"}'), 0.805) $$, '23514', 'Litres can have two decimals at most.', 'But only two');

select lives_ok($$ select public.update_part(tests.id('shoe'), 1, tests.part('{"price": 475}')) $$, 'Backoffice changes the price');
select throws_ok($$ select public.update_part(tests.id('shoe'), 1, tests.part('{"price": 480}')) $$, '23514', 'This part was changed by someone else. Close this and try again.', 'An old copy is not saved');
select throws_ok($$ select public.update_part(tests.id('shoe'), 2, tests.part('{"unit": "piece"}')) $$, '23514', 'The unit can''t change once the part has stock history.', 'The unit stays');
select throws_ok($$ select public.update_part(tests.id('shoe'), 2, tests.part('{"part_no": "oil-1"}')) $$, '23505', 'Part number OIL-1 is already on your list: Engine oil.', 'Nor can it take another part''s number');

-- ------------------------------------------------------------ Receiving
select tests.login('30000000-0000-0000-0000-0000000000a3');
select lives_ok($$ insert into t select 'plug', public.create_part(tests.part('{"part_no": "SP-9", "name": "Spark plug", "category": "engine", "unit": "piece", "price": 120}')) $$, 'Service adds a new part while receiving');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X"}'), 5) $$, '42501', 'The Service login can''t do this.', 'But not stock without a receipt');
select throws_ok($$ select public.update_part(tests.id('shoe'), 2, tests.part('{"price": 1}')) $$, '42501', 'The Service login can''t do this.', 'And edits no details');
select throws_ok($$ select public.set_part_hidden(tests.id('shoe'), true) $$, '42501', 'The Service login can''t do this.', 'And hides nothing');
select throws_ok($$ select tests.receive('P-1', '[]') $$, '23514', 'Add at least one part.', 'A receipt needs parts');
select throws_ok($$ select tests.receive(' ', jsonb_build_array(tests.line('shoe', 1))) $$, '23514', 'Enter the vendor''s invoice number.', 'And an invoice number');
select throws_ok($$ select tests.receive('P-1', jsonb_build_array(tests.line('shoe', 1), tests.line('shoe', 2))) $$, '23514', 'A part is listed twice. Put its full quantity on one line.', 'A part is on one line');
select throws_ok($$ select tests.receive('P-1', jsonb_build_array(tests.line('plug', 2), tests.line('shoe', 0))) $$, '23514', 'Enter the quantity of Brake shoe set.', 'Each line needs a quantity');
select is(tests.stock('plug'), 0.00, 'A refused receipt changes no stock');
select throws_ok($$ select public.receive_parts('45000000-0000-0000-0000-00000000000a', 'P-1', public.today_ist() + 1, jsonb_build_array(tests.line('shoe', 1))) $$, '23514', 'The date received can''t be in the future.', 'No future receipts');
select lives_ok($$ insert into t select 'r1', tests.receive('P-1', jsonb_build_array(tests.line('plug', 20), tests.line('shoe', 8), tests.line('oil', 4.5))) $$, 'Service receives a delivery');
select is(array[tests.stock('plug'), tests.stock('shoe'), tests.stock('oil')], array[20.00, 20.00, 5.30], 'Stock goes up for each part');
select is((select supplies_parts from public.vendors where id = '45000000-0000-0000-0000-00000000000a'), true, 'The vendor is marked as supplying parts');
select throws_ok($$ select tests.receive('p-1', jsonb_build_array(tests.line('plug', 1))) $$, '23514', null, 'The same invoice is not entered twice');
select is((select count(*)::int from public.part_last_vendor), 3, 'The last vendor of each part is known');
select is((select version from public.parts where id = tests.id('shoe')), 2, 'Receiving doesn''t get in the way of an edit');
select throws_ok($$ select public.cancel_part_receipt(tests.id('r1'), 'x') $$, '42501', 'The Service login can''t do this.', 'Service cancels no receipt');
select throws_ok($$ select public.adjust_part(tests.id('shoe'), 'lost', 1) $$, '42501', 'The Service login can''t do this.', 'Service adjusts no stock');
select throws_ok($$ insert into public.vendors (dealer_id, name, supplies_parts) values ('20000000-0000-0000-0000-00000000000a', 'New parts vendor', true) $$, '42501', null, 'Service adds no vendor');
select throws_ok($$ update public.parts set stock = 99 $$, '42501', null, 'The app can''t set the stock');
select throws_ok($$ insert into public.part_movements (dealer_id, part_id, kind, quantity) values ('20000000-0000-0000-0000-00000000000a', tests.id('shoe'), 'count', 5) $$, '42501', null, 'Nor write the history');

-- ------------------------------------------------------------ Sale sees no parts
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.parts) + (select count(*)::int from public.part_movements), 0, 'Sale sees no parts');
select is((select count(*)::int from public.part_receipts) + (select count(*)::int from public.part_receipt_lines), 0, 'And no receipts');
select throws_ok($$ select public.create_part(tests.part('{"part_no": "X"}')) $$, '42501', 'The Sale login can''t do this.', 'Sale adds no part');
select throws_ok($$ select tests.receive('P-2', jsonb_build_array(tests.line('plug', 1))) $$, '42501', 'The Sale login can''t do this.', 'Sale receives no parts');

-- ------------------------------------------------------------ Another dealer
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.parts) + (select count(*)::int from public.part_movements) + (select count(*)::int from public.part_receipts), 0, 'Another dealer sees nothing');
select throws_ok($$ select public.adjust_part(tests.id('shoe'), 'lost', 1) $$, '42501', 'Record not found.', 'And adjusts nothing');
select throws_ok($$ select public.cancel_part_receipt(tests.id('r1'), 'x') $$, '42501', 'Record not found.', 'And cancels nothing');
select throws_ok($$ select public.set_part_hidden(tests.id('shoe'), true) $$, '42501', 'Record not found.', 'And hides nothing');

-- ------------------------------------------------------------ Adjusting and cancelling
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.adjust_part(tests.id('shoe'), 'lost', 1) $$, '42501', 'The Backoffice login can''t do this.', 'Backoffice adjusts no stock');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.adjust_part(tests.id('shoe'), 'count', 18, 'Counted twice') $$, 'Admin enters the counted stock');
select is(tests.stock('shoe'), 18.00, 'The stock is what was counted');
select throws_ok($$ select public.adjust_part(tests.id('shoe'), 'count', 18) $$, '23514', 'The stock is already 18 sets.', 'Nothing to correct');
select throws_ok($$ select public.adjust_part(tests.id('shoe'), 'damaged', 19) $$, '23514', 'Only 18 sets in stock.', 'Stock never goes below zero');
select lives_ok($$ select public.adjust_part(tests.id('plug'), 'damaged', 1) $$, 'Admin takes out a damaged part');
select is((select summary from public.activity_log where action = 'part_stock_adjusted' and entity_id = tests.id('shoe')),
  'Stock of BS-100 Brake shoe set changed from 20 to 18 sets: count corrected. Counted twice', 'It is in the activity log');
select throws_ok($$ select public.cancel_part_receipt(tests.id('r1'), 'Wrong vendor') $$, '23514', 'Only 19 pieces of Spark plug left, so this receipt can''t be cancelled. Adjust the stock instead.', 'A receipt whose parts are gone stays');
select public.adjust_part(tests.id('plug'), 'count', 20);
select lives_ok($$ select public.cancel_part_receipt(tests.id('r1'), 'Wrong vendor') $$, 'Admin cancels a wrong receipt');
select is(array[tests.stock('plug'), tests.stock('shoe'), tests.stock('oil')], array[0.00, 10.00, 0.80], 'Its parts leave the stock');
select lives_ok($$ select tests.receive('P-1', jsonb_build_array(tests.line('plug', 20))) $$, 'The invoice can then be entered again');
select is((select count(*)::int from public.parts x where x.stock <> (select coalesce(sum(quantity), 0) from public.part_movements m where m.part_id = x.id)), 0, 'Stock is always the sum of its history');

select lives_ok($$ select public.set_part_hidden(tests.id('oil'), true) $$, 'Admin hides a part');
select throws_ok($$ select tests.receive('P-3', jsonb_build_array(tests.line('oil', 1))) $$, '23514', 'Engine oil is hidden. Show it again before receiving it.', 'A hidden part is not received');

select tests.login(null);
reset role;
select throws_ok($$ update public.part_movements set quantity = 1 $$, '42501', 'Stock history can''t be changed or deleted.', 'Even the database refuses to change the history');
select throws_ok($$ update public.parts set stock = -1 where id = tests.id('shoe') $$, '23514', null, 'Or a stock below zero');

select * from finish();
rollback;
