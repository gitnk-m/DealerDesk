-- DealerDesk · Customer and nominee details taken at retail.
--
-- On the customer (kept for their next purchase): address with a separate pincode, guardian (S/O, D/O, W/O or C/O
-- and a name), date of birth (18 or older), Aadhaar (12 digits, checksum checked, stored in full), PAN (optional)
-- and a secondary mobile (optional).
-- On the sale: nominee for the insurance (name, relation, date of birth) and the RTO office code, like TN25.
-- A new retail needs all of them except PAN and the secondary mobile. Sales recorded before this change have none
-- and show "Details missing" until someone adds them with save_sale_details.
-- Once a sale has an RTO code, its registration number must start with that code.
-- Aadhaar and PAN never go into the activity log or notifications.

-- ---------------------------------------------------------------------------
-- Aadhaar check digit (Verhoeff). A typing slip in any one digit, or two digits swapped, fails the check.
-- ---------------------------------------------------------------------------

create or replace function public.aadhaar_ok(p text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  d constant text := '0123456789' || '1234067895' || '2340178956' || '3401289567' || '4012395678'
                   || '5987604321' || '6598710432' || '7659821043' || '8765932104' || '9876543210';
  pm constant text := '0123456789' || '1576283094' || '5803796142' || '8916043527'
                    || '9453126870' || '4286573901' || '2793806415' || '7046913258';
  c integer := 0;
  n integer;
begin
  if p is null then
    return null; -- no number: nothing to check (a table check passes on null)
  end if;
  if p !~ '^[2-9][0-9]{11}$' then
    return false;
  end if;
  for i in 0..11 loop
    n := substr(p, 12 - i, 1)::integer;
    c := substr(d, c * 10 + substr(pm, (i % 8) * 10 + n + 1, 1)::integer + 1, 1)::integer;
  end loop;
  return c = 0;
end $$;

-- ---------------------------------------------------------------------------
-- New columns
-- ---------------------------------------------------------------------------

alter table public.customers
  add column pincode           text check (pincode ~ '^[1-9][0-9]{5}$'),
  add column guardian_relation text check (guardian_relation in ('S/O', 'D/O', 'W/O', 'C/O')),
  add column guardian_name     text check (char_length(guardian_name) between 2 and 120),
  add column dob               date check (dob >= date '1900-01-01'),
  add column aadhaar           text check (public.aadhaar_ok(aadhaar)),
  add column pan               text check (pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  add column alt_mobile        text check (alt_mobile ~ '^[6-9][0-9]{9}$'),
  add constraint customers_guardian_pair check ((guardian_relation is null) = (guardian_name is null)),
  add constraint customers_alt_mobile_differs check (alt_mobile is null or alt_mobile <> mobile);

alter table public.retails
  add column nominee_name      text check (char_length(nominee_name) between 2 and 120),
  add column nominee_relation  text check (nominee_relation in ('Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Other')),
  add column nominee_dob       date check (nominee_dob >= date '1900-01-01'),
  add column rto_code          text check (rto_code ~ '^[A-Z]{2}[0-9]{1,2}$'),
  add constraint retails_nominee_complete check (
    (nominee_name is null and nominee_relation is null and nominee_dob is null)
    or (nominee_name is not null and nominee_relation is not null and nominee_dob is not null));

-- Clean the new customer fields on every write, and keep dates of birth sensible.
create or replace function public.clean_customer() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := public.clean_text(new.name);
  new.address := public.clean_text(new.address);
  new.pincode := public.clean_text(new.pincode);
  new.guardian_relation := public.clean_text(new.guardian_relation);
  new.guardian_name := public.clean_text(new.guardian_name);
  new.aadhaar := nullif(regexp_replace(coalesce(new.aadhaar, ''), '\s', '', 'g'), '');
  new.pan := upper(public.clean_text(new.pan));
  new.alt_mobile := public.clean_text(new.alt_mobile);
  if new.dob is not null and new.dob > (public.today_ist() - interval '18 years')::date then
    raise exception 'The customer must be at least 18 years old. Check the date of birth.' using errcode = '23514';
  end if;
  if new.aadhaar is not null and not public.aadhaar_ok(new.aadhaar) then
    raise exception 'This Aadhaar number isn''t valid. Check the 12 digits.' using errcode = '23514';
  end if;
  return new;
end $$;

-- Owner or admin may also correct the new customer fields directly (Edit customer).
grant update (pincode, guardian_relation, guardian_name, dob, aadhaar, pan, alt_mobile) on public.customers to authenticated;

-- ---------------------------------------------------------------------------
-- Check and save a sale's details: customer fields on the customer, nominee and RTO on the sale.
-- Internal: called by record_retail and save_sale_details, which have already checked the caller.
-- d keys: address, pincode, guardian_relation, guardian_name, dob, aadhaar, pan, alt_mobile,
--         nominee_name, nominee_relation, nominee_dob, rto_code (dates as YYYY-MM-DD).
-- ---------------------------------------------------------------------------

create or replace function public.detail_date(p text, p_message text) returns date
language plpgsql immutable set search_path = '' as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception '%', p_message using errcode = '23514';
  end if;
  return p::date;
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception '%', p_message using errcode = '23514';
end $$;

create or replace function public.apply_sale_details(p_retail_id uuid, d jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  r public.retails;
  c public.customers;
  v_address text := public.require_text(d ->> 'address', 'Enter the customer''s address.');
  v_pincode text := coalesce(public.clean_text(d ->> 'pincode'), '');
  v_grel text := coalesce(d ->> 'guardian_relation', '');
  v_gname text := public.require_text(d ->> 'guardian_name', 'Enter the father''s, husband''s or guardian''s name.');
  v_dob date := public.detail_date(d ->> 'dob', 'Enter the customer''s date of birth.');
  v_aadhaar text := regexp_replace(coalesce(d ->> 'aadhaar', ''), '\s', '', 'g');
  v_pan text := upper(public.clean_text(d ->> 'pan'));
  v_alt text := public.clean_text(d ->> 'alt_mobile');
  v_nname text := public.require_text(d ->> 'nominee_name', 'Enter the nominee''s name.');
  v_nrel text := coalesce(d ->> 'nominee_relation', '');
  v_ndob date := public.detail_date(d ->> 'nominee_dob', 'Enter the nominee''s date of birth.');
  v_rto text := upper(regexp_replace(coalesce(d ->> 'rto_code', ''), '[\s-]', '', 'g'));
begin
  if d is null or jsonb_typeof(d) <> 'object' then
    raise exception 'Fill in the customer and nominee details.' using errcode = '23514';
  end if;
  select * into r from public.retails where id = p_retail_id;
  select * into c from public.customers where id = r.customer_id;

  if v_pincode !~ '^[1-9][0-9]{5}$' then
    raise exception 'Enter the 6-digit pincode.' using errcode = '23514';
  end if;
  if v_grel not in ('S/O', 'D/O', 'W/O', 'C/O') then
    raise exception 'Choose S/O, D/O, W/O or C/O.' using errcode = '23514';
  end if;
  if v_dob < date '1900-01-01' then
    raise exception 'Check the customer''s date of birth.' using errcode = '23514';
  end if;
  if not public.aadhaar_ok(v_aadhaar) then
    raise exception 'Enter a valid 12-digit Aadhaar number.' using errcode = '23514';
  end if;
  if v_pan is not null and v_pan !~ '^[A-Z]{5}[0-9]{4}[A-Z]$' then
    raise exception 'Enter a valid PAN, like ABCDE1234F, or leave it empty.' using errcode = '23514';
  end if;
  if v_alt is not null and v_alt !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a 10-digit secondary mobile number, or leave it empty.' using errcode = '23514';
  end if;
  if v_alt = c.mobile then
    raise exception 'The secondary mobile must be different from the main mobile.' using errcode = '23514';
  end if;
  if v_nrel not in ('Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Other') then
    raise exception 'Choose the nominee''s relation to the customer.' using errcode = '23514';
  end if;
  if v_ndob < date '1900-01-01' or v_ndob > public.today_ist() then
    raise exception 'Check the nominee''s date of birth.' using errcode = '23514';
  end if;
  if v_rto !~ '^[A-Z]{2}[0-9]{1,2}$' then
    raise exception 'Enter the RTO office code, like TN25.' using errcode = '23514';
  end if;
  if r.registration_no is not null and left(r.registration_no, length(v_rto)) <> v_rto then
    raise exception 'Registration number % doesn''t start with RTO code %.', r.registration_no, v_rto using errcode = '23514';
  end if;

  update public.customers
     set address = v_address, pincode = v_pincode, guardian_relation = v_grel, guardian_name = v_gname,
         dob = v_dob, aadhaar = v_aadhaar, pan = v_pan, alt_mobile = v_alt
   where id = c.id;
  update public.retails
     set nominee_name = public.clean_text(v_nname), nominee_relation = v_nrel, nominee_dob = v_ndob, rto_code = v_rto
   where id = r.id;
end $$;

-- ---------------------------------------------------------------------------
-- Retail: the same as before, plus the details (required).
-- ---------------------------------------------------------------------------

drop function public.record_retail(uuid, text, date, text, uuid);

create or replace function public.record_retail(
  p_booking_id uuid, p_invoice_no text, p_retail_date date, p_payment_method text,
  p_financier_id uuid default null, p_details jsonb default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  b public.bookings;
  v public.vehicles;
  v_invoice text := upper(public.require_text(p_invoice_no, 'Enter the invoice number.'));
  v_financier text;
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

-- ---------------------------------------------------------------------------
-- Add or correct a sale's details later: the sale's executive or the admin, while the sale is active.
-- ---------------------------------------------------------------------------

create or replace function public.save_sale_details(p_retail_id uuid, p_details jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  r public.retails;
  v_first boolean;
begin
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_can_act(p, r.dealer_id, r.owner_id);
  if r.status <> 'active' then
    raise exception 'This sale was returned by the customer and can''t be changed.' using errcode = '23514';
  end if;
  v_first := r.nominee_name is null;
  perform public.apply_sale_details(r.id, p_details);
  perform public.log_activity(r.dealer_id, 'sale_details_saved', 'retail', r.id,
    case when v_first then 'Customer and nominee details added' else 'Customer and nominee details changed' end);
end $$;

-- ---------------------------------------------------------------------------
-- Registration: once the sale has an RTO code, the number must start with it.
-- ---------------------------------------------------------------------------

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
  if r.rto_code is not null and left(v_reg, length(r.rto_code)) <> r.rto_code then
    raise exception 'The registration number must start with the RTO code %.', r.rto_code using errcode = '23514';
  end if;
  if exists (select 1 from public.retails where dealer_id = r.dealer_id and registration_no = v_reg) then
    raise exception 'Registration number % is already used for another vehicle.', v_reg using errcode = '23505';
  end if;
  update public.retails set registration_no = v_reg, paperwork_status = 'complete' where id = r.id;
  perform public.log_activity(r.dealer_id, 'registration_saved', 'retail', r.id, format('Registration number %s saved', v_reg));
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges: nothing runs unless granted
-- ---------------------------------------------------------------------------

revoke execute on function
  public.aadhaar_ok(text), public.clean_customer(), public.detail_date(text, text), public.apply_sale_details(uuid, jsonb),
  public.record_retail(uuid, text, date, text, uuid, jsonb), public.save_sale_details(uuid, jsonb),
  public.save_registration(uuid, text)
from public, anon, authenticated;
-- aadhaar_ok runs inside a table check, so it must be callable by anyone who writes a customer.
grant execute on function public.aadhaar_ok(text) to authenticated;
grant execute on function
  public.record_retail(uuid, text, date, text, uuid, jsonb), public.save_sale_details(uuid, jsonb),
  public.save_registration(uuid, text)
to authenticated;
