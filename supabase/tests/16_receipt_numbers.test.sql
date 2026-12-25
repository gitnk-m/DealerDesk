-- Receipt numbers typed from the paper receipt, per dealer, and the list of missing ones.
begin;
\ir _fixtures.sql
select plan(26);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.pay(p_no integer default null, p_days integer default 0) returns uuid language sql as $$
  select public.record_payment(tests.id('b'), 'customer', 100, 'cash', public.today_ist() - p_days, null, p_no) $$;
grant execute on all functions in schema tests to authenticated;

select tests.login('30000000-0000-0000-0000-0000000000a2');
insert into t select 'b', public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Pearl White');
select lives_ok($$ select tests.pay() $$, 'The app numbers receipts by itself at first');
select throws_ok($$ select tests.pay(50) $$, '23514', 'The app now numbers the receipts itself. Refresh the page and try again.', 'A typed number is not taken then');
select throws_ok($$ select public.set_manual_receipt_numbers(true) $$, '42501', 'The Sale login can''t do this.', 'Sale doesn''t choose');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select public.set_manual_receipt_numbers(true) $$, '42501', 'The Backoffice login can''t do this.', 'Nor does Backoffice');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.set_manual_receipt_numbers(true) $$, 'The Admin chooses typed numbers');
select is((select count(*)::int from public.activity_log where action = 'receipt_numbers_changed'), 1, 'The change is in the log');
select public.set_manual_receipt_numbers(true);
select is((select count(*)::int from public.activity_log where action = 'receipt_numbers_changed'), 1, 'Choosing the same again is not');

select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select tests.pay() $$, '23514', 'Enter the number on the paper receipt.', 'The number is then needed');
select throws_ok($$ select tests.pay(0) $$, '23514', 'Enter the number on the paper receipt.', 'And must be a real one');
select lives_ok($$ select tests.pay(1, 3) $$, 'A typed number may equal one the app gave earlier');
select throws_ok($$ select tests.pay(1) $$, '23514', 'Receipt number 1 is already used.', 'But is typed once');
select is((select count(*)::int from public.missing_receipt_numbers), 0, 'Nothing is missing yet');
select lives_ok($$ insert into t select 'p3', tests.pay(3, 1) $$, 'Number 2 is skipped');
select tests.pay(10);
select results_eq($$ select first_no, last_no, missing, after_on, before_on from public.missing_receipt_numbers order by first_no $$,
  $$ values (2, 2, 1, public.today_ist() - 3, public.today_ist() - 1), (4, 9, 6, public.today_ist() - 1, public.today_ist()) $$, 'Gaps are listed with the dates around them');
select tests.pay(2);
select is((select array_agg(first_no) from public.missing_receipt_numbers), array[4], 'A number typed later is no longer missing');

select tests.login('30000000-0000-0000-0000-0000000000a4');
select lives_ok($$ select public.cancel_payment(tests.id('p3'), 'Wrong amount') $$, 'A receipt with a typed number is cancelled');
select is((select array_agg(first_no) from public.missing_receipt_numbers), array[4], 'It is not missing');
select lives_ok($$ select tests.pay(3) $$, 'Its number can be typed again');
select throws_ok($$ select tests.pay(3) $$, '23514', 'Receipt number 3 is already used.', 'Once');

select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.missing_receipt_numbers), 0, 'Service sees no missing numbers');
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is((select count(*)::int from public.missing_receipt_numbers), 0, 'Nor does another dealer');
select is((select manual_receipt_numbers from public.dealers), false, 'Whose own choice is unchanged');

select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.set_manual_receipt_numbers(false);
select lives_ok($$ insert into t select 'auto', tests.pay() $$, 'Back to the app''s numbers');
select is((select number from public.payments where id = tests.id('auto')), 2, 'Which go on where they stopped');
select is((select count(*)::int from public.payments where manual), 5, 'The typed ones stay as they were');
select tests.login(null);
reset role;
select throws_ok($$ insert into public.payments (dealer_id, booking_id, kind, number, manual, amount, method) values ('20000000-0000-0000-0000-00000000000a', tests.id('b'), 'receipt', 10, true, 1, 'cash') $$, '23505', null, 'Even the database refuses a number twice');

select * from finish();
rollback;
