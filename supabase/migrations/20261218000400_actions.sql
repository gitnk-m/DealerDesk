-- DealerDesk · 0400 · Actions
-- The only way to move a record through the workflow. Each action checks who is
-- calling, runs as one transaction, and writes the activity log.
-- Called from the app as RPCs, e.g. supabase.rpc('block_vehicle', {...}).
-- Errors are plain sentences meant to be shown to the user.

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- The calling staff member, if they may make changes. Raises otherwise.
create or replace function public.require_staff() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid() and active and deleted_at is null;
  if p.id is null then
    raise exception 'Please sign in again.' using errcode = '28000';
  end if;
  if p.role = 'master' then
    raise exception 'Master accounts can view dealership records but not change them.' using errcode = '42501';
  end if;
  if public.dealer_access(p.dealer_id) <> 'full' then
    raise exception 'Your dealership''s subscription has ended, so changes are paused. Ask your admin to renew.' using errcode = '42501';
  end if;
  return p;
end $$;

create or replace function public.require_admin() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
begin
  if p.role <> 'admin' then
    raise exception 'Only an admin can do this.' using errcode = '42501';
  end if;
  return p;
end $$;

-- Staff may act on a record if they own it or are an admin of its dealer.
create or replace function public.assert_can_act(p public.profiles, p_dealer_id uuid, p_owner_id uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_dealer_id is distinct from p.dealer_id or (p.role <> 'admin' and p_owner_id is distinct from p.id) then
    raise exception 'Record not found.' using errcode = '42501';
  end if;
end $$;

create or replace function public.vehicle_label(p_variant_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select concat_ws(' ', m.name, mo.name, va.name)
    from public.variants va
    join public.models mo on mo.id = va.model_id
    join public.manufacturers m on m.id = mo.manufacturer_id
   where va.id = p_variant_id
$$;

create or replace function public.require_text(p text, p_message text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if public.clean_text(p) is null then
    raise exception '%', p_message using errcode = '23514';
  end if;
  return public.clean_text(p);
end $$;

-- ---------------------------------------------------------------------------
-- Session events
-- ---------------------------------------------------------------------------

create or replace function public.record_login() returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid() and active and deleted_at is null;
  if p.id is null then
    raise exception 'This login is disabled. Ask your admin.' using errcode = '28000';
  end if;
  perform public.log_activity(p.dealer_id, 'login', 'profile', p.id, format('%s signed in', p.full_name));
end $$;

-- Master opens a dealer's data for support: always logged.
create or replace function public.master_open_dealer(p_dealer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  if not public.is_master() then
    raise exception 'Only DealerDesk staff can do this.' using errcode = '42501';
  end if;
  select name into v_name from public.dealers where id = p_dealer_id;
  if v_name is null then
    raise exception 'Dealer not found.' using errcode = '42501';
  end if;
  perform public.log_activity(p_dealer_id, 'master_access', 'dealer', p_dealer_id,
    format('DealerDesk support opened %s''s data', v_name));
end $$;

-- One-time setup: make the only login in a new project the Master.
-- Run from the Supabase SQL editor: select public.bootstrap_master();
create or replace function public.bootstrap_master(p_full_name text default 'DealerDesk Master') returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user record;
begin
  if exists (select 1 from public.profiles where role = 'master') then
    raise exception 'A Master already exists.';
  end if;
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Expected exactly one login in Authentication > Users, found %.', (select count(*) from auth.users);
  end if;
  select id, email into v_user from auth.users limit 1;
  insert into public.profiles (id, role, full_name, email, created_by)
  values (v_user.id, 'master', p_full_name, v_user.email, v_user.id);
  perform public.log_activity(null, 'master_created', 'profile', v_user.id, 'Master login set up', '{}', v_user.id);
  return format('%s is now the Master.', v_user.email);
end $$;

-- ---------------------------------------------------------------------------
-- Catalogue: a model is always saved with its service schedule
-- p_services: [{ "name": "1st service", "due_after_days": 30, "due_after_km": 750, "service_type": "free" }, …]
-- ---------------------------------------------------------------------------

create or replace function public.write_model_services(p public.profiles, p_model_id uuid, p_services jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if jsonb_typeof(p_services) is distinct from 'array' or jsonb_array_length(p_services) = 0 then
    raise exception 'Add at least one service to the schedule.' using errcode = '23514';
  end if;
  insert into public.model_services (dealer_id, model_id, seq, name, due_after_days, due_after_km, service_type, created_by)
  select p.dealer_id, p_model_id, s.ord::integer,
         public.require_text(s.item ->> 'name', format('Service %s needs a name.', s.ord)),
         (s.item ->> 'due_after_days')::integer,
         nullif(s.item ->> 'due_after_km', '')::integer,
         coalesce(s.item ->> 'service_type', 'free'),
         p.id
    from jsonb_array_elements(p_services) with ordinality as s(item, ord);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.create_model(p_manufacturer_id uuid, p_name text, p_services jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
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

-- Replaces the schedule for vehicles retailed from now on. Services already created stay as they are.
create or replace function public.set_model_services(p_model_id uuid, p_services jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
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

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

-- Before adding a customer: is this mobile number already in use?
-- Returns {"status":"new"}, {"status":"found","customer_id":…} or {"status":"other_executive"}.
-- Never reveals another executive's customer.
create or replace function public.check_customer_mobile(p_mobile text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  c record;
begin
  select id, owner_id into c from public.customers
   where dealer_id = p.dealer_id and mobile = p_mobile and deleted_at is null;
  if c.id is null then
    return jsonb_build_object('status', 'new');
  elsif p.role = 'admin' or c.owner_id = p.id then
    return jsonb_build_object('status', 'found', 'customer_id', c.id);
  else
    return jsonb_build_object('status', 'other_executive');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Enquiry follow-ups
-- p_outcome: 'follow_up' (needs p_next_follow_up_on) or 'lost' (needs p_lost_reason).
-- To book, use create_booking.
-- ---------------------------------------------------------------------------

create or replace function public.log_enquiry_follow_up(
  p_enquiry_id uuid, p_note text, p_outcome text,
  p_next_follow_up_on date default null, p_lost_reason text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  e public.enquiries;
  v_note text := public.require_text(p_note, 'Write what was discussed.');
  v_id uuid;
begin
  select * into e from public.enquiries where id = p_enquiry_id and deleted_at is null for update;
  perform public.assert_can_act(p, e.dealer_id, e.owner_id);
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

-- ---------------------------------------------------------------------------
-- Bookings and stock
-- ---------------------------------------------------------------------------

-- Internal: block a vehicle for a booking. Both rows are locked, so two people
-- can never block the same vehicle.
create or replace function public.block_vehicle_internal(p public.profiles, p_booking_id uuid, p_vehicle_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  v public.vehicles;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_can_act(p, b.dealer_id, b.owner_id);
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

-- Book from an open enquiry. Pass p_vehicle_id to block a matching vehicle at once;
-- without one the booking is marked "Needs vehicle".
create or replace function public.create_booking(
  p_enquiry_id uuid, p_variant_id uuid, p_colour text,
  p_expected_delivery_on date default null, p_vehicle_id uuid default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  e public.enquiries;
  v_colour text := public.clean_colour(p_colour);
  v_id uuid;
begin
  select * into e from public.enquiries where id = p_enquiry_id and deleted_at is null for update;
  perform public.assert_can_act(p, e.dealer_id, e.owner_id);
  if e.status <> 'open' then
    raise exception 'This enquiry is already closed.' using errcode = '23514';
  end if;
  if v_colour is null then
    raise exception 'Choose the colour for the booking.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.variants where id = p_variant_id and dealer_id = e.dealer_id and deleted_at is null) then
    raise exception 'Choose the variant for the booking.' using errcode = '23514';
  end if;
  if p_expected_delivery_on is not null and p_expected_delivery_on < public.today_ist() then
    raise exception 'The expected delivery date can''t be in the past.' using errcode = '23514';
  end if;

  insert into public.bookings (dealer_id, customer_id, owner_id, enquiry_id, variant_id, colour, expected_delivery_on, created_by)
  values (e.dealer_id, e.customer_id, e.owner_id, e.id, p_variant_id, v_colour, p_expected_delivery_on, p.id)
  returning id into v_id;

  update public.enquiries set status = 'booked', closed_at = now(), next_follow_up_on = null where id = e.id;
  insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_by)
  values (e.dealer_id, e.customer_id, e.owner_id, e.id, 'booked',
          coalesce(public.clean_text(p_note), format('Booked: %s, %s', public.vehicle_label(p_variant_id), v_colour)), p.id);
  perform public.log_activity(e.dealer_id, 'booking_created', 'booking', v_id,
    format('Booking created: %s, %s', public.vehicle_label(p_variant_id), v_colour));

  if p_vehicle_id is not null then
    perform public.block_vehicle_internal(p, v_id, p_vehicle_id);
  end if;
  return v_id;
end $$;

create or replace function public.block_vehicle(p_booking_id uuid, p_vehicle_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.block_vehicle_internal(public.require_staff(), p_booking_id, p_vehicle_id);
end $$;

-- Release the blocked vehicle back to stock; the booking goes back to "Needs vehicle".
create or replace function public.release_vehicle(p_booking_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  b public.bookings;
  v_reason text := public.require_text(p_reason, 'Give a reason for releasing the vehicle.');
  v_chassis text;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_can_act(p, b.dealer_id, b.owner_id);
  if b.status <> 'vehicle_blocked' then
    raise exception 'This booking has no blocked vehicle.' using errcode = '23514';
  end if;
  update public.vehicles set status = 'in_stock', booking_id = null where id = b.vehicle_id returning chassis_no into v_chassis;
  update public.bookings set status = 'needs_vehicle', vehicle_id = null where id = b.id;
  perform public.log_activity(b.dealer_id, 'vehicle_released', 'booking', b.id,
    format('Vehicle %s released to stock: %s', v_chassis, v_reason), jsonb_build_object('vehicle_id', b.vehicle_id));
end $$;

-- Cancel a booking that is not yet retailed. Any blocked vehicle goes back to stock.
create or replace function public.cancel_booking(p_booking_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  b public.bookings;
  v_reason text := public.require_text(p_reason, 'Give a reason for cancelling the booking.');
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_can_act(p, b.dealer_id, b.owner_id);
  if b.status not in ('needs_vehicle', 'vehicle_blocked') then
    raise exception 'Only bookings that are not yet retailed can be cancelled.' using errcode = '23514';
  end if;
  if b.vehicle_id is not null then
    update public.vehicles set status = 'in_stock', booking_id = null where id = b.vehicle_id;
  end if;
  update public.bookings
     set status = 'cancelled', vehicle_id = null, cancel_reason = v_reason, cancelled_at = now()
   where id = b.id;
  perform public.log_activity(b.dealer_id, 'booking_cancelled', 'booking', b.id,
    format('Booking cancelled: %s', v_reason), jsonb_build_object('released_vehicle_id', b.vehicle_id));
end $$;

-- ---------------------------------------------------------------------------
-- Retail, then insurance, then registration (fixed order)
-- ---------------------------------------------------------------------------

create or replace function public.record_retail(p_booking_id uuid, p_invoice_no text, p_retail_date date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  b public.bookings;
  v public.vehicles;
  v_invoice text := upper(public.require_text(p_invoice_no, 'Enter the invoice number.'));
  v_id uuid;
  v_services integer;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_can_act(p, b.dealer_id, b.owner_id);
  if b.status <> 'vehicle_blocked' then
    raise exception 'Block a vehicle for this booking before recording the retail.' using errcode = '23514';
  end if;
  if p_retail_date is null or p_retail_date > public.today_ist() then
    raise exception 'The retail date can''t be in the future.' using errcode = '23514';
  end if;
  if exists (select 1 from public.retails where dealer_id = b.dealer_id and upper(invoice_no) = v_invoice) then
    raise exception 'Invoice number % is already used.', v_invoice using errcode = '23505';
  end if;
  select * into v from public.vehicles where id = b.vehicle_id for update;

  insert into public.retails (dealer_id, booking_id, vehicle_id, customer_id, owner_id, invoice_no, retail_date, created_by)
  values (b.dealer_id, b.id, v.id, b.customer_id, b.owner_id, v_invoice, p_retail_date, p.id)
  returning id into v_id;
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
    format('Retailed %s (invoice %s); %s services scheduled', v.chassis_no, v_invoice, v_services),
    jsonb_build_object('vehicle_id', v.id, 'booking_id', b.id));
  return v_id;
end $$;

create or replace function public.save_insurance(p_retail_id uuid, p_insurer text, p_policy_no text, p_insurance_start date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  r public.retails;
begin
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_can_act(p, r.dealer_id, r.owner_id);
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
  p public.profiles := public.require_staff();
  r public.retails;
  v_reg text := upper(regexp_replace(coalesce(p_registration_no, ''), '[\s-]', '', 'g'));
begin
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_can_act(p, r.dealer_id, r.owner_id);
  if r.paperwork_status = 'insurance_pending' then
    raise exception 'Enter the insurance details first.' using errcode = '23514';
  elsif r.paperwork_status = 'complete' then
    raise exception 'The registration number is already saved.' using errcode = '23514';
  end if;
  if v_reg !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'Enter a valid registration number, like TN25AB1234.' using errcode = '23514';
  end if;
  if exists (select 1 from public.retails where dealer_id = r.dealer_id and registration_no = v_reg) then
    raise exception 'Registration number % is already used for another vehicle.', v_reg using errcode = '23505';
  end if;
  update public.retails set registration_no = v_reg, paperwork_status = 'complete' where id = r.id;
  perform public.log_activity(r.dealer_id, 'registration_saved', 'retail', r.id, format('Registration number %s saved', v_reg));
end $$;

-- ---------------------------------------------------------------------------
-- Service follow-ups
-- p_outcome: 'follow_up' (needs p_next_follow_up_on), 'done' (needs p_done_on) or 'skipped' (needs p_skip_reason)
-- ---------------------------------------------------------------------------

create or replace function public.log_service_follow_up(
  p_service_id uuid, p_note text, p_outcome text,
  p_next_follow_up_on date default null, p_done_on date default null,
  p_km_reading integer default null, p_skip_reason text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  s public.vehicle_services;
  v_note text := public.require_text(p_note, 'Write what was discussed.');
  v_id uuid;
begin
  select * into s from public.vehicle_services where id = p_service_id and deleted_at is null for update;
  perform public.assert_can_act(p, s.dealer_id, s.owner_id);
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

-- ---------------------------------------------------------------------------
-- Moving customers between executives (Admin only, always logged)
-- ---------------------------------------------------------------------------

create or replace function public.move_customer_internal(p public.profiles, p_customer_id uuid, p_to_owner_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.customers;
  v_from_name text;
  v_to_name text;
begin
  select * into c from public.customers where id = p_customer_id and dealer_id = p.dealer_id and deleted_at is null for update;
  if c.id is null then
    raise exception 'Customer not found.' using errcode = '23503';
  end if;
  if c.owner_id = p_to_owner_id then
    return;
  end if;
  if not public.is_active_staff(p_to_owner_id, p.dealer_id) then
    raise exception 'Choose an active executive or admin of this dealership.' using errcode = '23514';
  end if;
  select full_name into v_from_name from public.profiles where id = c.owner_id;
  select full_name into v_to_name from public.profiles where id = p_to_owner_id;

  update public.customers set owner_id = p_to_owner_id where id = c.id;
  update public.enquiries set owner_id = p_to_owner_id where customer_id = c.id;
  update public.bookings set owner_id = p_to_owner_id where customer_id = c.id;
  update public.retails set owner_id = p_to_owner_id where customer_id = c.id;
  update public.vehicle_services set owner_id = p_to_owner_id where customer_id = c.id;
  update public.follow_ups set owner_id = p_to_owner_id where customer_id = c.id;

  perform public.log_activity(p.dealer_id, 'customer_moved', 'customer', c.id,
    format('Customer %s moved from %s to %s. Reason: %s', c.name, v_from_name, v_to_name, p_reason),
    jsonb_build_object('from_owner_id', c.owner_id, 'to_owner_id', p_to_owner_id, 'reason', p_reason));
  perform public.notify(p.dealer_id, p_to_owner_id, 'customer_moved', 'Customer moved to you',
    format('%s (+91 %s) is now yours. Reason: %s', c.name, c.mobile, p_reason), 'customer', c.id);
end $$;

create or replace function public.move_customer(p_customer_id uuid, p_to_owner_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
begin
  perform public.move_customer_internal(p, p_customer_id, p_to_owner_id,
    public.require_text(p_reason, 'Give a reason for moving the customer.'));
end $$;

-- Move every customer of one person to another, e.g. when an executive leaves.
create or replace function public.move_all_customers(p_from_owner_id uuid, p_to_owner_id uuid, p_reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
  v_reason text := public.require_text(p_reason, 'Give a reason for moving the customers.');
  v_customer uuid;
  v_count integer := 0;
begin
  if p_from_owner_id = p_to_owner_id then
    raise exception 'Choose a different person to move the customers to.' using errcode = '23514';
  end if;
  for v_customer in
    select id from public.customers where dealer_id = p.dealer_id and owner_id = p_from_owner_id and deleted_at is null
  loop
    perform public.move_customer_internal(p, v_customer, p_to_owner_id, v_reason);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Logging of dealer and user changes
-- ---------------------------------------------------------------------------

create or replace function public.log_dealer_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.id, 'dealer_created', 'dealer', new.id,
      format('Dealer %s created; subscription %s to %s', new.name,
             to_char(new.subscription_start, 'DD/MM/YYYY'), to_char(new.subscription_end, 'DD/MM/YYYY')));
  elsif (new.subscription_start, new.subscription_end, new.suspended, new.executive_limit, new.is_trial)
        is distinct from (old.subscription_start, old.subscription_end, old.suspended, old.executive_limit, old.is_trial) then
    perform public.log_activity(new.id, 'subscription_changed', 'dealer', new.id,
      format('Subscription changed: %s to %s, executive limit %s%s',
             to_char(new.subscription_start, 'DD/MM/YYYY'), to_char(new.subscription_end, 'DD/MM/YYYY'),
             new.executive_limit, case when new.suspended then ', suspended' else '' end));
  end if;
  return null;
end $$;
create trigger dealers_log after insert or update on public.dealers
  for each row execute function public.log_dealer_change();

create or replace function public.log_profile_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.role <> 'master' then
    perform public.log_activity(new.dealer_id, 'user_added', 'profile', new.id,
      format('%s added as %s', new.full_name, new.role), '{}', new.created_by);
  elsif tg_op = 'UPDATE' and new.active is distinct from old.active then
    perform public.log_activity(new.dealer_id, case when new.active then 'user_enabled' else 'user_disabled' end,
      'profile', new.id, format('%s %s', new.full_name, case when new.active then 're-enabled' else 'disabled' end));
  end if;
  return null;
end $$;
create trigger profiles_log after insert or update of active on public.profiles
  for each row execute function public.log_profile_change();

-- ---------------------------------------------------------------------------
-- Function privileges. Postgres lets everyone run new functions by default, so
-- take that away and grant only what the app needs.
-- (Every later migration that adds functions must repeat this pattern.)
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

-- helpers used inside policies and triggers, evaluated as the calling user
grant execute on function
  public.today_ist(), public.is_client_call(), public.my_role(), public.my_dealer_id(),
  public.is_master(), public.is_admin(), public.subscription_status(uuid), public.dealer_access(uuid),
  public.can_read_dealer(uuid), public.can_write_dealer(uuid),
  public.can_read_owned(uuid, uuid), public.can_write_owned(uuid, uuid),
  public.is_active_staff(uuid, uuid), public.clean_text(text), public.clean_colour(text)
to authenticated;

-- actions the app calls
grant execute on function
  public.record_login(), public.master_open_dealer(uuid),
  public.create_model(uuid, text, jsonb), public.set_model_services(uuid, jsonb),
  public.check_customer_mobile(text),
  public.log_enquiry_follow_up(uuid, text, text, date, text),
  public.create_booking(uuid, uuid, text, date, uuid, text),
  public.block_vehicle(uuid, uuid), public.release_vehicle(uuid, text), public.cancel_booking(uuid, text),
  public.record_retail(uuid, text, date), public.save_insurance(uuid, text, text, date), public.save_registration(uuid, text),
  public.log_service_follow_up(uuid, text, text, date, date, integer, text),
  public.move_customer(uuid, uuid, text), public.move_all_customers(uuid, uuid, text)
to authenticated;

-- the create-user Edge Function (service role) writes the log itself
grant execute on function public.log_activity(uuid, text, text, uuid, text, jsonb, uuid) to service_role;
