-- Selling prices: changed on their own or with a delivery, by Admin, Service and Backoffice.
begin;
\ir _fixtures.sql
select plan(26);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.price(p text) returns integer language sql security definer as $$ select price from public.parts where id = tests.id(p) $$;
create function tests.stock(p text) returns numeric language sql security definer as $$ select stock from public.parts where id = tests.id(p) $$;
create function tests.logged() returns text language sql security definer as $$
  select string_agg(summary, ' | ' order by id) from public.activity_log where action = 'part_price_changed' $$;
create function tests.new_part(p_no text, p_name text) returns uuid language sql as $$
  select public.create_part(jsonb_build_object('part_no', p_no, 'name', p_name, 'category', 'brakes', 'unit', 'set', 'price', 450)) $$;
create function tests.receive(p_invoice text, p_prices jsonb) returns uuid language sql as $$
  select public.receive_parts('45000000-0000-0000-0000-00000000000a', p_invoice, public.today_ist(),
    jsonb_build_array(jsonb_build_object('part_id', tests.id('shoe'), 'quantity', 5), jsonb_build_object('part_id', tests.id('pad'), 'quantity', 2)), p_prices) $$;
create function tests.new_price(p text, p_old text, p_new text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('part_id', tests.id(p), 'old_price', p_old, 'price', p_new)) $$;
grant execute on all functions in schema tests to authenticated;

select tests.login('30000000-0000-0000-0000-0000000000a4');
insert into t select 'shoe', tests.new_part('BS-1', 'Brake shoe');
insert into t select 'pad', tests.new_part('BP-1', 'Brake pad');
insert into t select 'other', tests.new_part('BO-1', 'Brake lever');
select lives_ok($$ select public.set_part_price(tests.id('shoe'), 450, 460) $$, 'Backoffice changes a price');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select lives_ok($$ select public.set_part_price(tests.id('shoe'), 460, 470) $$, 'Service changes a price');
select is(tests.price('shoe'), 470, 'It is the new price');
select throws_ok($$ select public.set_part_price(tests.id('shoe'), 460, 480) $$, '23514', null, 'A price changed meanwhile is not overwritten');
select throws_ok($$ select public.set_part_price(tests.id('shoe'), 470, 0) $$, '23514', 'Enter the selling price of Brake shoe in whole rupees.', 'A price can''t be zero');
select throws_ok($$ select public.set_part_price(tests.id('shoe'), 470, -5) $$, '23514', null, 'Nor below zero');
select throws_ok($$ select public.set_part_price(tests.id('shoe'), 470, null) $$, '23514', null, 'Nor empty');
select lives_ok($$ select public.set_part_price(tests.id('shoe'), 470, 470) $$, 'The same price is no change');
select throws_ok($$ update public.parts set price = 1 $$, '42501', null, 'The app can''t write prices directly');

select lives_ok($$ select tests.receive('A-1', tests.new_price('shoe', '470', '500')) $$, 'Service receives with a new price');
select is(array[tests.price('shoe'), tests.price('pad')], array[500, 450], 'Only that price changes');
select is(array[tests.stock('shoe'), tests.stock('pad')], array[5.00, 2.00], 'And the stock goes up');
select throws_ok($$ select tests.receive('A-2', tests.new_price('pad', '440', '480')) $$, '23514', null, 'An old copy of a price is refused');
select throws_ok($$ select tests.receive('A-2', tests.new_price('pad', '450', '12.5')) $$, '23514', 'Enter the selling price of Brake pad in whole rupees.', 'Prices have no paise');
select throws_ok($$ select tests.receive('A-2', tests.new_price('other', '450', '480')) $$, '23514', 'A price was sent for a part that isn''t in this delivery.', 'Only parts of the delivery');
select throws_ok($$ select tests.receive('A-2', '{}') $$, '23514', 'Check the prices and save again.', 'Prices come as a list');
select is(array[tests.stock('shoe'), tests.stock('pad')], array[5.00, 2.00], 'A refused price saves no stock');
select lives_ok($$ select public.receive_parts('45000000-0000-0000-0000-00000000000a', 'A-3', public.today_ist(), jsonb_build_array(jsonb_build_object('part_id', tests.id('pad'), 'quantity', 1))) $$, 'Prices are optional');
select throws_ok($$ select public.apply_part_price(null, null, '1', '2') $$, '42501', null, 'The inner step can''t be called');

reset role;
select is(tests.logged(), format('Price of BS-1 Brake shoe changed from %s to %s | Price of BS-1 Brake shoe changed from %s to %s | Price of BS-1 Brake shoe changed from %s to %s',
  public.inr(450), public.inr(460), public.inr(460), public.inr(470), public.inr(470), public.inr(500)), 'Each change is logged once, with both prices');

select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select public.set_part_price(tests.id('shoe'), 500, 1) $$, '42501', 'The Sale login can''t do this.', 'Sale changes no price');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.set_part_price(tests.id('shoe'), 500, 510) $$, 'Admin changes a price');
select lives_ok($$ select public.cancel_part_receipt((select id from public.part_receipts where invoice_no = 'A-1'), 'Wrong delivery') $$, 'Admin cancels the delivery');
select is(tests.price('shoe'), 510, 'The price stays');
select tests.login('30000000-0000-0000-0000-0000000000b1');
select throws_ok($$ select public.set_part_price(tests.id('shoe'), 510, 1) $$, null, null, 'Another dealer can''t');
select is(tests.price('shoe'), 510, 'And nothing changed');

select * from finish();
rollback;
