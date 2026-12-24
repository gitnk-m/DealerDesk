-- Who can see and change what: dealers are isolated, and each of the four logins has its own area
-- (docs/V2_PLAN.md, section 4). The workflow of each area is tested in the other files.
begin;
\ir _fixtures.sql
select plan(70);

-- The whole table, as the database holds it
select results_eq($$
  select a.action, string_agg(r.role, ' ' order by r.n)
    from (values ('enquiries', 1), ('bookings_view', 2), ('bookings', 3), ('sale_details', 4), ('receive_bikes', 5), ('paperwork', 6),
                 ('service_calls', 7), ('service_history', 8), ('catalogue', 9), ('settings', 10)) a(action, n)
    join (values ('admin', 1), ('sale', 2), ('service', 3), ('backoffice', 4), ('executive', 5), ('master', 6)) r(role, n)
      on public.role_can(r.role, a.action)
   group by a.action, a.n order by a.n $$,
  $$ values ('enquiries', 'admin sale backoffice'), ('bookings_view', 'admin sale backoffice'), ('bookings', 'admin sale'),
            ('sale_details', 'admin sale backoffice'), ('receive_bikes', 'admin sale backoffice'), ('paperwork', 'admin backoffice'),
            ('service_calls', 'admin service backoffice'), ('service_history', 'admin sale service backoffice'),
            ('catalogue', 'admin backoffice'), ('settings', 'admin') $$,
  'The access table matches the plan');
select ok(not public.role_can('admin', 'no such thing') and not public.role_can(null, 'enquiries'), 'Anything not in the table is refused');

-- A sale to look at: bike d1, retailed; bike d2 in stock
select tests.login('30000000-0000-0000-0000-0000000000a1');
insert into public.vehicles (id, dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no) values
  ('70000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50XXR00000D1', 'JF50E0000D1'),
  ('70000000-0000-0000-0000-0000000000d2', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50XXR00000D2', 'JF50E0000D2');
select tests.login('30000000-0000-0000-0000-0000000000a2');
select public.create_booking('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'Red', null, '70000000-0000-0000-0000-0000000000d1');
select public.record_retail((select id from public.bookings), 'INV-I1', public.today_ist(), 'cash', p_amounts => tests.amounts(), p_details => tests.details());
reset role;
create temp table ids as select (select id from public.bookings) as booking, (select id from public.retails) as retail,
  (select id from public.vehicle_services where seq = 1) as service;
grant select on ids to authenticated;

create function tests.sees() returns text language sql as $$
  select format('customers %s, enquiries %s, bookings %s, retails %s, services %s, vehicles %s, profiles %s',
    (select count(*) from public.customers), (select count(*) from public.enquiries), (select count(*) from public.bookings),
    (select count(*) from public.retails), (select count(*) from public.vehicle_services), (select count(*) from public.vehicles),
    (select count(*) from public.profiles))
$$;
grant execute on function tests.sees() to authenticated;

-- Tries every action of an area on real records; each attempt is undone. Returns the areas that worked.
create function tests.tried(p_sql text) returns boolean language plpgsql as $$
begin
  begin
    execute p_sql;
    raise exception 'undo' using errcode = 'ZZ999';
  exception
    when sqlstate 'ZZ999' then return true;
    when insufficient_privilege then return false;
  end;
end $$;
create function tests.changed(p_sql text) returns boolean language plpgsql as $$
declare n integer;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
    raise exception 'undo' using errcode = 'ZZ999';
  exception
    when sqlstate 'ZZ999' then return n > 0;
    when insufficient_privilege then return false;
  end;
end $$;
grant execute on function tests.tried(text), tests.changed(text) to authenticated;

-- ---------- What each login sees ----------
select tests.login('30000000-0000-0000-0000-0000000000a1');
select is(tests.sees(), 'customers 2, enquiries 2, bookings 1, retails 1, services 2, vehicles 2, profiles 4', 'Admin sees everything of the dealership');
select ok((select count(*) from public.activity_log) > 0, 'Admin can read the activity log');
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is(tests.sees(), 'customers 2, enquiries 2, bookings 1, retails 1, services 2, vehicles 2, profiles 1', 'Sale sees all sales records');
select is((select count(*)::int from public.activity_log), 0, 'but not the activity log');
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is(tests.sees(), 'customers 0, enquiries 0, bookings 0, retails 0, services 2, vehicles 2, profiles 1', 'Service sees services only');
select is((select count(*)::int from public.follow_ups), 0, 'and no enquiry follow-ups');
select is((select count(*)::int from public.activity_log), 0, 'nor the activity log');
select is((select count(*)::int from public.models), 1, 'Service can read the catalogue');
select tests.login('30000000-0000-0000-0000-0000000000a4');
select is(tests.sees(), 'customers 2, enquiries 2, bookings 1, retails 1, services 2, vehicles 2, profiles 1', 'Backoffice sees all sales records');
select is((select count(*)::int from public.activity_log), 0, 'but not the activity log');

-- ---------- What each login may do ----------
reset role;
create temp table attempts (n serial, what text, kind text, sql text, who text);
grant select on attempts to authenticated;
insert into attempts (what, kind, sql, who) values
  ('edit an enquiry', 'changed', $$update public.enquiries set colour = 'Blue' where id = '60000000-0000-0000-0000-000000000002'$$, 'admin sale backoffice'),
  ('edit a customer', 'changed', $$update public.customers set name = 'New Name' where id = '50000000-0000-0000-0000-000000000001'$$, 'admin sale backoffice'),
  ('follow up an enquiry', 'tried', $$select public.log_enquiry_follow_up('60000000-0000-0000-0000-000000000002', 'Called', 'follow_up', public.today_ist())$$, 'admin sale backoffice'),
  ('book and block a bike', 'tried', $$select public.create_booking('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', 'Red', null, '70000000-0000-0000-0000-0000000000d2')$$, 'admin sale'),
  ('change a delivery date', 'changed', $$update public.bookings set expected_delivery_on = public.today_ist()$$, 'admin sale'),
  ('correct sale details', 'tried', $$select public.save_sale_details((select retail from ids), tests.details())$$, 'admin sale backoffice'),
  ('save insurance', 'tried', $$select public.save_insurance((select retail from ids), 'New India', 'P1', public.today_ist())$$, 'admin backoffice'),
  ('receive a bike', 'tried', $$insert into public.vehicles (dealer_id, variant_id, vendor_id, colour, chassis_no, engine_no) values ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000003', '45000000-0000-0000-0000-00000000000a', 'Red', 'ME4JF50XXR00000D3', 'JF50E0000D3')$$, 'admin sale backoffice'),
  ('correct a bike in stock', 'changed', $$update public.vehicles set colour = 'Blue' where id = '70000000-0000-0000-0000-0000000000d2'$$, 'admin'),
  ('remove a bike', 'tried', $$select public.remove_vehicle('70000000-0000-0000-0000-0000000000d2', 'Typo')$$, 'admin'),
  ('take a sold bike back', 'tried', $$select public.return_retail((select retail from ids), public.today_ist(), 'Changed mind')$$, 'admin'),
  ('log a service call', 'tried', $$select public.log_service_follow_up((select service from ids), 'Called', 'follow_up', public.today_ist())$$, 'admin service backoffice'),
  ('add a make', 'tried', $$insert into public.manufacturers (dealer_id, name) values ('20000000-0000-0000-0000-00000000000a', 'TVS')$$, 'admin backoffice'),
  ('rename a model', 'changed', $$update public.models set name = 'Activa 7G'$$, 'admin backoffice'),
  ('change a service schedule', 'tried', $$select public.set_model_services('40000000-0000-0000-0000-000000000002', '[{"name":"1st","due_after_days":30}]')$$, 'admin backoffice'),
  ('disable another login', 'changed', $$update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a5'$$, 'admin');
-- a login that is nobody's own, as the target of "disable another login"
insert into auth.users (id, email) values ('30000000-0000-0000-0000-0000000000a5', 'spare@a.test');
insert into public.profiles (id, dealer_id, role, full_name, active) values
  ('30000000-0000-0000-0000-0000000000a5', '20000000-0000-0000-0000-00000000000a', 'sale', 'Spare', false);

create function tests.attempt(a attempts) returns boolean language plpgsql as $$
begin
  return case a.kind when 'tried' then tests.tried(a.sql) else tests.changed(a.sql) end;
end $$;
grant execute on function tests.attempt(attempts) to authenticated;

select tests.login('30000000-0000-0000-0000-0000000000a1');
select is(tests.attempt(a), true, 'Admin can ' || a.what) from attempts a where a.who ~ '\madmin\M' and a.n <= 16 order by n;
select tests.login('30000000-0000-0000-0000-0000000000a2');
select is(tests.attempt(a), a.who ~ '\msale\M', 'Sale ' || case when a.who ~ '\msale\M' then 'can ' else 'cannot ' end || a.what)
  from attempts a where a.n in (4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16) order by n;
select tests.login('30000000-0000-0000-0000-0000000000a3');
select is(tests.attempt(a), a.who ~ '\mservice\M', 'Service ' || case when a.who ~ '\mservice\M' then 'can ' else 'cannot ' end || a.what)
  from attempts a where a.n in (1, 2, 3, 4, 5, 6, 7, 8, 12, 13) order by n;
select tests.login('30000000-0000-0000-0000-0000000000a4');
select is(tests.attempt(a), a.who ~ '\mbackoffice\M', 'Backoffice ' || case when a.who ~ '\mbackoffice\M' then 'can ' else 'cannot ' end || a.what)
  from attempts a where a.n in (4, 5, 7, 8, 9, 11, 12, 13) order by n;

-- ---------- Nobody gets round the actions ----------
select tests.login('30000000-0000-0000-0000-0000000000a2');
select throws_ok(
  $$ insert into public.bookings (dealer_id, customer_id, owner_id, variant_id, colour)
     values ('20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000001',
             '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000003', 'Red') $$,
  '42501', null, 'Bookings cannot be inserted directly, only through create_booking');
select throws_ok(
  $$ update public.enquiries set status = 'booked' where id = '60000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'An enquiry''s status cannot be changed directly');
select throws_ok($$ update public.profiles set role = 'admin' where id = '30000000-0000-0000-0000-0000000000a2' $$,
  '42501', null, 'A login cannot change its own role');
select throws_ok($$ update public.profiles set active = false where id = '30000000-0000-0000-0000-0000000000a2' $$,
  '42501', 'You can''t disable your own login.', 'Nobody can disable their own login');

-- ---------- Another dealer ----------
select tests.login('30000000-0000-0000-0000-0000000000b1');
select is(tests.sees(), 'customers 0, enquiries 0, bookings 0, retails 0, services 0, vehicles 0, profiles 2', 'Another dealer sees none of dealer A''s records');
select is((select count(*)::int from public.models), 0, 'nor its catalogue');
select is(public.check_customer_mobile('9843122075') ->> 'status', 'new', 'Mobile numbers are separate per dealer');

-- ---------- Master ----------
select tests.login('10000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.dealers), 2, 'Master sees all dealers');
select is((select count(*)::int from public.customers), 2, 'Master can read dealer data for support');
select throws_ok($$ select public.create_model('40000000-0000-0000-0000-000000000001', 'X', '[{"name":"1st","due_after_days":30}]') $$,
  '42501', 'Master accounts can view dealership records but not change them.', 'Master cannot change dealer records');

-- ---------- Nobody signed in ----------
select tests.login(null);
set local role anon;
select throws_ok($$ select count(*) from public.customers $$, '42501', null, 'Anonymous users cannot read anything');
reset role;

-- The activity log is append-only, even for the database owner
select throws_ok($$ delete from public.activity_log $$, '42501', 'The activity log can''t be changed or deleted.',
  'Nobody can delete the activity log');
select throws_ok($$ update public.follow_ups set owner_id = '30000000-0000-0000-0000-0000000000a1' $$, '42501',
  'Follow-up history can''t be changed or deleted.', 'Nobody can change the follow-up history');

select * from finish();
rollback;
