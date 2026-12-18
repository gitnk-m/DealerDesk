-- DealerDesk · 0300 · Customers, enquiries, stock, bookings, retail, services
-- See docs/WORKFLOW.md sections 3 to 7 and 10.
--
-- Ownership: every customer belongs to one owner (an executive, or an admin).
-- Enquiries, bookings, retails, services and follow-ups copy the customer's owner,
-- so an executive only ever sees their own customers' records. Only an admin can
-- move a customer to another owner (move_customer, in 0400_actions).

-- ---------------------------------------------------------------------------
-- Shared trigger functions
-- ---------------------------------------------------------------------------

-- NOTE: trigger functions that call is_client_call() must NOT be security definer,
-- or they would always see the definer's role instead of the caller's.

-- Is this user an active admin or executive of the dealer? (definer: reads all profiles)
create or replace function public.is_active_staff(p_user_id uuid, p_dealer_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
     where p.id = p_user_id and p.dealer_id = p_dealer_id
       and p.role in ('admin', 'executive') and p.active and p.deleted_at is null
  )
$$;

-- Owner must be an active admin or executive of the same dealer. Executives can only
-- create customers for themselves.
create or replace function public.check_customer_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id is null then
    new.owner_id := auth.uid();
  end if;
  if not public.is_active_staff(new.owner_id, new.dealer_id) then
    raise exception 'The owner must be an active admin or executive of this dealership.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and public.is_client_call() and public.my_role() = 'executive' and new.owner_id <> auth.uid() then
    raise exception 'You can only add customers for yourself.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Child records take dealer and owner from their customer, so they can't be spoofed.
-- Runs as the caller: an executive can't attach anything to a customer they can't see.
create or replace function public.inherit_from_customer() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_owner uuid;
  v_dealer uuid;
begin
  select owner_id, dealer_id into v_owner, v_dealer
    from public.customers where id = new.customer_id and deleted_at is null;
  if v_owner is null then
    raise exception 'Customer not found.' using errcode = '23503';
  end if;
  new.owner_id := v_owner;
  new.dealer_id := v_dealer;
  return new;
end $$;

-- Tidy free text: trim and collapse spaces. Colours also get Title Case, so
-- "pearl  white" and "PEARL WHITE" are the same colour.
create or replace function public.clean_text(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(trim(p), '\s+', ' ', 'g'), '')
$$;
create or replace function public.clean_colour(p text) returns text
language sql immutable set search_path = '' as $$
  select initcap(public.clean_text(p))
$$;

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  dealer_id   uuid not null references public.dealers (id),
  owner_id    uuid not null default auth.uid(),
  name        text not null check (char_length(name) between 2 and 120),
  mobile      text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  address     text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  deleted_at  timestamptz,
  version     integer not null default 1,
  unique (id, dealer_id),
  foreign key (owner_id, dealer_id) references public.profiles (id, dealer_id)
);
create unique index customers_mobile_uq on public.customers (dealer_id, mobile) where deleted_at is null;
create index customers_owner_idx on public.customers (owner_id) where deleted_at is null;

create or replace function public.clean_customer() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := public.clean_text(new.name);
  new.address := public.clean_text(new.address);
  return new;
end $$;

create trigger customers_clean before insert or update on public.customers
  for each row execute function public.clean_customer();
create trigger customers_owner before insert or update of owner_id, dealer_id on public.customers
  for each row execute function public.check_customer_owner();

-- ---------------------------------------------------------------------------
-- Enquiries and follow-ups
-- ---------------------------------------------------------------------------

create table public.enquiries (
  id                 uuid primary key default gen_random_uuid(),
  dealer_id          uuid not null references public.dealers (id),
  customer_id        uuid not null,
  owner_id           uuid not null,
  model_id           uuid not null,
  variant_id         uuid,
  colour             text,
  source             text not null default 'walk_in' check (source in ('walk_in', 'phone', 'referral', 'other')),
  status             text not null default 'open' check (status in ('open', 'booked', 'lost')),
  lost_reason        text,
  next_follow_up_on  date,
  closed_at          timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid,
  deleted_at         timestamptz,
  version            integer not null default 1,
  unique (id, dealer_id),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  foreign key (owner_id, dealer_id) references public.profiles (id, dealer_id),
  foreign key (model_id, dealer_id) references public.models (id, dealer_id),
  foreign key (variant_id, dealer_id) references public.variants (id, dealer_id),
  check (status <> 'open' or next_follow_up_on is not null),
  check (status <> 'lost' or lost_reason is not null)
);
create index enquiries_owner_due_idx on public.enquiries (owner_id, next_follow_up_on) where status = 'open' and deleted_at is null;
create index enquiries_customer_idx on public.enquiries (customer_id);

create or replace function public.prepare_enquiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.colour := public.clean_colour(new.colour);
  if tg_op = 'INSERT' and public.is_client_call() then
    new.status := 'open';
    new.lost_reason := null;
    new.closed_at := null;
  end if;
  if new.variant_id is not null and not exists (
    select 1 from public.variants v where v.id = new.variant_id and v.model_id = new.model_id
  ) then
    raise exception 'The variant doesn''t belong to the chosen model.' using errcode = '23514';
  end if;
  if public.is_client_call() and tg_op = 'UPDATE' and old.status <> 'open' then
    raise exception 'This enquiry is closed and can''t be changed.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger enquiries_inherit before insert on public.enquiries
  for each row execute function public.inherit_from_customer();
create trigger enquiries_prepare before insert or update on public.enquiries
  for each row execute function public.prepare_enquiry();

-- One row per call or visit. Append-only, written through log_*_follow_up actions.
create table public.follow_ups (
  id                 uuid primary key default gen_random_uuid(),
  dealer_id          uuid not null references public.dealers (id),
  customer_id        uuid not null,
  owner_id           uuid not null,
  enquiry_id         uuid,
  service_id         uuid,
  outcome            text not null,
  note               text not null check (char_length(note) between 1 and 2000),
  next_follow_up_on  date,
  created_at         timestamptz not null default now(),
  created_by         uuid default auth.uid(),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  foreign key (enquiry_id, dealer_id) references public.enquiries (id, dealer_id),
  check (num_nonnulls(enquiry_id, service_id) = 1)
);
create index follow_ups_enquiry_idx on public.follow_ups (enquiry_id, created_at desc);
create index follow_ups_service_idx on public.follow_ups (service_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Vehicles (stock). Only vehicles that are in the showroom; no transit status.
-- ---------------------------------------------------------------------------

create table public.vehicles (
  id           uuid primary key default gen_random_uuid(),
  dealer_id    uuid not null references public.dealers (id),
  variant_id   uuid not null,
  colour       text not null,
  chassis_no   text not null check (chassis_no ~ '^[A-Z0-9]{17}$'),
  engine_no    text not null check (engine_no ~ '^[A-Z0-9]{5,20}$'),
  received_on  date not null default public.today_ist(),
  status       text not null default 'in_stock' check (status in ('in_stock', 'blocked', 'retailed')),
  booking_id   uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid,
  deleted_at   timestamptz,
  version      integer not null default 1,
  unique (id, dealer_id),
  foreign key (variant_id, dealer_id) references public.variants (id, dealer_id),
  check ((status = 'in_stock') = (booking_id is null))
);
create unique index vehicles_chassis_uq on public.vehicles (dealer_id, chassis_no) where deleted_at is null;
create unique index vehicles_engine_uq on public.vehicles (dealer_id, engine_no) where deleted_at is null;
create index vehicles_match_idx on public.vehicles (dealer_id, variant_id, lower(colour)) where status = 'in_stock' and deleted_at is null;

create or replace function public.prepare_vehicle() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.colour := public.clean_colour(new.colour);
  new.chassis_no := upper(regexp_replace(new.chassis_no, '[\s-]', '', 'g'));
  new.engine_no := upper(regexp_replace(new.engine_no, '[\s-]', '', 'g'));
  if new.colour is null then
    raise exception 'Enter the colour.' using errcode = '23514';
  end if;
  if public.is_client_call() then
    if tg_op = 'INSERT' then
      new.status := 'in_stock';
      new.booking_id := null;
    elsif old.status <> 'in_stock' then
      raise exception 'Only vehicles in stock can be edited.' using errcode = '42501';
    end if;
    if new.received_on > public.today_ist() then
      raise exception 'The received date can''t be in the future.' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger vehicles_prepare before insert or update on public.vehicles
  for each row execute function public.prepare_vehicle();

-- ---------------------------------------------------------------------------
-- Bookings. No money in this version: no amounts anywhere.
-- ---------------------------------------------------------------------------

create table public.bookings (
  id                    uuid primary key default gen_random_uuid(),
  dealer_id             uuid not null references public.dealers (id),
  customer_id           uuid not null,
  owner_id              uuid not null,
  enquiry_id            uuid,
  variant_id            uuid not null,
  colour                text not null,
  booked_on             date not null default public.today_ist(),
  expected_delivery_on  date,
  status                text not null default 'needs_vehicle'
                        check (status in ('needs_vehicle', 'vehicle_blocked', 'retailed', 'cancelled')),
  vehicle_id            uuid,
  cancel_reason         text,
  cancelled_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  created_by            uuid,
  deleted_at            timestamptz,
  version               integer not null default 1,
  unique (id, dealer_id),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  foreign key (owner_id, dealer_id) references public.profiles (id, dealer_id),
  foreign key (enquiry_id, dealer_id) references public.enquiries (id, dealer_id),
  foreign key (variant_id, dealer_id) references public.variants (id, dealer_id),
  foreign key (vehicle_id, dealer_id) references public.vehicles (id, dealer_id),
  check ((status in ('vehicle_blocked', 'retailed')) = (vehicle_id is not null)),
  check (status <> 'cancelled' or cancel_reason is not null)
);
create unique index bookings_vehicle_uq on public.bookings (vehicle_id) where status in ('vehicle_blocked', 'retailed');
create index bookings_needs_vehicle_idx on public.bookings (dealer_id, variant_id, lower(colour)) where status = 'needs_vehicle';
create index bookings_owner_idx on public.bookings (owner_id, status);

alter table public.vehicles
  add constraint vehicles_booking_fk foreign key (booking_id, dealer_id) references public.bookings (id, dealer_id);

-- ---------------------------------------------------------------------------
-- Retails: one per sold vehicle, with its insurance and registration (typed in, no uploads).
-- ---------------------------------------------------------------------------

create table public.retails (
  id                uuid primary key default gen_random_uuid(),
  dealer_id         uuid not null references public.dealers (id),
  booking_id        uuid not null unique,
  vehicle_id        uuid not null unique,
  customer_id       uuid not null,
  owner_id          uuid not null,
  invoice_no        text not null check (char_length(invoice_no) between 1 and 40),
  retail_date       date not null,
  paperwork_status  text not null default 'insurance_pending'
                    check (paperwork_status in ('insurance_pending', 'registration_pending', 'complete')),
  insurer           text,
  policy_no         text,
  insurance_start   date,
  registration_no   text check (registration_no is null or registration_no ~ '^[A-Z0-9]{6,12}$'),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid,
  deleted_at        timestamptz,
  version           integer not null default 1,
  unique (id, dealer_id),
  foreign key (booking_id, dealer_id) references public.bookings (id, dealer_id),
  foreign key (vehicle_id, dealer_id) references public.vehicles (id, dealer_id),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  foreign key (owner_id, dealer_id) references public.profiles (id, dealer_id),
  check (paperwork_status = 'insurance_pending' or (insurer is not null and policy_no is not null and insurance_start is not null)),
  check ((paperwork_status = 'complete') = (registration_no is not null))
);
create unique index retails_invoice_uq on public.retails (dealer_id, upper(invoice_no));
create unique index retails_registration_uq on public.retails (dealer_id, registration_no) where registration_no is not null;
create index retails_paperwork_idx on public.retails (owner_id, paperwork_status) where paperwork_status <> 'complete';

-- ---------------------------------------------------------------------------
-- Vehicle services, generated at retail from the model's schedule.
-- Status (upcoming / due / overdue) is worked out from today's date in the view
-- below, so no nightly job is needed. done / skipped are stored as the outcome.
-- ---------------------------------------------------------------------------

create table public.vehicle_services (
  id                 uuid primary key default gen_random_uuid(),
  dealer_id          uuid not null references public.dealers (id),
  retail_id          uuid not null,
  vehicle_id         uuid not null,
  customer_id        uuid not null,
  owner_id           uuid not null,
  seq                integer not null,
  name               text not null,
  service_type       text not null check (service_type in ('free', 'paid')),
  due_on             date not null,
  due_after_km       integer,
  outcome            text check (outcome in ('done', 'skipped')),
  done_on            date,
  km_reading         integer check (km_reading is null or km_reading between 0 and 1000000),
  skip_reason        text,
  next_follow_up_on  date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid,
  deleted_at         timestamptz,
  version            integer not null default 1,
  unique (id, dealer_id),
  foreign key (retail_id, dealer_id) references public.retails (id, dealer_id),
  foreign key (vehicle_id, dealer_id) references public.vehicles (id, dealer_id),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  foreign key (owner_id, dealer_id) references public.profiles (id, dealer_id),
  check (outcome is distinct from 'done' or done_on is not null),
  check (outcome is distinct from 'skipped' or skip_reason is not null)
);
create index vehicle_services_owner_due_idx on public.vehicle_services (owner_id, due_on) where outcome is null and deleted_at is null;
create index vehicle_services_vehicle_idx on public.vehicle_services (vehicle_id, seq);

alter table public.follow_ups
  add constraint follow_ups_service_fk foreign key (service_id, dealer_id) references public.vehicle_services (id, dealer_id);

create view public.vehicle_services_view with (security_invoker = true) as
select
  s.*,
  case
    when s.outcome is not null then s.outcome
    when public.today_ist() > s.due_on then 'overdue'
    when public.today_ist() >= s.due_on - d.service_reminder_days then 'due'
    else 'upcoming'
  end as status
from public.vehicle_services s
join public.dealers d on d.id = s.dealer_id;

-- ---------------------------------------------------------------------------
-- Timestamps, guards and stock-arrival notifications
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['customers', 'enquiries', 'vehicles', 'bookings', 'retails', 'vehicle_services'] loop
    execute format('create trigger %1$s_touch before insert or update on public.%1$s for each row execute function public.touch_row()', t);
  end loop;
end $$;

create trigger customers_guard before update on public.customers
  for each row execute function public.guard_columns('id', 'dealer_id', 'owner_id', 'deleted_at');
create trigger enquiries_guard before update on public.enquiries
  for each row execute function public.guard_columns('id', 'dealer_id', 'customer_id', 'owner_id', 'status', 'lost_reason', 'closed_at', 'deleted_at');
create trigger vehicles_guard before update on public.vehicles
  for each row execute function public.guard_columns('id', 'dealer_id', 'status', 'booking_id', 'deleted_at');
create trigger bookings_guard before update on public.bookings
  for each row execute function public.guard_columns('id', 'dealer_id', 'customer_id', 'owner_id', 'enquiry_id', 'variant_id', 'colour', 'status', 'vehicle_id', 'cancel_reason', 'cancelled_at', 'deleted_at');

-- Follow-ups and the activity log never change once written.
create or replace function public.follow_ups_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.owner_id <> old.owner_id
     and (to_jsonb(new) - 'owner_id') = (to_jsonb(old) - 'owner_id') and not public.is_client_call() then
    return new; -- the only change allowed: owner moved with the customer, by move_customer
  end if;
  raise exception 'Follow-up history can''t be changed or deleted.' using errcode = '42501';
end $$;
create trigger follow_ups_no_update before update or delete on public.follow_ups
  for each row execute function public.follow_ups_immutable();

-- An executive can only be disabled after their customers are moved to someone else.
create or replace function public.check_disable_executive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.active and not new.active and exists (
    select 1 from public.customers c where c.owner_id = old.id and c.deleted_at is null
  ) then
    raise exception 'Move this person''s customers to someone else before disabling them.' using errcode = 'P0001';
  end if;
  return new;
end $$;
-- named to run after profiles_guard_active (triggers fire in name order)
create trigger profiles_require_moved_customers before update of active on public.profiles
  for each row execute function public.check_disable_executive();

-- When a vehicle arrives, tell the owners of bookings waiting for that variant and colour.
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
    select bk.id, bk.owner_id, c.name as customer_name
      from public.bookings bk join public.customers c on c.id = bk.customer_id
     where bk.dealer_id = new.dealer_id and bk.status = 'needs_vehicle'
       and bk.variant_id = new.variant_id and lower(bk.colour) = lower(new.colour)
       and bk.deleted_at is null
  loop
    perform public.notify_with_admins(
      new.dealer_id, b.owner_id, 'vehicle_available',
      'Matching vehicle received',
      format('%s, %s (%s) is in stock for %s''s booking.', v_label, new.colour, new.chassis_no, b.customer_name),
      'booking', b.id
    );
  end loop;
  return null;
end $$;
create trigger vehicles_notify_matching after insert on public.vehicles
  for each row execute function public.notify_matching_bookings();

-- ---------------------------------------------------------------------------
-- Row Level Security and privileges
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['customers', 'enquiries', 'follow_ups', 'vehicles', 'bookings', 'retails', 'vehicle_services'] loop
    execute format('alter table public.%1$s enable row level security', t);
    execute format('revoke all on public.%1$s from anon, authenticated', t);
    execute format('grant select on public.%1$s to authenticated', t);
  end loop;
  foreach t in array array['customers', 'enquiries', 'follow_ups', 'bookings', 'retails', 'vehicle_services'] loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.can_read_owned(dealer_id, owner_id))', t);
  end loop;
end $$;
revoke all on public.vehicle_services_view from anon, authenticated;
grant select on public.vehicle_services_view to authenticated;

-- Customers: owner or admin adds and edits.
grant insert, update (name, mobile, address, notes) on public.customers to authenticated;
create policy customers_insert on public.customers for insert to authenticated
  with check (public.can_write_owned(dealer_id, owner_id));
create policy customers_update on public.customers for update to authenticated
  using (public.can_write_owned(dealer_id, owner_id));

-- Enquiries: owner or admin adds and edits open ones. Closing goes through actions.
grant insert, update (model_id, variant_id, colour, source, next_follow_up_on) on public.enquiries to authenticated;
create policy enquiries_insert on public.enquiries for insert to authenticated
  with check (public.can_write_owned(dealer_id, owner_id));
create policy enquiries_update on public.enquiries for update to authenticated
  using (public.can_write_owned(dealer_id, owner_id));

-- Vehicles: everyone in the dealership sees stock (to block a vehicle). Only admins add and edit.
-- A blocked or retailed vehicle shows its status only; the booking and customer stay private.
grant insert, update (variant_id, colour, chassis_no, engine_no, received_on) on public.vehicles to authenticated;
create policy vehicles_select on public.vehicles for select to authenticated
  using (public.can_read_dealer(dealer_id));
create policy vehicles_insert on public.vehicles for insert to authenticated
  with check (public.is_admin() and public.can_write_dealer(dealer_id));
create policy vehicles_update on public.vehicles for update to authenticated
  using (public.is_admin() and public.can_write_dealer(dealer_id));

-- Bookings: created and moved through actions; the owner can change the expected delivery date.
grant update (expected_delivery_on) on public.bookings to authenticated;
create policy bookings_update on public.bookings for update to authenticated
  using (public.can_write_owned(dealer_id, owner_id));
