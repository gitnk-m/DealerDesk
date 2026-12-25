-- The links: a job card and its scheduled service, the call list and reminder meanwhile, and the service history.
begin;
\ir _fixtures.sql
select plan(47);

create temp table t (k text primary key, id uuid);
grant select, insert on t to authenticated;
create function tests.id(p text) returns uuid language sql security definer as $$ select id from pg_temp.t where k = p $$;
create function tests.card(p text) returns public.job_cards language sql security definer as $$ select * from public.job_cards where id = tests.id(p) $$;
create function tests.svc(p_seq integer) returns public.vehicle_services language sql security definer as $$
  select * from public.vehicle_services where vehicle_id = '70000000-0000-0000-0000-000000000001' and seq = p_seq $$;
create function tests.open(p_service uuid, p_vehicle text default '70000000-0000-0000-0000-000000000001') returns uuid language sql as $$
  select public.open_job_card(jsonb_build_object('vehicle_id', p_vehicle), '9843122075', null, 812, 'free', '{}', now() + interval '1 hour', p_service) $$;
create function tests.edit(p text, p_service uuid) returns void language sql as $$
  select public.update_job_card(tests.id(p), (tests.card(p)).version, 812, 'free', '{}', (tests.card(p)).promised_at, p_service) $$;
create function tests.listed(p_seq integer) returns text language sql as $$
  select status || coalesce(' JC-' || job_card_no, '') from public.service_list() where vehicle_id = '70000000-0000-0000-0000-000000000001' and seq = p_seq $$;
-- today's reminder, made afresh
create function tests.reminder() returns text language plpgsql security definer as $$
begin
  delete from public.reminder_runs where profile_id = auth.uid();
  perform public.make_my_reminders();
  return (select title from public.notifications where recipient_id = auth.uid() and kind = 'services_to_call');
end $$;
grant execute on all functions in schema tests to authenticated;

insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50AAAA000001', 'JF50E0000001', public.today_ist() - 60),
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50AAAA000002', 'JF50E0000002', public.today_ist() - 60);
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-000000000001');
select public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-000000000002');
select public.record_retail(id, 'INV-' || row_number() over (order by vehicle_id), public.today_ist() - 40, 'cash', p_amounts => tests.amounts(), p_details => tests.details()) from public.bookings;
-- the second bike's services are closed, so only the first one is to call about
select tests.login(null);
update public.vehicle_services set outcome = 'skipped', skip_reason = 'Test' where vehicle_id = '70000000-0000-0000-0000-000000000002' and seq = 1;

-- ------------------------------------------------------------ Choosing the service
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is(tests.listed(1), 'overdue', 'The first service is overdue');
select is(tests.reminder(), '1 service to call about', 'And in the reminder');
select throws_ok($$ select tests.open((select id from public.vehicle_services where vehicle_id = '70000000-0000-0000-0000-000000000002' and seq = 2)) $$, '23514', 'This service is not for this bike. Choose another.', 'A service of another bike is refused');
select throws_ok($$ select tests.open((select id from public.vehicle_services where vehicle_id = '70000000-0000-0000-0000-000000000002' and seq = 1), '70000000-0000-0000-0000-000000000002') $$, '23514', 'This service is already closed or on another job card. Choose another.', 'And a closed one');
select throws_ok($$ select public.open_job_card('{"registration_no": "TN23AQ5518", "chassis_no": "MBLHA10", "engine_no": "HA10E", "model_name": "Hero Splendor", "colour": "Black"}', '9843122075', null, 5, 'free', '{}', now() + interval '1 hour', (tests.svc(1)).id) $$, '23514', 'This service is not for this bike. Choose another.', 'An outside bike has none');
select lives_ok($$ insert into t select 'j1', tests.open((tests.svc(1)).id) $$, 'The bike comes in for its first service');
select is(tests.listed(1), 'in_workshop JC-1', 'It is in the workshop');
select is(tests.reminder(), null, 'Nobody needs to call');
select throws_ok($$ select public.log_service_follow_up((tests.svc(1)).id, 'Came', 'done', null, public.today_ist()) $$, '23514', 'This bike is in the workshop: the service closes when job card JC-1 is delivered.', 'A call can''t close it');
select throws_ok($$ select public.log_service_follow_up((tests.svc(1)).id, 'No', 'skipped', p_skip_reason => 'Other') $$, '23514', null, 'Nor skip it');
select lives_ok($$ select public.log_service_follow_up((tests.svc(1)).id, 'Will call about the bill', 'follow_up', public.today_ist()) $$, 'A call can still be written down');

-- ------------------------------------------------------------ Changing it
select lives_ok($$ select tests.edit('j1', null) $$, 'The desk can choose None');
select is(tests.listed(1), 'overdue', 'It is back in the list');
select is(tests.reminder(), '1 service to call about', 'And in the reminder');
select lives_ok($$ select tests.edit('j1', (tests.svc(2)).id) $$, 'Or a service that is not due yet');
select is(tests.listed(2), 'in_workshop JC-1', 'Now that one is held');
select lives_ok($$ select tests.edit('j1', (tests.svc(2)).id) $$, 'Saving again changes nothing');
select throws_ok($$ select public.update_job_card(tests.id('j1'), (tests.card('j1')).version, 812, 'free', '{}', now(), (select id from public.vehicle_services where vehicle_id = '70000000-0000-0000-0000-000000000002' and seq = 2)) $$, '23514', 'This service is not for this bike. Choose another.', 'Not one of another bike');

-- ------------------------------------------------------------ Cancelling
select lives_ok($$ select public.cancel_job_card(tests.id('j1'), 'By mistake') $$, 'The job card is cancelled');
select is(tests.listed(2), 'upcoming', 'Its service is free again');
select lives_ok($$ insert into t select 'j2', tests.open((tests.svc(1)).id) $$, 'And can go on a new job card');

-- ------------------------------------------------------------ Delivery and reopening
select public.add_job_card_work(tests.id('j2'), 'First service');
select public.move_job_card(tests.id('j2'), 'ready');
select lives_ok($$ select public.deliver_job_card(tests.id('j2'), 150, 150, 'cash') $$, 'The bike is delivered');
select is(((tests.svc(1)).outcome, (tests.svc(1)).done_on, (tests.svc(1)).km_reading, (tests.svc(1)).next_follow_up_on), ('done'::text, public.today_ist(), 812, null::date), 'Its service is done, with the date and kilometres');
select is(tests.listed(1), 'done JC-2', 'It shows its job card');
select throws_ok($$ select tests.open((tests.svc(1)).id) $$, '23514', 'This service is already closed or on another job card. Choose another.', 'It can''t be done twice');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.activity_log where action = 'service_done' and summary like '1st service done on % job card JC-2'), 1, 'The activity log has it');
select lives_ok($$ select public.reopen_job_card(tests.id('j2'), 'Labour wrong') $$, 'Admin reopens the job card');
select is(tests.listed(1), 'in_workshop JC-2', 'The service is open again');
select is((tests.svc(1)).km_reading, null, 'Without its kilometres');
select lives_ok($$ select public.deliver_job_card(tests.id('j2'), 200, 200, 'upi') $$, 'Delivered again');
select is((tests.svc(1)).outcome, 'done', 'And done again');

-- ------------------------------------------------------------ Service history
select lives_ok($$ select public.log_service_follow_up((tests.svc(2)).id, 'Going elsewhere', 'skipped', p_skip_reason => 'Serviced elsewhere') $$, 'The second service is skipped');
select tests.login(null);
create function tests.kinds(j jsonb) returns text language sql as $$ select string_agg(e ->> 'kind', ' ' order by i) from jsonb_array_elements(j) with ordinality x (e, i) $$;
create function tests.job(j jsonb) returns jsonb language sql as $$ select e from jsonb_array_elements(j) e where e ->> 'kind' = 'job' $$;
grant execute on all functions in schema tests to authenticated;
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is(tests.kinds(public.service_history('70000000-0000-0000-0000-000000000001')) ~ ' sold$', true, 'The sale is the oldest event');
select is((select count(*)::int from jsonb_array_elements(public.service_history('70000000-0000-0000-0000-000000000001'))), 4, 'Sold, one job card and two calls; no cancelled job card');
select is(tests.job(public.service_history('70000000-0000-0000-0000-000000000001')) - 'id' - 'on' - 'bike_id',
  '{"kind": "job", "bike_no": "ME4JF50AAAA000001", "model_name": "Honda Activa 6G Standard", "number": 2, "job_type": "free", "status": "delivered", "km_reading": 812, "service_name": "1st service", "work": ["First service"], "parts": [], "total": 200}'::jsonb, 'Service sees the whole job card');
select throws_ok($$ select public.service_history(null, '50000000-0000-0000-0000-000000000001') $$, '42501', 'Your login can''t see this service history.', 'Service sees no customers');
select throws_ok($$ select public.service_history() $$, '23514', 'Choose a bike or a customer.', 'One of the two is needed');
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is(tests.job(public.service_history('70000000-0000-0000-0000-000000000001')) ?| array['parts', 'total'], false, 'Sale sees no parts and no amounts');
select is(tests.job(public.service_history('70000000-0000-0000-0000-000000000001')) -> 'work', '["First service"]'::jsonb, 'But the work done');
select is((select count(*)::int from jsonb_array_elements(public.service_history(null, '50000000-0000-0000-0000-000000000001'))), 4, 'The customer has the same history');
select is(tests.kinds(public.service_history(null, '50000000-0000-0000-0000-000000000002')), 'sold', 'Another customer only their own');
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is(public.service_history('70000000-0000-0000-0000-000000000001'), '[]'::jsonb, 'Another dealer sees nothing');

-- ------------------------------------------------------------ A bike returned by the customer
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into t select 'j3', tests.open((select id from public.vehicle_services where vehicle_id = '70000000-0000-0000-0000-000000000002' and seq = 2), '70000000-0000-0000-0000-000000000002');
select public.move_job_card(tests.id('j3'), 'ready');
select lives_ok($$ select public.return_retail(id, public.today_ist(), 'Changed mind') from public.retails where vehicle_id = '70000000-0000-0000-0000-000000000002' $$, 'A bike in the workshop is returned');
select lives_ok($$ select public.deliver_job_card(tests.id('j3'), 0, 0, null) $$, 'Its job card can still be closed');
select is((select outcome from public.vehicle_services where vehicle_id = '70000000-0000-0000-0000-000000000002' and seq = 2), 'cancelled', 'The cancelled service stays cancelled');
select public.return_retail(id, public.today_ist(), 'Changed mind') from public.retails where vehicle_id = '70000000-0000-0000-0000-000000000001';
select lives_ok($$ select public.reopen_job_card(tests.id('j2'), 'Wrong') $$, 'A job card is reopened after the return');
select is((tests.svc(1)).outcome, 'cancelled', 'Its service does not come back to the call list');

select * from finish();
rollback;
