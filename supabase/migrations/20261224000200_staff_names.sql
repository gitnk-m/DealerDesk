-- DealerDesk · Version 2, step 1: staff names
--
-- The Admin keeps a list of the people who work here. They are names only, without logins. Whoever
-- adds an enquiry or a booking picks who handled it. Hiding a name keeps it on past records.

create table public.staff_names (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.dealers (id),
  name text not null check (char_length(name) between 2 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz,
  version integer not null default 1,
  unique (id, dealer_id)
);
comment on table public.staff_names is 'People who handle enquiries and bookings. Names only: they have no login.';
create unique index staff_names_name_uq on public.staff_names (dealer_id, lower(name)) where deleted_at is null;

create function public.prepare_staff_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := public.clean_text(new.name);
  return new;
end $$;
create trigger staff_names_guard before update on public.staff_names
  for each row execute function public.guard_columns('id', 'dealer_id');
create trigger staff_names_prepare before insert or update on public.staff_names
  for each row execute function public.prepare_staff_name();
create trigger staff_names_touch before insert or update on public.staff_names
  for each row execute function public.touch_row();

alter table public.staff_names enable row level security;
create policy staff_names_select on public.staff_names for select to authenticated using (public.can_read_dealer(dealer_id));
create policy staff_names_insert on public.staff_names for insert to authenticated with check (public.can_write_area(dealer_id, 'settings'));
create policy staff_names_update on public.staff_names for update to authenticated using (public.can_write_area(dealer_id, 'settings'));
revoke all on public.staff_names from anon, authenticated;
grant select, insert on public.staff_names to authenticated;
grant update (name, deleted_at) on public.staff_names to authenticated;

-- ============================================================ Who handled each enquiry and booking

alter table public.enquiries add column staff_name_id uuid,
  add constraint enquiries_staff_name_fkey foreign key (staff_name_id, dealer_id) references public.staff_names (id, dealer_id);
alter table public.bookings add column staff_name_id uuid,
  add constraint bookings_staff_name_fkey foreign key (staff_name_id, dealer_id) references public.staff_names (id, dealer_id);
create index enquiries_staff_name_idx on public.enquiries (staff_name_id);
create index bookings_staff_name_idx on public.bookings (staff_name_id);
grant update (staff_name_id) on public.enquiries to authenticated;
grant update (staff_name_id) on public.bookings to authenticated;

/* A newly picked name must be on the dealer's list, and not hidden. */
create function public.check_staff_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.staff_name_id is not null
     and (tg_op = 'INSERT' or new.staff_name_id is distinct from old.staff_name_id)
     and not exists (select 1 from public.staff_names s
                      where s.id = new.staff_name_id and s.dealer_id = new.dealer_id and s.deleted_at is null) then
    raise exception 'Choose a name from your staff list.' using errcode = '23503';
  end if;
  return new;
end $$;
create trigger enquiries_staff_name before insert or update of staff_name_id on public.enquiries
  for each row execute function public.check_staff_name();
create trigger bookings_staff_name before insert or update of staff_name_id on public.bookings
  for each row execute function public.check_staff_name();

-- ============================================================ New enquiry and booking take the staff name

drop function public.create_enquiry(uuid, jsonb, uuid, uuid, text, text, date);
drop function public.create_booking(uuid, uuid, text, date, uuid, text);

create or replace function public.create_enquiry(p_customer_id uuid, p_customer jsonb, p_model_id uuid, p_variant_id uuid, p_colour text, p_source text, p_next_follow_up_on date, p_staff_name_id uuid default null) returns uuid
language plpgsql set search_path = '' as $$
declare
  p public.profiles := public.require_can('enquiries');
  v_customer uuid := p_customer_id;
  v_mobile text;
  v_id uuid;
begin
  if p_model_id is null or not exists (
    select 1 from public.models where id = p_model_id and dealer_id = p.dealer_id and deleted_at is null
  ) then
    raise exception 'Choose the model the customer is interested in.' using errcode = '23514';
  end if;
  if p_source is null or p_source not in ('walk_in', 'phone', 'referral', 'other') then
    raise exception 'Choose how the customer came to you.' using errcode = '23514';
  end if;
  if p_next_follow_up_on is null or p_next_follow_up_on < public.today_ist() then
    raise exception 'Pick the date of the first follow-up (today or later).' using errcode = '23514';
  end if;

  if v_customer is null then
    v_mobile := regexp_replace(coalesce(p_customer ->> 'mobile', ''), '\D', '', 'g');
    if v_mobile !~ '^[6-9][0-9]{9}$' then
      raise exception 'Enter a 10-digit mobile number.' using errcode = '23514';
    end if;
    if char_length(public.clean_text(coalesce(p_customer ->> 'name', ''))) < 2 then
      raise exception 'Enter the customer''s name.' using errcode = '23514';
    end if;
    begin
      insert into public.customers (dealer_id, owner_id, name, mobile, address, notes)
      values (p.dealer_id, p.id, p_customer ->> 'name', v_mobile,
              nullif(public.clean_text(p_customer ->> 'address'), ''), nullif(trim(p_customer ->> 'notes'), ''))
      returning id into v_customer;
    exception when unique_violation then
      raise exception 'A customer with this mobile number is already on your list.' using errcode = '23505';
    end;
  end if;

  insert into public.enquiries (dealer_id, customer_id, model_id, variant_id, colour, source, next_follow_up_on, staff_name_id)
  values (p.dealer_id, v_customer, p_model_id, p_variant_id, nullif(trim(p_colour), ''), p_source, p_next_follow_up_on, p_staff_name_id)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.create_booking(p_enquiry_id uuid, p_variant_id uuid, p_colour text, p_expected_delivery_on date default null, p_vehicle_id uuid default null, p_note text default null, p_staff_name_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('bookings');
  e public.enquiries;
  v_colour text := public.clean_colour(p_colour);
  v_id uuid;
begin
  select * into e from public.enquiries where id = p_enquiry_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, e.dealer_id);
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

  insert into public.bookings (dealer_id, customer_id, owner_id, enquiry_id, variant_id, colour, expected_delivery_on, staff_name_id, created_by)
  values (e.dealer_id, e.customer_id, e.owner_id, e.id, p_variant_id, v_colour, p_expected_delivery_on, p_staff_name_id, p.id)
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

drop function public.assert_can_act(public.profiles, uuid, uuid);

revoke execute on function
  public.prepare_staff_name(), public.check_staff_name(),
  public.create_enquiry(uuid, jsonb, uuid, uuid, text, text, date, uuid),
  public.create_booking(uuid, uuid, text, date, uuid, text, uuid)
from public, anon, authenticated;
grant execute on function
  public.create_enquiry(uuid, jsonb, uuid, uuid, text, text, date, uuid),
  public.create_booking(uuid, uuid, text, date, uuid, text, uuid)
to authenticated;
