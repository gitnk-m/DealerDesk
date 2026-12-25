-- The Admin's dashboard: totals counted by the database, and its search box.
begin;
\ir _fixtures.sql
select plan(46);

create function tests.dash(p_months integer default 1) returns jsonb language sql as $$ select public.admin_dashboard(p_months) $$;
grant execute on all functions in schema tests to authenticated;

-- Set-up (as the database)
select tests.login(null);
update public.dealers set service_reminder_days = 7;
update public.enquiries set next_follow_up_on = public.today_ist() - 1 where id = '60000000-0000-0000-0000-000000000002';
insert into public.enquiries (dealer_id, customer_id, owner_id, model_id, colour, next_follow_up_on, status, lost_reason, closed_at, created_at) values
  ('20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000002', 'Red', null, 'lost', 'Price', now(), now()),
  ('20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000002', 'Red', null, 'lost', 'Postponed', now() - interval '7 months', now() - interval '7 months');
alter table public.enquiries disable trigger user; -- the database always stamps the time itself
update public.enquiries set created_at = now() - interval '7 months' where lost_reason = 'Postponed';
alter table public.enquiries enable trigger user;
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RMD0000001', 'JF50M000001', public.today_ist() - 91),
  ('70000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RMD0000002', 'JF50M000002', public.today_ist() - 90),
  ('70000000-0000-0000-0000-0000000000d3', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RMD0000003', 'JF50M000003', public.today_ist());

-- ------------------------------------------------------------ Who may see it
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok($$ select tests.dash() $$, '42501', 'Only the Admin sees this dashboard.', 'Sale can''t');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select tests.dash() $$, '42501', 'Only the Admin sees this dashboard.', 'Service can''t');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select throws_ok($$ select tests.dash() $$, '42501', 'Only the Admin sees this dashboard.', 'Backoffice can''t');
select tests.login('10000000-0000-0000-0000-000000000001');
select throws_ok($$ select tests.dash() $$, '42501', 'Only the Admin sees this dashboard.', 'Master has no dealer');
select tests.login('30000000-0000-0000-0000-0000000000a1');
select throws_ok($$ select tests.dash(2) $$, '23514', 'Choose 1, 3 or 6 months.', 'Only the periods offered');
select throws_ok($$ select public.dashboard_month('20000000-0000-0000-0000-00000000000b', current_date, current_date, true) $$, '42501', null, 'The helper is not for calling');

-- ------------------------------------------------------------ Before any sale
select is(tests.dash() -> 'now' ->> 'follow_ups', '2', 'Two follow-ups due');
select is(tests.dash() -> 'now' ->> 'follow_ups_overdue', '1', 'One overdue');
select is(tests.dash() -> 'funnel', '{"enquiries": 3, "booked": 0, "retailed": 0, "lost": 1, "open": 2}'::jsonb, 'The funnel counts this month''s enquiries');
select is(tests.dash() -> 'lost', '[{"label": "Price", "value": 1}]'::jsonb, 'Lost this month');
select is(jsonb_array_length(tests.dash(6) -> 'lost'), 1, 'Seven months ago is outside every period');
select is(tests.dash() -> 'brands', '[{"brand": "Honda", "in_stock": 3, "booked": 0, "sold": 0, "jobs": 0}]'::jsonb, 'Three Hondas here');
select is(tests.dash() ->> 'over_90_days', '1', '91 days is over 90; 90 is not');
select is(tests.dash() -> 'paid', '[]'::jsonb, 'Nobody paid yet');
select is(jsonb_array_length(tests.dash() -> 'months'), 6, 'Six months');
select is(tests.dash() -> 'months' -> 5 ->> 'month', to_char(public.today_ist(), 'YYYY-MM'), 'This month last');

-- ------------------------------------------------------------ Bookings and a sale
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Pearl White');
select is(tests.dash() -> 'now' ->> 'waiting', '1', 'One booking waits');
select is(tests.dash() -> 'now' ->> 'can_block', '1', 'And can be blocked');
select public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-0000000000d1');
select is(tests.dash() -> 'brands' -> 0 ->> 'booked', '1', 'A blocked bike is booked');
select is(tests.dash() ->> 'over_90_days', '1', 'And still here over 90 days');
select public.record_retail((select id from public.bookings where vehicle_id = '70000000-0000-0000-0000-0000000000d1'), 'INV-D1', public.today_ist(), 'cash', p_amounts => tests.amounts(), p_details => tests.details());
select is(tests.dash() -> 'this_month' -> 'current' ->> 'retailed', '1', 'One retailed this month');
select is(tests.dash() -> 'this_month' -> 'current' ->> 'bookings', '2', 'Two bookings');
select is(tests.dash() -> 'paid', '[{"label": "Cash", "value": 1}]'::jsonb, 'Paid in cash');
select is(tests.dash() -> 'paperwork', '{"insurance": 1, "registration": 0, "complete": 0}'::jsonb, 'Insurance is pending');
select is(tests.dash() -> 'now' ->> 'balance_due', '100000', 'The whole price is due');
select is(tests.dash() -> 'months' -> 5 ->> 'retailed', '1', 'In this month''s column');
select is(tests.dash() -> 'brands' -> 0 ->> 'sold', '1', 'One Honda sold');
select tests.login(null);
update public.vehicle_services set due_on = public.today_ist() + 7 where seq = 1;
update public.vehicle_services set next_follow_up_on = public.today_ist() - 1 where seq = 2;
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is(tests.dash() -> 'now' ->> 'to_call', '2', 'One in its reminder window, one planned');
select is(tests.dash() -> 'now' ->> 'services_overdue', '1', 'The planned call has passed');

-- ------------------------------------------------------------ Workshop and parts
select public.create_part('{"part_no": "OIL", "name": "Engine oil", "category": "oils", "unit": "piece", "price": 100, "reorder_level": 20}', 10);
select public.sell_parts(jsonb_build_array(jsonb_build_object('part_id', (select id from public.parts), 'quantity', 3)), 300, 'cash', public.today_ist());
select public.return_parts((select id from public.part_bills), jsonb_build_array(jsonb_build_object('part_id', (select id from public.parts), 'quantity', 1)), 'cash', 'Not needed');
select public.open_job_card('{"registration_no": "TN23AA0001", "chassis_no": "OUTSIDE001", "engine_no": "ENG00001", "model_name": "Hero Splendor", "colour": "Black"}', '9843122075', null, 500, 'repair', '{}', now() + interval '1 day');
select is(tests.dash() -> 'now' ->> 'in_workshop', '1', 'One bike in the workshop');
select public.move_job_card((select id from public.job_cards), 'ready');
select is(tests.dash() -> 'now' ->> 'ready', '1', 'Ready');
select public.deliver_job_card((select id from public.job_cards), 150, 150, 'cash');
select is(tests.dash() -> 'now' ->> 'parts_low', '1', 'One part is low');
select is(tests.dash() -> 'now' ->> 'sold_today', '300', 'Sold today, before returns');
select is(tests.dash() -> 'income', '[{"type": "counter", "parts": 200, "labour": 0}, {"type": "repair", "parts": 0, "labour": 150}]'::jsonb, 'Income: the counter less returns, and labour');
select is(tests.dash() -> 'this_month' -> 'current' ->> 'parts_sold', '200', 'Parts sold has no labour');
select is(tests.dash() -> 'brands' -> 0 ->> 'jobs', '0', 'A bike sold elsewhere is under no brand');
select is(tests.dash() -> 'months' -> 5 ->> 'jobs', '1', 'But counts in the month');

-- ------------------------------------------------------------ The search box
select is(public.dashboard_search('+91 98431-22075') -> 'customers' -> 0 -> 'customer' ->> 'name', 'Arun Kumar', 'By mobile, however it is typed');
select is(public.dashboard_search('me4jf50rmd0000001') -> 'bikes' -> 0 -> 'sale' ->> 'customer_name', 'Meena R', 'By chassis, with who bought it');
select is(jsonb_array_length(public.dashboard_search('RMD00000') -> 'bikes'), 3, 'By a part of it');
select throws_ok($$ select public.dashboard_search('98-43 1') $$, '23514', 'Type at least 6 letters or digits.', 'From six letters or digits');
select unalike(public.dashboard_search('987654')::text, '%200415225920%', 'Never the Aadhaar number');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select throws_ok($$ select public.dashboard_search('984312') $$, '42501', 'Your login can''t search here.', 'Service can''t search customers');
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is(public.dashboard_search('984312') -> 'customers', '[]'::jsonb, 'Another dealer finds nothing');
select is(tests.dash() -> 'this_month' -> 'current' ->> 'retailed', '0', 'And sees only its own figures');

-- ------------------------------------------------------------ Workshop and parts switched off
select tests.login(null);
update public.dealers set workshop_parts = false;
select tests.login('30000000-0000-0000-0000-0000000000a1');
select ok(not (tests.dash() ? 'income') and not (tests.dash() -> 'now' ? 'in_workshop') and not (tests.dash() -> 'this_month' -> 'current' ? 'parts_sold')
          and not (tests.dash() -> 'months' -> 5 ? 'jobs') and not (tests.dash() -> 'brands' -> 0 ? 'jobs'), 'Switched off: none of its figures are sent');

select * from finish();
rollback;
