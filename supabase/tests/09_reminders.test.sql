-- Daily reminders in the bell, and subscription warnings.
begin;
\ir _fixtures.sql
select plan(27);

-- Set-up (as the database): Exec Two's follow-up is overdue; two Pearl White bikes in stock
select tests.login(null);
update public.enquiries set next_follow_up_on = public.today_ist() - 2 where id = '60000000-0000-0000-0000-000000000002';
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no, received_on) values
  ('70000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RMD0000001', 'JF50M000001', public.today_ist() - 50),
  ('70000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003',
   '45000000-0000-0000-0000-00000000000a', 'Pearl White', 'ME4JF50RMD0000002', 'JF50M000002', public.today_ist() - 50);
-- an old reminder from yesterday, to be replaced
insert into public.notifications (dealer_id, recipient_id, kind, title, reminder_on) values
  ('20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a2', 'followups_due', 'Old reminder', public.today_ist() - 1);

-- Exec One: books enquiry 1 without a bike (one is in stock), then sells another bike 40 days ago
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Pearl White');
select public.create_enquiry('50000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000002',
                             '40000000-0000-0000-0000-000000000003', 'Pearl White', 'walk_in', public.today_ist());
select public.create_booking((select id from public.enquiries where customer_id = '50000000-0000-0000-0000-000000000001' and status = 'open'),
                             '40000000-0000-0000-0000-000000000003', 'Pearl White', null, '70000000-0000-0000-0000-0000000000c2');
select public.record_retail((select id from public.bookings where vehicle_id = '70000000-0000-0000-0000-0000000000c2'),
                            'INV-RM1', public.today_ist() - 40, 'cash', p_details => tests.details());
-- clear the stock-arrival messages so only reminders are counted
select tests.login(null);
delete from public.notifications where reminder_on is null;

-- Exec One's reminders
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is(public.make_my_reminders(), 3, 'Exec One gets 3 reminders: bike to block, paperwork, services');
select is((select count(*)::int from public.notifications where title = 'Old reminder'), 0, 'Yesterday''s reminder is replaced');
select is((select count(*)::int from public.notifications where kind = 'followups_due'), 0, 'No follow-up reminder when none is due');
select is((select title from public.notifications where kind = 'bikes_to_block'), '1 waiting booking has a bike in stock',
  'Bike to block reminder');
select is((select title || ' / ' || body from public.notifications where kind = 'paperwork_pending'),
  '1 sale waiting for paperwork / 1 for insurance.', 'Paperwork reminder');
select is((select title || ' / ' || body from public.notifications where kind = 'services_to_call'),
  '1 service to call about / 1 overdue.', 'Services reminder (1st service due 10 days ago)');
select is((select count(*)::int from public.notifications where kind = 'subscription_ending'), 0, 'Executives get no subscription warnings');
select is((select reminder_on from public.notifications where kind = 'services_to_call'), public.today_ist(), 'Reminders are dated today');

-- Only once a day
select is(public.make_my_reminders(), 0, 'A second call the same day makes nothing');
select is((select count(*)::int from public.notifications), 3, 'Still 3 reminders, none doubled');

-- Exec Two sees only their own work
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is(public.make_my_reminders(), 1, 'Exec Two gets 1 reminder');
select is((select title || ' / ' || body from public.notifications), '1 follow-up due today / 1 overdue.',
  'Exec Two''s overdue follow-up, nothing of Exec One''s');

-- Admin A: the whole team
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is(public.make_my_reminders(), 4, 'Admin gets 4 team reminders');
select is((select title || ' / ' || body from public.notifications where kind = 'followups_due'),
  '1 follow-up due across the team / 1 overdue.', 'Admin follow-up reminder covers the team');
select is((select title from public.notifications where kind = 'services_to_call'), '1 service to call about', 'Admin services reminder');

-- Dealer B's admin gets nothing of dealer A
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is(public.make_my_reminders(), 0, 'Admin B gets no reminders for dealer A''s work');

-- Clients cannot see or write the run log
select throws_ok($$ select * from public.reminder_runs $$, '42501', null, 'The run log is not readable by users');

-- Subscription: dealer A ends in 7 days
select tests.login(null);
update public.dealers set subscription_end = public.today_ist() + 7 where id = '20000000-0000-0000-0000-00000000000a';
delete from public.reminder_runs;
select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.make_my_reminders();
select is((select title || ' / ' || body from public.notifications where kind = 'subscription_ending'),
  format('Your DealerDesk subscription ends on %s / 7 days left. Contact Trulle Tech to renew.', to_char(public.today_ist() + 7, 'DD/MM/YYYY')),
  'Admin is warned 7 days before the end');
select is((select count(*)::int from public.notifications where kind = 'followups_due'), 1, 'Daily reminders are made again on a new day, not doubled');
select tests.login(null);
delete from public.reminder_runs;
select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.make_my_reminders();
select is((select count(*)::int from public.notifications where kind = 'subscription_ending'), 1, 'The 7-day warning is given only once');

-- Master: one warning for dealer A, none for dealer B (265 days left)
select tests.login('10000000-0000-0000-0000-000000000001');
select is(public.make_my_reminders(), 1, 'Master gets one subscription warning');
select is((select title || ' / ' || entity_type from public.notifications),
  format('Dealer A Motors: subscription ends on %s / dealer', to_char(public.today_ist() + 7, 'DD/MM/YYYY')),
  'Master''s warning names the dealer and links to it');

-- Grace period: a new warning
select tests.login(null);
update public.dealers set subscription_end = public.today_ist() - 2 where id = '20000000-0000-0000-0000-00000000000a';
delete from public.reminder_runs;
select tests.login('30000000-0000-0000-0000-0000000000a1');
select public.make_my_reminders();
select is((select title from public.notifications where kind = 'subscription_ending' and reminder_key like '%grace'),
  'Your DealerDesk subscription has ended', 'Admin is told when the subscription enters the grace period');
select is((select count(*)::int from public.notifications where kind = 'subscription_ending'), 2,
  'Earlier warnings stay; the grace warning is added');

-- Warning thresholds (a private helper: checked as the database)
select tests.login(null);
select is(public.subscription_warning(current_date + 31, current_date), null, 'No warning 31 days before');
select is(public.subscription_warning(current_date + 1, current_date), '1', '1-day warning');
select is(public.subscription_warning(current_date - 8, current_date), null, 'No warning once suspended (after 7 days of grace)');

select * from finish();
rollback;
