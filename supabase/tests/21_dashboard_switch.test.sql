-- The Master switch for Workshop and parts, and the two new daily reminders.
begin;
\ir _fixtures.sql
select plan(40);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.part(p_no text, p_stock numeric, p_level numeric) returns uuid language sql as $$
  select public.create_part(jsonb_build_object('part_no', p_no, 'name', 'Part ' || p_no, 'category', 'engine', 'unit', 'piece', 'price', 100, 'reorder_level', p_level), p_stock) $$;
create function tests.open(p_reg text, p_at timestamptz) returns uuid language sql as $$
  select public.open_job_card(jsonb_build_object('registration_no', p_reg, 'chassis_no', p_reg || 'CH', 'engine_no', p_reg || 'EN', 'model_name', 'Hero Splendor', 'colour', 'Black'),
                              '9843122075', null, 500, 'repair', '{}', p_at) $$;
create function tests.reminder(p_kind text) returns text language plpgsql security definer as $$
begin
  delete from public.reminder_runs where profile_id = auth.uid();
  perform public.make_my_reminders();
  return (select title || ' / ' || body from public.notifications where recipient_id = auth.uid() and kind = p_kind);
end $$;
create function tests.switch(p_on boolean, p_dealer uuid default '20000000-0000-0000-0000-00000000000a') returns integer language plpgsql as $$
declare n integer;
begin
  update public.dealers set workshop_parts = p_on where id = p_dealer;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on all functions in schema tests to authenticated;

-- ------------------------------------------------------------ Reminders
select is((select count(*)::int from public.dealers where not workshop_parts), 0, 'It is on for every dealer at first');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select is(tests.reminder('parts_low'), null, 'No parts, no reminder');
insert into t select 'low', tests.part('LOW', 2, 5);
insert into t select 'ok', tests.part('OK', 6, 5);
insert into t select 'nolevel', tests.part('NL', 0, null);
insert into t select 'hidden', tests.part('HID', 1, 5);
select public.set_part_hidden(tests.id('hidden'), true);
select is(tests.reminder('parts_low'), '1 part low in stock / None out of stock.', 'Backoffice hears of the low part; not of hidden ones or those without a level');
insert into t select 'out', tests.part('OUT', 0, 1);
select is(tests.reminder('parts_low'), '2 parts low in stock / 1 out of stock.', 'And of the one that ran out');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is(tests.reminder('parts_low'), '2 parts low in stock / 1 out of stock.', 'So does Service');
select is(tests.reminder('bikes_promised'), null, 'No bike is promised');
insert into t select 'j1', tests.open('TN23AA0001', (public.today_ist() + time '23:59:59') at time zone 'Asia/Kolkata');
insert into t select 'j2', tests.open('TN23AA0002', now() + interval '3 days');
select is(tests.reminder('bikes_promised'), '1 bike to finish today / None late.', 'One is promised for today, not the one for later');
insert into t select 'j3', tests.open('TN23AA0003', now() + interval '1 day');
select tests.login(null);
update public.job_cards set promised_at = now() - interval '1 day' where id = tests.id('j3');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is(tests.reminder('bikes_promised'), '2 bikes to finish today / 1 past the promised time.', 'Admin hears of the late one too');
select is(tests.reminder('parts_low'), '2 parts low in stock / 1 out of stock.', 'And of the parts');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select is(tests.reminder('bikes_promised'), null, 'Backoffice gets no reminder about bikes');
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is(tests.reminder('parts_low'), null, 'Sale hears nothing of parts');
select is(tests.reminder('bikes_promised'), null, 'Nor of bikes');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select public.move_job_card(tests.id('j1'), 'ready');
select is(tests.reminder('bikes_promised'), '1 bike to finish today / 1 past the promised time.', 'A ready bike is not in it');

-- ------------------------------------------------------------ Who may switch
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is(tests.switch(false), 0, 'The Admin can''t switch it');
select tests.login('10000000-0000-0000-0000-000000000001');
select throws_ok($$ select tests.switch(false) $$, '23514', 'The dealer still has 3 bikes in the workshop. Ask them to deliver or cancel the job cards first.', 'Not while bikes are in the workshop');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select public.deliver_job_card(tests.id('j1'), 150, 150, 'cash');
select public.cancel_job_card(tests.id('j2'), 'Mistake');
select tests.login('10000000-0000-0000-0000-000000000001');
select throws_ok($$ select tests.switch(false) $$, '23514', 'The dealer still has 1 bike in the workshop. Ask them to deliver or cancel the job card first.', 'Not even one');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select public.cancel_job_card(tests.id('j3'), 'Mistake');
select tests.login('10000000-0000-0000-0000-000000000001');
select is(tests.switch(false), 1, 'Then Master switches it off');
select is((select count(*)::int from public.job_cards), 3, 'Master still reads the job cards');
select is((select summary from public.activity_log where summary like 'Workshop and parts%'), 'Workshop and parts switched off', 'It is in the activity log');

-- ------------------------------------------------------------ Switched off
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.job_cards), 0, 'Service sees no job cards');
select is((select count(*)::int from public.parts), 0, 'No parts');
select is((select count(*)::int from public.part_movements), 0, 'No stock history');
select throws_ok($$ select tests.open('TN23AA0004', now() + interval '1 day') $$, '42501', 'Workshop and parts is switched off for your dealership.', 'And opens no job card');
select throws_ok($$ select public.find_bikes('TN23') $$, '42501', 'Workshop and parts is switched off for your dealership.', 'Finds no bikes');
select throws_ok($$ select public.sell_parts('[]', 0, 'cash', public.today_ist()) $$, '42501', 'Workshop and parts is switched off for your dealership.', 'Sells no parts');
select lives_ok($$ select * from public.service_list() $$, 'But still has the service call list');
select is((select count(*)::int from public.notifications where kind in ('parts_low', 'bikes_promised')), 0, 'Its reminders went at once');
select is(tests.reminder('parts_low'), null, 'And don''t come back');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.reopen_job_card(tests.id('j1'), 'Wrong') $$, '42501', 'Workshop and parts is switched off for your dealership.', 'Admin reopens nothing');
select throws_ok($$ select public.set_part_price(tests.id('low'), 100, 120) $$, '42501', 'Workshop and parts is switched off for your dealership.', 'And changes no price');
select is((public.service_history(null, '50000000-0000-0000-0000-000000000001') -> 0) ?| array['parts', 'total'], false, 'The service history has no parts and no amounts');
select is(public.service_history(null, '50000000-0000-0000-0000-000000000001') -> 0 ->> 'number', '1', 'But still the job card');
select lives_ok($$ select public.create_enquiry('50000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000002', null, 'Pearl White', 'walk_in', public.today_ist()) $$, 'Everything else works');

-- ------------------------------------------------------------ And on again
select tests.login('10000000-0000-0000-0000-000000000001');
select is(tests.switch(true), 1, 'Master switches it on');
select is(tests.switch(false, '20000000-0000-0000-0000-00000000000b'), 1, 'And off for another dealer');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.job_cards), 3, 'Everything is back');
select is((select count(*)::int from public.parts), 5, 'The parts too');
select is(tests.reminder('parts_low'), '2 parts low in stock / 1 out of stock.', 'And the reminder');
select lives_ok($$ select tests.open('TN23AA0004', now() + interval '1 day') $$, 'Bikes come in again');
select tests.login('10000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.activity_log where summary = 'Workshop and parts switched on'), 1, 'Switching on is logged');

select * from finish();
rollback;
