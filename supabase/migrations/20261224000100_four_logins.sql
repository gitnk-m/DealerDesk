-- DealerDesk · Version 2, step 1: four logins per dealer
--
-- Each dealer has exactly four logins, one per role: Admin, Sale, Service and Backoffice.
-- Nobody owns customers any more: each login sees and does what its role allows, for the whole
-- dealership. Who may do what is written once, in role_can() below (docs/V2_PLAN.md, section 4);
-- src/domain/access.js is the app's copy of the same table.
--
-- Retired from version 1: customer ownership, moving customers between people, the executive limit.
-- The owner_id columns stay as history: they say which login added the customer, and nothing else.
--
-- Going live on version 1 data: the Executive logins must be merged into one first (move their
-- customers to one executive and disable the others, in version 1's Users screen). This file stops
-- before changing anything if a dealer still has two active executives, or two active admins.
-- The one executive left becomes the Sale login. Disabled executives stay as they are, for history.

do $$
declare
  v_list text;
begin
  select string_agg(format('%s (%s active %ss)', d.name, x.n, x.role), ', ' order by d.name) into v_list
    from (select dealer_id, role, count(*) as n from public.profiles
           where role in ('admin', 'executive') and active and deleted_at is null
           group by dealer_id, role having count(*) > 1) x
    join public.dealers d on d.id = x.dealer_id;
  if v_list is not null then
    raise exception 'Version 2 allows one active login per role. Merge these first: %.', v_list;
  end if;
end $$;

-- ============================================================ Who may do what

create or replace function public.role_can(p_role text, p_action text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_role = any (case p_action
    when 'enquiries'       then array['admin', 'sale', 'backoffice']             -- enquiries, follow-ups and customers
    when 'bookings_view'   then array['admin', 'sale', 'backoffice']             -- see bookings and sales
    when 'bookings'        then array['admin', 'sale']                           -- book, block, cancel, retail
    when 'sale_details'    then array['admin', 'sale', 'backoffice']             -- customer and nominee details of a sale
    when 'receive_bikes'   then array['admin', 'sale', 'backoffice']             -- receive bikes, and add their vendor
    when 'paperwork'       then array['admin', 'backoffice']                     -- insurance and registration
    when 'service_calls'   then array['admin', 'service', 'backoffice']          -- the service call list
    when 'service_history' then array['admin', 'sale', 'service', 'backoffice']  -- a bike's services and their calls
    when 'catalogue'       then array['admin', 'backoffice']                     -- makes, models, schedules, variants
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$$;

/* The role as people read it. 'Executive' only appears on version 1 history. */
create or replace function public.role_label(p_role text) returns text
language sql immutable set search_path = '' as $$
  select case p_role when 'admin' then 'Admin' when 'sale' then 'Sale' when 'service' then 'Service'
                     when 'backoffice' then 'Backoffice' when 'executive' then 'Executive' when 'master' then 'Master' else p_role end
$$;

/* Used by the table policies. Master can read every area, for support. */
create or replace function public.can_read_area(p_dealer_id uuid, p_action text) returns boolean
language sql stable set search_path = '' as $$
  select public.can_read_dealer(p_dealer_id) and (public.is_master() or public.role_can(public.my_role(), p_action))
$$;

create or replace function public.can_write_area(p_dealer_id uuid, p_action text) returns boolean
language sql stable set search_path = '' as $$
  select public.can_write_dealer(p_dealer_id) and public.role_can(public.my_role(), p_action)
$$;

/* Used by the actions: the signed-in login, if its role may do this and the subscription allows changes. */
create or replace function public.require_can(p_action text) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
begin
  if not public.role_can(p.role, p_action) then
    raise exception 'The % login can''t do this.', public.role_label(p.role) using errcode = '42501';
  end if;
  return p;
end $$;

create or replace function public.assert_same_dealer(p public.profiles, p_dealer_id uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_dealer_id is distinct from p.dealer_id then
    raise exception 'Record not found.' using errcode = '42501';
  end if;
end $$;

-- ============================================================ Follow-ups remember which login made them

alter table public.follow_ups add column created_by_role text;
comment on column public.follow_ups.created_by_role is 'Role of the login that made this entry, at that time. Several people may share a login.';
alter table public.follow_ups disable trigger follow_ups_no_update;
update public.follow_ups f set created_by_role = p.role from public.profiles p where p.id = f.created_by;
alter table public.follow_ups enable trigger follow_ups_no_update;

create or replace function public.stamp_follow_up_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select role into new.created_by_role from public.profiles where id = new.created_by;
  return new;
end $$;
create trigger follow_ups_stamp_role before insert on public.follow_ups
  for each row execute function public.stamp_follow_up_role();

-- Nothing moves between people any more, so no change at all is allowed.
create or replace function public.follow_ups_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Follow-up history can''t be changed or deleted.' using errcode = '42501';
end $$;

-- ============================================================ Logins: one active login per role

drop trigger profiles_executive_limit on public.profiles;
drop trigger profiles_require_moved_customers on public.profiles;
drop function public.enforce_executive_limit();
drop function public.check_disable_executive();

alter table public.profiles drop constraint profiles_role_check;
update public.profiles set role = 'sale' where role = 'executive' and active and deleted_at is null;
alter table public.profiles add constraint profiles_role_check
  check (role in ('master', 'admin', 'sale', 'service', 'backoffice') or (role = 'executive' and (not active or deleted_at is not null)));
create unique index profiles_one_active_per_role_uq on public.profiles (dealer_id, role)
  where role <> 'master' and active and deleted_at is null;

create or replace function public.check_one_login_per_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'master' or not new.active or new.deleted_at is not null then
    return new;
  end if;
  if new.role = 'executive' then
    raise exception 'Executive logins are no longer used. Add a Sale login instead.' using errcode = 'P0001';
  end if;
  -- lock the dealer row so two logins added at the same moment can't both pass
  perform 1 from public.dealers where id = new.dealer_id for update;
  if exists (select 1 from public.profiles where dealer_id = new.dealer_id and role = new.role and active and deleted_at is null and id <> new.id) then
    raise exception 'This dealership already has an active % login. Disable it first.', public.role_label(new.role) using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger profiles_one_per_role before insert or update of active, role, deleted_at on public.profiles
  for each row execute function public.check_one_login_per_role();

create or replace function public.guard_profile_active() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.is_client_call() and new.active is distinct from old.active then
    if new.id = auth.uid() then
      raise exception 'You can''t disable your own login.' using errcode = '42501';
    end if;
    if not (public.is_master() or (public.is_admin() and old.role <> 'admin')) then
      raise exception 'Only an admin can enable or disable logins.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop function public.user_list(uuid);
create function public.user_list(p_dealer_id uuid default null)
returns table (id uuid, dealer_id uuid, role text, full_name text, email text, mobile text, active boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := coalesce(p_dealer_id, public.my_dealer_id());
begin
  if not (public.is_master() or (public.is_admin() and v_dealer = public.my_dealer_id())) then
    raise exception 'Only an admin can do this.' using errcode = '42501';
  end if;
  return query
    select pr.id, pr.dealer_id, pr.role, pr.full_name, pr.email, pr.mobile, pr.active, pr.created_at
      from public.profiles pr
     where pr.dealer_id = v_dealer and pr.deleted_at is null
     order by array_position(array['admin', 'sale', 'service', 'backoffice', 'executive'], pr.role), pr.active desc, pr.full_name;
end $$;

-- ============================================================ Dealers: the executive limit goes

drop function public.master_dealer_list();
create or replace function public.log_dealer_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.id, 'dealer_created', 'dealer', new.id,
      format('Dealer %s created; subscription %s to %s', new.name,
             to_char(new.subscription_start, 'DD/MM/YYYY'), to_char(new.subscription_end, 'DD/MM/YYYY')));
  elsif (new.subscription_start, new.subscription_end, new.suspended, new.is_trial)
        is distinct from (old.subscription_start, old.subscription_end, old.suspended, old.is_trial) then
    perform public.log_activity(new.id, 'subscription_changed', 'dealer', new.id,
      format('Subscription changed: %s to %s%s',
             to_char(new.subscription_start, 'DD/MM/YYYY'), to_char(new.subscription_end, 'DD/MM/YYYY'),
             case when new.suspended then ', suspended' else '' end));
  end if;
  return null;
end $$;

create or replace function public.log_profile_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.role <> 'master' then
    perform public.log_activity(new.dealer_id, 'user_added', 'profile', new.id,
      format('%s added as %s', new.full_name, public.role_label(new.role)), '{}', new.created_by);
  elsif tg_op = 'UPDATE' and new.active is distinct from old.active then
    perform public.log_activity(new.dealer_id, case when new.active then 'user_enabled' else 'user_disabled' end,
      'profile', new.id, format('%s %s', new.full_name, case when new.active then 're-enabled' else 'disabled' end));
  end if;
  return null;
end $$;

alter table public.dealers drop column executive_limit;

create function public.master_dealer_list()
returns table (id uuid, name text, city text, phone text, email text, is_trial boolean, subscription_start date, subscription_end date,
               service_reminder_days integer, suspended boolean, notes text, status text, active_roles text[], created_at timestamptz, version integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_master() then
    raise exception 'Only DealerDesk staff can do this.' using errcode = '42501';
  end if;
  return query
    select d.id, d.name, d.city, d.phone, d.email, d.is_trial,
           d.subscription_start, d.subscription_end, d.service_reminder_days, d.suspended, d.notes,
           public.subscription_status(d.id),
           array(select p.role from public.profiles p
                  where p.dealer_id = d.id and p.active and p.deleted_at is null
                  order by array_position(array['admin', 'sale', 'service', 'backoffice'], p.role)),
           d.created_at, d.version
      from public.dealers d
     where d.deleted_at is null
     order by d.name;
end $$;

-- ============================================================ Table rules: by role, not by owner

drop policy customers_select on public.customers;
drop policy customers_insert on public.customers;
drop policy customers_update on public.customers;
create policy customers_select on public.customers for select to authenticated using (public.can_read_area(dealer_id, 'enquiries'));
create policy customers_insert on public.customers for insert to authenticated with check (public.can_write_area(dealer_id, 'enquiries'));
create policy customers_update on public.customers for update to authenticated using (public.can_write_area(dealer_id, 'enquiries'));

drop policy enquiries_select on public.enquiries;
drop policy enquiries_insert on public.enquiries;
drop policy enquiries_update on public.enquiries;
create policy enquiries_select on public.enquiries for select to authenticated using (public.can_read_area(dealer_id, 'enquiries'));
create policy enquiries_insert on public.enquiries for insert to authenticated with check (public.can_write_area(dealer_id, 'enquiries'));
create policy enquiries_update on public.enquiries for update to authenticated using (public.can_write_area(dealer_id, 'enquiries'));

drop policy follow_ups_select on public.follow_ups;
create policy follow_ups_select on public.follow_ups for select to authenticated
  using (public.can_read_area(dealer_id, case when service_id is not null then 'service_history' else 'enquiries' end));

drop policy bookings_select on public.bookings;
drop policy bookings_update on public.bookings;
create policy bookings_select on public.bookings for select to authenticated using (public.can_read_area(dealer_id, 'bookings_view'));
create policy bookings_update on public.bookings for update to authenticated using (public.can_write_area(dealer_id, 'bookings'));

drop policy retails_select on public.retails;
create policy retails_select on public.retails for select to authenticated using (public.can_read_area(dealer_id, 'bookings_view'));

drop policy vehicle_services_select on public.vehicle_services;
create policy vehicle_services_select on public.vehicle_services for select to authenticated using (public.can_read_area(dealer_id, 'service_history'));

-- Receiving bikes: Sale and Backoffice too. Correcting, returning and removing a bike stay with the Admin.
drop policy vehicles_insert on public.vehicles;
create policy vehicles_insert on public.vehicles for insert to authenticated with check (public.can_write_area(dealer_id, 'receive_bikes'));
drop policy vendors_insert on public.vendors;
create policy vendors_insert on public.vendors for insert to authenticated with check (public.can_write_area(dealer_id, 'receive_bikes'));

-- Catalogue: Backoffice too.
drop policy manufacturers_insert on public.manufacturers;
drop policy manufacturers_update on public.manufacturers;
drop policy models_update on public.models;
drop policy variants_insert on public.variants;
drop policy variants_update on public.variants;
create policy manufacturers_insert on public.manufacturers for insert to authenticated with check (public.can_write_area(dealer_id, 'catalogue'));
create policy manufacturers_update on public.manufacturers for update to authenticated using (public.can_write_area(dealer_id, 'catalogue'));
create policy models_update on public.models for update to authenticated using (public.can_write_area(dealer_id, 'catalogue'));
create policy variants_insert on public.variants for insert to authenticated with check (public.can_write_area(dealer_id, 'catalogue'));
create policy variants_update on public.variants for update to authenticated using (public.can_write_area(dealer_id, 'catalogue'));

-- ============================================================ Customers: owner_id is history only

comment on column public.customers.owner_id is 'Which login added the customer (in version 1: the executive who owned them). History only: it gives no access.';

create or replace function public.check_customer_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (public.is_client_call() or new.owner_id is null) then
    new.owner_id := auth.uid();
  end if;
  return new;
end $$;

/* Is this mobile number already a customer of the dealership? */
create or replace function public.check_customer_mobile(p_mobile text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('enquiries');
  v_id uuid;
begin
  select id into v_id from public.customers
   where dealer_id = p.dealer_id and mobile = p_mobile and deleted_at is null;
  if v_id is null then
    return jsonb_build_object('status', 'new');
  end if;
  return jsonb_build_object('status', 'found', 'customer_id', v_id);
end $$;

-- ============================================================ Actions: by role

-- Enquiries
create or replace function public.log_enquiry_follow_up(p_enquiry_id uuid, p_note text, p_outcome text, p_next_follow_up_on date default null, p_lost_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('enquiries');
  e public.enquiries;
  v_note text := public.require_text(p_note, 'Write what was discussed.');
  v_id uuid;
begin
  select * into e from public.enquiries where id = p_enquiry_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, e.dealer_id);
  if e.status <> 'open' then
    raise exception 'This enquiry is already closed.' using errcode = '23514';
  end if;

  if p_outcome = 'follow_up' then
    if p_next_follow_up_on is null or p_next_follow_up_on < public.today_ist() then
      raise exception 'Pick the date of the next follow-up (today or later).' using errcode = '23514';
    end if;
    update public.enquiries set next_follow_up_on = p_next_follow_up_on where id = e.id;
  elsif p_outcome = 'lost' then
    update public.enquiries
       set status = 'lost', lost_reason = public.require_text(p_lost_reason, 'Give a reason the enquiry was lost.'),
           closed_at = now(), next_follow_up_on = null
     where id = e.id;
    perform public.log_activity(e.dealer_id, 'enquiry_lost', 'enquiry', e.id,
      format('Enquiry marked lost: %s', public.clean_text(p_lost_reason)));
  else
    raise exception 'Choose an outcome: follow up again, or lost.' using errcode = '23514';
  end if;

  insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, next_follow_up_on, created_by)
  values (e.dealer_id, e.customer_id, e.owner_id, e.id, p_outcome, v_note,
          case when p_outcome = 'follow_up' then p_next_follow_up_on end, p.id)
  returning id into v_id;
  return v_id;
end $$;

-- Bookings and retail
create or replace function public.block_vehicle(p_booking_id uuid, p_vehicle_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.block_vehicle_internal(public.require_can('bookings'), p_booking_id, p_vehicle_id);
end $$;

create or replace function public.block_vehicle_internal(p public.profiles, p_booking_id uuid, p_vehicle_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  v public.vehicles;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  if b.status <> 'needs_vehicle' then
    raise exception 'This booking already has a vehicle, or is closed.' using errcode = '23514';
  end if;
  select * into v from public.vehicles where id = p_vehicle_id and dealer_id = b.dealer_id and deleted_at is null for update;
  if v.id is null then
    raise exception 'Vehicle not found.' using errcode = '23503';
  end if;
  if v.status <> 'in_stock' then
    raise exception 'This vehicle was just blocked for another booking. Pick another one.' using errcode = '23514';
  end if;
  if v.variant_id <> b.variant_id or lower(v.colour) <> lower(b.colour) then
    raise exception 'This vehicle doesn''t match the booking''s variant and colour.' using errcode = '23514';
  end if;
  update public.vehicles set status = 'blocked', booking_id = b.id where id = v.id;
  update public.bookings set status = 'vehicle_blocked', vehicle_id = v.id where id = b.id;
  perform public.log_activity(b.dealer_id, 'vehicle_blocked', 'booking', b.id,
    format('Vehicle %s blocked', v.chassis_no), jsonb_build_object('vehicle_id', v.id, 'chassis_no', v.chassis_no));
end $$;

create or replace function public.release_vehicle(p_booking_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('bookings');
  b public.bookings;
  v_reason text := public.require_text(p_reason, 'Give a reason for releasing the vehicle.');
  v_chassis text;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  if b.status <> 'vehicle_blocked' then
    raise exception 'This booking has no blocked vehicle.' using errcode = '23514';
  end if;
  update public.vehicles set status = 'in_stock', booking_id = null where id = b.vehicle_id returning chassis_no into v_chassis;
  update public.bookings set status = 'needs_vehicle', vehicle_id = null where id = b.id;
  perform public.log_activity(b.dealer_id, 'vehicle_released', 'booking', b.id,
    format('Vehicle %s released to stock: %s', v_chassis, v_reason), jsonb_build_object('vehicle_id', b.vehicle_id));
end $$;

create or replace function public.cancel_booking(p_booking_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('bookings');
  b public.bookings;
  v_reason text := public.require_text(p_reason, 'Give a reason for cancelling the booking.');
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  if b.status not in ('needs_vehicle', 'vehicle_blocked') then
    raise exception 'Only bookings that are not yet retailed can be cancelled.' using errcode = '23514';
  end if;
  if b.vehicle_id is not null then
    update public.vehicles set status = 'in_stock', booking_id = null where id = b.vehicle_id;
  end if;
  update public.bookings
     set status = 'cancelled', vehicle_id = null, cancel_reason = v_reason, cancelled_at = now()
   where id = b.id;
  if b.enquiry_id is not null then
    update public.enquiries set status = 'cancelled', closed_at = now(), next_follow_up_on = null
     where id = b.enquiry_id and status = 'booked';
    insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_by)
    values (b.dealer_id, b.customer_id, b.owner_id, b.enquiry_id, 'booking_cancelled', format('Booking cancelled: %s', v_reason), p.id);
  end if;
  perform public.log_activity(b.dealer_id, 'booking_cancelled', 'booking', b.id,
    format('Booking cancelled: %s', v_reason), jsonb_build_object('released_vehicle_id', b.vehicle_id));
end $$;

create or replace function public.record_retail(p_booking_id uuid, p_invoice_no text, p_retail_date date, p_payment_method text, p_financier_id uuid default null, p_details jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('bookings');
  b public.bookings;
  v public.vehicles;
  v_invoice text := upper(public.require_text(p_invoice_no, 'Enter the invoice number.'));
  v_financier text;
  v_id uuid;
  v_services integer;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  if b.status <> 'vehicle_blocked' then
    raise exception 'Block a vehicle for this booking before recording the retail.' using errcode = '23514';
  end if;
  if p_retail_date is null or p_retail_date > public.today_ist() then
    raise exception 'The retail date can''t be in the future.' using errcode = '23514';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'finance') then
    raise exception 'Choose how the customer paid: cash or finance.' using errcode = '23514';
  end if;
  if p_payment_method = 'finance' then
    if p_financier_id is null then
      raise exception 'Choose the financier.' using errcode = '23514';
    end if;
    select name into v_financier from public.financiers
     where id = p_financier_id and dealer_id = b.dealer_id and deleted_at is null;
    if v_financier is null then
      raise exception 'Choose a financier from your financier list.' using errcode = '23503';
    end if;
  elsif p_financier_id is not null then
    raise exception 'A cash sale has no financier.' using errcode = '23514';
  end if;
  if p_details is null then
    raise exception 'Fill in the customer and nominee details.' using errcode = '23514';
  end if;
  if exists (select 1 from public.retails where dealer_id = b.dealer_id and upper(invoice_no) = v_invoice) then
    raise exception 'Invoice number % is already used.', v_invoice using errcode = '23505';
  end if;
  select * into v from public.vehicles where id = b.vehicle_id for update;

  insert into public.retails (dealer_id, booking_id, vehicle_id, customer_id, owner_id, invoice_no, retail_date,
                              payment_method, financier_id, created_by)
  values (b.dealer_id, b.id, v.id, b.customer_id, b.owner_id, v_invoice, p_retail_date,
          p_payment_method, p_financier_id, p.id)
  returning id into v_id;
  perform public.apply_sale_details(v_id, p_details);
  update public.vehicles set status = 'retailed' where id = v.id;
  update public.bookings set status = 'retailed' where id = b.id;

  -- the vehicle's services, from its model's schedule
  insert into public.vehicle_services
    (dealer_id, retail_id, vehicle_id, customer_id, owner_id, seq, name, service_type, due_on, due_after_km, created_by)
  select b.dealer_id, v_id, v.id, b.customer_id, b.owner_id, ms.seq, ms.name, ms.service_type,
         p_retail_date + ms.due_after_days, ms.due_after_km, p.id
    from public.variants va
    join public.model_services ms on ms.model_id = va.model_id and ms.deleted_at is null
   where va.id = v.variant_id;
  get diagnostics v_services = row_count;

  perform public.log_activity(b.dealer_id, 'retailed', 'retail', v_id,
    format('Retailed %s (invoice %s, %s); %s services scheduled', v.chassis_no, v_invoice,
           case when p_payment_method = 'finance' then 'finance by ' || v_financier else 'cash' end, v_services),
    jsonb_build_object('vehicle_id', v.id, 'booking_id', b.id));
  return v_id;
end $$;

create or replace function public.save_sale_details(p_retail_id uuid, p_details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('sale_details');
  r public.retails;
  v_first boolean;
begin
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, r.dealer_id);
  if r.status <> 'active' then
    raise exception 'This sale was returned by the customer and can''t be changed.' using errcode = '23514';
  end if;
  v_first := r.nominee_name is null;
  perform public.apply_sale_details(r.id, p_details);
  perform public.log_activity(r.dealer_id, 'sale_details_saved', 'retail', r.id,
    case when v_first then 'Customer and nominee details added' else 'Customer and nominee details changed' end);
end $$;

-- Insurance and registration
create or replace function public.save_insurance(p_retail_id uuid, p_insurer text, p_policy_no text, p_insurance_start date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('paperwork');
  r public.retails;
begin
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, r.dealer_id);
  if r.paperwork_status <> 'insurance_pending' then
    raise exception 'Insurance details are already saved for this vehicle.' using errcode = '23514';
  end if;
  if p_insurance_start is null then
    raise exception 'Enter the insurance start date.' using errcode = '23514';
  end if;
  update public.retails
     set insurer = public.require_text(p_insurer, 'Enter the insurance company.'),
         policy_no = upper(public.require_text(p_policy_no, 'Enter the policy number.')),
         insurance_start = p_insurance_start,
         paperwork_status = 'registration_pending'
   where id = r.id;
  perform public.log_activity(r.dealer_id, 'insurance_saved', 'retail', r.id,
    format('Insurance saved: %s, policy %s', public.clean_text(p_insurer), upper(public.clean_text(p_policy_no))));
end $$;

create or replace function public.save_registration(p_retail_id uuid, p_registration_no text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('paperwork');
  r public.retails;
  v_reg text := upper(regexp_replace(coalesce(p_registration_no, ''), '[\s-]', '', 'g'));
begin
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, r.dealer_id);
  if r.paperwork_status = 'insurance_pending' then
    raise exception 'Enter the insurance details first.' using errcode = '23514';
  elsif r.paperwork_status = 'complete' then
    raise exception 'The registration number is already saved.' using errcode = '23514';
  end if;
  if v_reg !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'Enter a valid registration number, like TN25AB1234.' using errcode = '23514';
  end if;
  if r.rto_code is not null and left(v_reg, length(r.rto_code)) <> r.rto_code then
    raise exception 'The registration number must start with the RTO code %.', r.rto_code using errcode = '23514';
  end if;
  if exists (select 1 from public.retails where dealer_id = r.dealer_id and registration_no = v_reg) then
    raise exception 'Registration number % is already used for another vehicle.', v_reg using errcode = '23505';
  end if;
  update public.retails set registration_no = v_reg, paperwork_status = 'complete' where id = r.id;
  perform public.log_activity(r.dealer_id, 'registration_saved', 'retail', r.id, format('Registration number %s saved', v_reg));
end $$;

-- Service calls
create or replace function public.log_service_follow_up(p_service_id uuid, p_note text, p_outcome text, p_next_follow_up_on date default null, p_done_on date default null, p_km_reading integer default null, p_skip_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('service_calls');
  s public.vehicle_services;
  v_note text := public.require_text(p_note, 'Write what was discussed.');
  v_id uuid;
begin
  select * into s from public.vehicle_services where id = p_service_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, s.dealer_id);
  if s.outcome is not null then
    raise exception 'This service is already closed.' using errcode = '23514';
  end if;

  if p_outcome = 'follow_up' then
    if p_next_follow_up_on is null or p_next_follow_up_on < public.today_ist() then
      raise exception 'Pick the date of the next follow-up (today or later).' using errcode = '23514';
    end if;
    update public.vehicle_services set next_follow_up_on = p_next_follow_up_on where id = s.id;
  elsif p_outcome = 'done' then
    if p_done_on is null or p_done_on > public.today_ist() then
      raise exception 'Enter the date the service was done (not in the future).' using errcode = '23514';
    end if;
    update public.vehicle_services
       set outcome = 'done', done_on = p_done_on, km_reading = p_km_reading, next_follow_up_on = null
     where id = s.id;
    perform public.log_activity(s.dealer_id, 'service_done', 'vehicle_service', s.id,
      format('%s done on %s', s.name, to_char(p_done_on, 'DD/MM/YYYY')));
  elsif p_outcome = 'skipped' then
    update public.vehicle_services
       set outcome = 'skipped', skip_reason = public.require_text(p_skip_reason, 'Give a reason the service was skipped.'),
           next_follow_up_on = null
     where id = s.id;
    perform public.log_activity(s.dealer_id, 'service_skipped', 'vehicle_service', s.id,
      format('%s skipped: %s', s.name, public.clean_text(p_skip_reason)));
  else
    raise exception 'Choose an outcome: follow up again, done, or skipped.' using errcode = '23514';
  end if;

  insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, next_follow_up_on, created_by)
  values (s.dealer_id, s.customer_id, s.owner_id, s.id, p_outcome, v_note,
          case when p_outcome = 'follow_up' then p_next_follow_up_on end, p.id)
  returning id into v_id;
  return v_id;
end $$;

-- Catalogue
create or replace function public.create_model(p_manufacturer_id uuid, p_name text, p_services jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('catalogue');
  v_id uuid;
  v_name text := public.require_text(p_name, 'Enter the model name.');
begin
  if not exists (select 1 from public.manufacturers where id = p_manufacturer_id and dealer_id = p.dealer_id and deleted_at is null) then
    raise exception 'Manufacturer not found.' using errcode = '23503';
  end if;
  insert into public.models (dealer_id, manufacturer_id, name, created_by)
  values (p.dealer_id, p_manufacturer_id, v_name, p.id)
  returning id into v_id;
  perform public.write_model_services(p, v_id, p_services);
  perform public.log_activity(p.dealer_id, 'model_created', 'model', v_id,
    format('Model %s added with %s services in its schedule', v_name, jsonb_array_length(p_services)));
  return v_id;
end $$;

create or replace function public.set_model_services(p_model_id uuid, p_services jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('catalogue');
  v_name text;
  v_count integer;
begin
  select name into v_name from public.models where id = p_model_id and dealer_id = p.dealer_id and deleted_at is null;
  if v_name is null then
    raise exception 'Model not found.' using errcode = '23503';
  end if;
  update public.model_services set deleted_at = now() where model_id = p_model_id and deleted_at is null;
  v_count := public.write_model_services(p, p_model_id, p_services);
  perform public.log_activity(p.dealer_id, 'service_schedule_changed', 'model', p_model_id,
    format('Service schedule for %s changed (%s services)', v_name, v_count));
  return v_count;
end $$;

-- ============================================================ Services: one shared call list

/* The service call list, with only what a caller needs: the Service login can't read customers or sales
   themselves, so Aadhaar, PAN and nominee details never reach it. Shows the last call and which login made it. */
create function public.service_list()
returns table (id uuid, retail_id uuid, vehicle_id uuid, customer_id uuid, seq integer, name text, service_type text,
               due_on date, due_after_km integer, outcome text, done_on date, km_reading integer, skip_reason text,
               next_follow_up_on date, status text, created_at timestamptz,
               customer_name text, customer_mobile text, invoice_no text, retail_date date, registration_no text, sale_status text,
               chassis_no text, colour text, model_name text, variant_name text, last_call_at timestamptz, last_call_role text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := public.my_dealer_id();
begin
  if v_dealer is null or not public.can_read_area(v_dealer, 'service_calls') then
    raise exception 'Your login can''t see the service list.' using errcode = '42501';
  end if;
  return query
    select s.id, s.retail_id, s.vehicle_id, s.customer_id, s.seq, s.name, s.service_type,
           s.due_on, s.due_after_km, s.outcome, s.done_on, s.km_reading, s.skip_reason,
           s.next_follow_up_on, s.status, s.created_at,
           c.name, c.mobile, r.invoice_no, r.retail_date, r.registration_no, r.status,
           v.chassis_no, v.colour, concat_ws(' ', mk.name, mo.name), va.name, f.created_at, f.created_by_role
      from public.vehicle_services_view s
      join public.customers c on c.id = s.customer_id
      join public.retails r on r.id = s.retail_id
      join public.vehicles v on v.id = s.vehicle_id
      join public.variants va on va.id = v.variant_id
      join public.models mo on mo.id = va.model_id
      join public.manufacturers mk on mk.id = mo.manufacturer_id
      left join lateral (select fu.created_at, fu.created_by_role from public.follow_ups fu
                          where fu.service_id = s.id order by fu.created_at desc limit 1) f on true
     where s.dealer_id = v_dealer and s.deleted_at is null
     order by s.due_on, s.seq, s.id;
end $$;

-- ============================================================ Notifications and daily reminders: by role

/* Tell every login of the dealer whose role may do p_action. */
create function public.notify_role(p_dealer_id uuid, p_action text, p_kind text, p_title text, p_body text default null,
                                   p_entity_type text default null, p_entity_id uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (dealer_id, recipient_id, kind, title, body, entity_type, entity_id)
  select p_dealer_id, p.id, p_kind, p_title, p_body, p_entity_type, p_entity_id
    from public.profiles p
   where p.dealer_id = p_dealer_id and p.active and p.deleted_at is null and public.role_can(p.role, p_action)
$$;

create or replace function public.notify_matching_bookings() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  v_label text;
begin
  select concat_ws(' ', m.name, mo.name, va.name) into v_label
    from public.variants va
    join public.models mo on mo.id = va.model_id
    join public.manufacturers m on m.id = mo.manufacturer_id
   where va.id = new.variant_id;
  for b in
    select bk.id, c.name as customer_name
      from public.bookings bk join public.customers c on c.id = bk.customer_id
     where bk.dealer_id = new.dealer_id and bk.status = 'needs_vehicle'
       and bk.variant_id = new.variant_id and lower(bk.colour) = lower(new.colour)
       and bk.deleted_at is null
  loop
    perform public.notify_role(
      new.dealer_id, 'bookings', 'vehicle_available',
      'Matching vehicle received',
      format('%s, %s (%s) is in stock for %s''s booking.', v_label, new.colour, new.chassis_no, b.customer_name),
      'booking', b.id
    );
  end loop;
  return null;
end $$;
drop function public.notify_with_admins(uuid, uuid, text, text, text, text, uuid);

create or replace function public.make_my_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  v_today date := public.today_ist();
  v_days integer;
  v_made integer := 0;
  n_due integer; n_overdue integer;
  n_block integer;
  n_ins integer; n_reg integer;
  n_svc integer; n_svc_overdue integer;
  d record;
  v_warn text;
  v_rows integer;
begin
  select * into p from public.profiles where id = auth.uid() and active and deleted_at is null;
  if p.id is null then
    return 0;
  end if;
  insert into public.reminder_runs (profile_id, run_on) values (p.id, v_today) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 0; -- already made today
  end if;

  -- earlier daily reminders make way for today's
  delete from public.notifications
   where recipient_id = p.id and reminder_on is not null;

  -- ------------------------------------------------------------------ Master
  if p.role = 'master' then
    for d in
      select id, name, subscription_end, public.subscription_warning(subscription_end, v_today) as warn
        from public.dealers where deleted_at is null and not suspended
    loop
      continue when d.warn is null;
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, entity_type, entity_id, reminder_key)
      values (d.id, p.id, 'subscription_ending',
              case when d.warn = 'grace' then format('%s: subscription ended', d.name)
                   else format('%s: subscription ends on %s', d.name, to_char(d.subscription_end, 'DD/MM/YYYY')) end,
              case when d.warn = 'grace'
                   then format('Ended on %s. They can only view records until %s.', to_char(d.subscription_end, 'DD/MM/YYYY'), to_char(d.subscription_end + 7, 'DD/MM/YYYY'))
                   else format('%s left.', case when d.subscription_end - v_today = 1 then '1 day' else (d.subscription_end - v_today) || ' days' end) end,
              'dealer', d.id, format('subscription:%s:%s:%s', d.id, d.subscription_end, d.warn))
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_made := v_made + v_rows;
    end loop;
    return v_made;
  end if;

  -- ------------------------------------------------------------------ The dealer's logins: each gets the reminders for its area
  if public.dealer_access(p.dealer_id) = 'blocked' then
    return 0;
  end if;
  select service_reminder_days into v_days from public.dealers where id = p.dealer_id;

  select count(*) filter (where next_follow_up_on <= v_today), count(*) filter (where next_follow_up_on < v_today)
    into n_due, n_overdue
    from public.enquiries
   where dealer_id = p.dealer_id and status = 'open' and deleted_at is null;

  select count(*) into n_block
    from public.bookings b
   where b.dealer_id = p.dealer_id and b.status = 'needs_vehicle' and b.deleted_at is null
     and exists (select 1 from public.vehicles v
                  where v.dealer_id = b.dealer_id and v.status = 'in_stock' and v.deleted_at is null
                    and v.variant_id = b.variant_id and lower(v.colour) = lower(b.colour));

  select count(*) filter (where paperwork_status = 'insurance_pending'), count(*) filter (where paperwork_status = 'registration_pending')
    into n_ins, n_reg
    from public.retails
   where dealer_id = p.dealer_id and status = 'active' and deleted_at is null;

  -- same rule as the Services screen: a planned call date wins; otherwise the reminder window
  select count(*) filter (where case when next_follow_up_on is not null then next_follow_up_on <= v_today
                                     else due_on - v_days <= v_today end),
         count(*) filter (where case when next_follow_up_on is not null then next_follow_up_on < v_today
                                     else due_on < v_today end)
    into n_svc, n_svc_overdue
    from public.vehicle_services
   where dealer_id = p.dealer_id and outcome is null and deleted_at is null;

  if n_due > 0 and public.role_can(p.role, 'enquiries') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'followups_due',
            format('%s follow-up%s due today', n_due, case when n_due = 1 then '' else 's' end),
            case when n_overdue > 0 then format('%s overdue.', n_overdue) else 'None overdue.' end, v_today);
    v_made := v_made + 1;
  end if;
  if n_block > 0 and public.role_can(p.role, 'bookings') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'bikes_to_block',
            format('%s waiting booking%s %s a bike in stock', n_block, case when n_block = 1 then '' else 's' end, case when n_block = 1 then 'has' else 'have' end),
            'Block the bike so it is kept for the customer.', v_today);
    v_made := v_made + 1;
  end if;
  if n_ins + n_reg > 0 and public.role_can(p.role, 'paperwork') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'paperwork_pending',
            format('%s sale%s waiting for paperwork', n_ins + n_reg, case when n_ins + n_reg = 1 then '' else 's' end),
            concat_ws(', ',
              case when n_ins > 0 then format('%s for insurance', n_ins) end,
              case when n_reg > 0 then format('%s for registration', n_reg) end) || '.',
            v_today);
    v_made := v_made + 1;
  end if;
  if n_svc > 0 and public.role_can(p.role, 'service_calls') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'services_to_call',
            format('%s service%s to call about', n_svc, case when n_svc = 1 then '' else 's' end),
            case when n_svc_overdue > 0 then format('%s overdue.', n_svc_overdue) else 'None overdue.' end, v_today);
    v_made := v_made + 1;
  end if;

  -- subscription warnings: the admin only
  if public.role_can(p.role, 'settings') then
    select id, subscription_end, public.subscription_warning(subscription_end, v_today) as warn into d
      from public.dealers where id = p.dealer_id and not suspended;
    if d.warn is not null then
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_key)
      values (p.dealer_id, p.id, 'subscription_ending',
              case when d.warn = 'grace' then 'Your DealerDesk subscription has ended'
                   else format('Your DealerDesk subscription ends on %s', to_char(d.subscription_end, 'DD/MM/YYYY')) end,
              case when d.warn = 'grace'
                   then format('Your team can only view records until %s. Contact Trulle Tech to renew.', to_char(d.subscription_end + 7, 'DD/MM/YYYY'))
                   else format('%s left. Contact Trulle Tech to renew.', case when d.subscription_end - v_today = 1 then '1 day' else (d.subscription_end - v_today) || ' days' end) end,
              format('subscription:%s:%s:%s', d.id, d.subscription_end, d.warn))
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_made := v_made + v_rows;
    end if;
  end if;

  return v_made;
end $$;

-- ============================================================ Retired: moving customers

drop function public.move_all_customers(uuid, uuid, text);
drop function public.move_customer(uuid, uuid, text);
drop function public.move_customer_internal(public.profiles, uuid, uuid, text);
drop function public.can_read_owned(uuid, uuid);
drop function public.can_write_owned(uuid, uuid);
drop function public.is_active_staff(uuid, uuid);

-- ============================================================ Who may call the new functions

revoke execute on function
  public.role_can(text, text), public.role_label(text), public.can_read_area(uuid, text), public.can_write_area(uuid, text),
  public.require_can(text), public.assert_same_dealer(public.profiles, uuid), public.stamp_follow_up_role(),
  public.check_one_login_per_role(), public.user_list(uuid), public.master_dealer_list(), public.service_list(),
  public.notify_role(uuid, text, text, text, text, text, uuid)
from public, anon, authenticated;
grant execute on function
  public.role_can(text, text), public.role_label(text), public.can_read_area(uuid, text), public.can_write_area(uuid, text),
  public.require_can(text), public.user_list(uuid), public.master_dealer_list(), public.service_list()
to authenticated;
