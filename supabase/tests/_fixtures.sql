-- Shared test data. Included by each *.test.sql file inside its transaction.
-- Two dealers: A with all four logins (a1 Admin, a2 Sale, a3 Service, a4 Backoffice), and B with
-- Admin (b1) and Sale (b2), plus Master.

create schema if not exists tests;

-- Act as a signed-in user (or as nobody, with null), like a request through Supabase.
create or replace function tests.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  perform set_config('role', case when p_user is null then 'postgres' else 'authenticated' end, true);
end $$;
grant usage on schema tests to authenticated;
grant execute on function tests.login(uuid) to authenticated;

-- Valid customer and nominee details for record_retail / save_sale_details. Pass changes to override a field.
create or replace function tests.details(p_changes jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object(
    'address', '12, Gandhi Road, Arani', 'pincode', '632301',
    'guardian_relation', 'S/O', 'guardian_name', 'Kumar R',
    'dob', (public.today_ist() - interval '30 years')::date::text,
    'aadhaar', '200415225920', 'pan', null, 'alt_mobile', null,
    'nominee_name', 'Lakshmi K', 'nominee_relation', 'Spouse',
    'nominee_dob', (public.today_ist() - interval '28 years')::date::text,
    'rto_code', 'TN25') || p_changes
$$;
grant execute on function tests.details(jsonb) to authenticated;

-- A valid price for record_retail / save_sale_amounts: on-road 1,00,000. Pass changes to override a field.
create or replace function tests.amounts(p_changes jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select '{"ex_showroom": 85000, "insurance_amount": 8000, "registration_amount": 7000, "accessories_amount": 2000, "discount_amount": 2000, "exchange_amount": 0}'::jsonb || p_changes
$$;
grant execute on function tests.amounts(jsonb) to authenticated;

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'master@dealerdesk.test'),
  ('30000000-0000-0000-0000-0000000000a1', 'admin@a.test'),
  ('30000000-0000-0000-0000-0000000000a2', 'sale@a.test'),
  ('30000000-0000-0000-0000-0000000000a3', 'service@a.test'),
  ('30000000-0000-0000-0000-0000000000a4', 'backoffice@a.test'),
  ('30000000-0000-0000-0000-0000000000b1', 'admin@b.test'),
  ('30000000-0000-0000-0000-0000000000b2', 'sale@b.test');

insert into public.dealers (id, name, city, subscription_start, subscription_end) values
  ('20000000-0000-0000-0000-00000000000a', 'Dealer A Motors', 'Arani', public.today_ist() - 100, public.today_ist() + 265),
  ('20000000-0000-0000-0000-00000000000b', 'Dealer B Motors', 'Vellore', public.today_ist() - 100, public.today_ist() + 265);

insert into public.profiles (id, dealer_id, role, full_name) values
  ('10000000-0000-0000-0000-000000000001', null, 'master', 'Master User'),
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-00000000000a', 'admin', 'Admin A'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-00000000000a', 'sale', 'Sale A'),
  ('30000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-00000000000a', 'service', 'Service A'),
  ('30000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-00000000000a', 'backoffice', 'Backoffice A'),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-00000000000b', 'admin', 'Admin B'),
  ('30000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-00000000000b', 'sale', 'Sale B');

-- Catalogue for dealer A: Honda > Activa 6G (2 services) > Standard
insert into public.manufacturers (id, dealer_id, name) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'Honda');
insert into public.models (id, dealer_id, manufacturer_id, name) values
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000001', 'Activa 6G');
insert into public.model_services (dealer_id, model_id, seq, name, due_after_days, due_after_km, service_type) values
  ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000002', 1, '1st service', 30, 750, 'free'),
  ('20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000002', 2, '2nd service', 180, 5000, 'free');
insert into public.variants (id, dealer_id, model_id, name) values
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000002', 'Standard');

-- Two customers of dealer A, each with an open enquiry
insert into public.customers (id, dealer_id, owner_id, name, mobile) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a2', 'Arun Kumar', '9843122075'),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a2', 'Meena R', '9876543210');
insert into public.enquiries (id, dealer_id, customer_id, owner_id, model_id, colour, next_follow_up_on) values
  ('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000002', 'pearl white', public.today_ist()),
  ('60000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-000000000002', 'Pearl White', public.today_ist());

-- Vendors and financiers: one each for dealer A and dealer B
insert into public.vendors (id, dealer_id, name, city) values
  ('45000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Sri Balaji Motors', 'Vellore'),
  ('45000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'Kumaran Distributors', 'Chennai');
insert into public.financiers (id, dealer_id, name) values
  ('46000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Shriram Finance'),
  ('46000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'Muthoot Capital');

-- Staff names of dealer A (one hidden) and dealer B
insert into public.staff_names (id, dealer_id, name, deleted_at) values
  ('47000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-00000000000a', 'Karthik R', null),
  ('47000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-00000000000a', 'Old Name', now()),
  ('47000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-00000000000b', 'Priya S', null);
