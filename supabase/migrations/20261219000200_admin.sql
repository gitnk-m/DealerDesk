-- DealerDesk · Admin screens
-- 1. Vendors: who supplies the dealer's bikes. Every vehicle received names its vendor.
-- 2. Financiers: who funds customers' bikes. Retail records the payment method (cash / finance)
--    and, for finance, the financier. No amounts anywhere. See docs/WORKFLOW.md sections 3 and 6.
-- 3. user_list(): a dealer's logins with how many customers each one owns.

-- ---------------------------------------------------------------------------
-- Vendors and financiers (each dealer keeps their own lists)
-- ---------------------------------------------------------------------------

create table public.vendors (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  name            text not null check (char_length(name) between 2 and 120),
  contact_person  text check (contact_person is null or char_length(contact_person) <= 120),
  mobile          text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  city            text check (city is null or char_length(city) <= 80),
  gstin           text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  notes           text check (notes is null or char_length(notes) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid,
  deleted_at      timestamptz,
  version         integer not null default 1,
  unique (id, dealer_id)
);
create unique index vendors_name_uq on public.vendors (dealer_id, lower(name)) where deleted_at is null;

create table public.financiers (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  name            text not null check (char_length(name) between 2 and 120),
  contact_person  text check (contact_person is null or char_length(contact_person) <= 120),
  mobile          text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  city            text check (city is null or char_length(city) <= 80),
  notes           text check (notes is null or char_length(notes) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid,
  deleted_at      timestamptz,
  version         integer not null default 1,
  unique (id, dealer_id)
);
create unique index financiers_name_uq on public.financiers (dealer_id, lower(name)) where deleted_at is null;

-- Tidy typed text: single spaces, empty → null, GSTIN in capitals.
create or replace function public.prepare_partner() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.name := public.clean_text(new.name);
  new.contact_person := public.clean_text(new.contact_person);
  new.city := public.clean_text(new.city);
  new.notes := nullif(trim(new.notes), '');
  if tg_table_name = 'vendors' then
    new.gstin := upper(replace(public.clean_text(new.gstin), ' ', ''));
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['vendors', 'financiers'] loop
    execute format('create trigger %1$s_touch before insert or update on public.%1$s for each row execute function public.touch_row()', t);
    execute format('create trigger %1$s_prepare before insert or update on public.%1$s for each row execute function public.prepare_partner()', t);
    execute format('create trigger %1$s_guard before update on public.%1$s for each row execute function public.guard_columns(''id'', ''dealer_id'')', t);
    execute format('alter table public.%1$s enable row level security', t);
    execute format('revoke all on public.%1$s from anon, authenticated', t);
    execute format('grant select, insert on public.%1$s to authenticated', t);
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.can_read_dealer(dealer_id))', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.is_admin() and public.can_write_dealer(dealer_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.is_admin() and public.can_write_dealer(dealer_id))', t);
  end loop;
end $$;

grant update (name, contact_person, mobile, city, gstin, notes, deleted_at) on public.vendors to authenticated;
grant update (name, contact_person, mobile, city, notes, deleted_at) on public.financiers to authenticated;

-- ---------------------------------------------------------------------------
-- Every vehicle names its vendor
-- ---------------------------------------------------------------------------

alter table public.vehicles add column vendor_id uuid;
alter table public.vehicles add constraint vehicles_vendor_fk
  foreign key (vendor_id, dealer_id) references public.vendors (id, dealer_id);
-- Required from now on; NOT VALID leaves any vehicle saved before vendors existed alone.
alter table public.vehicles add constraint vehicles_vendor_required check (vendor_id is not null) not valid;
create index vehicles_vendor_idx on public.vehicles (vendor_id);
grant update (vendor_id) on public.vehicles to authenticated;

-- Clear messages, and no picking a vendor that has been hidden.
create or replace function public.check_vehicle_vendor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.vendor_id is not distinct from old.vendor_id then
    return new;
  end if;
  if new.vendor_id is null then
    raise exception 'Choose the vendor this vehicle came from.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.vendors v
                  where v.id = new.vendor_id and v.dealer_id = new.dealer_id and v.deleted_at is null) then
    raise exception 'Choose a vendor from your vendor list.' using errcode = '23503';
  end if;
  return new;
end $$;
create trigger vehicles_vendor_check before insert or update on public.vehicles
  for each row execute function public.check_vehicle_vendor();

-- ---------------------------------------------------------------------------
-- Retail: payment method and financier
-- ---------------------------------------------------------------------------

alter table public.retails add column payment_method text;
alter table public.retails add column financier_id uuid;
update public.retails set payment_method = 'cash' where payment_method is null; -- retails saved before this change
alter table public.retails alter column payment_method set not null;
alter table public.retails add constraint retails_payment_method_check check (payment_method in ('cash', 'finance'));
alter table public.retails add constraint retails_financier_fk
  foreign key (financier_id, dealer_id) references public.financiers (id, dealer_id);
alter table public.retails add constraint retails_financier_when_finance
  check ((payment_method = 'finance') = (financier_id is not null));

drop function public.record_retail(uuid, text, date);

create or replace function public.record_retail(
  p_booking_id uuid, p_invoice_no text, p_retail_date date, p_payment_method text, p_financier_id uuid default null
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
  if exists (select 1 from public.retails where dealer_id = b.dealer_id and upper(invoice_no) = v_invoice) then
    raise exception 'Invoice number % is already used.', v_invoice using errcode = '23505';
  end if;
  select * into v from public.vehicles where id = b.vehicle_id for update;

  insert into public.retails (dealer_id, booking_id, vehicle_id, customer_id, owner_id, invoice_no, retail_date,
                              payment_method, financier_id, created_by)
  values (b.dealer_id, b.id, v.id, b.customer_id, b.owner_id, v_invoice, p_retail_date,
          p_payment_method, p_financier_id, p.id)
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
    format('Retailed %s (invoice %s, %s); %s services scheduled', v.chassis_no, v_invoice,
           case when p_payment_method = 'finance' then 'finance by ' || v_financier else 'cash' end, v_services),
    jsonb_build_object('vehicle_id', v.id, 'booking_id', b.id));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- A dealer's logins with their customer counts (Admin: own dealer; Master: any dealer)
-- ---------------------------------------------------------------------------

create or replace function public.user_list(p_dealer_id uuid default null)
returns table (
  id         uuid,
  dealer_id  uuid,
  role       text,
  full_name  text,
  email      text,
  mobile     text,
  active     boolean,
  created_at timestamptz,
  customers  integer
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := coalesce(p_dealer_id, public.my_dealer_id());
begin
  if not (public.is_master() or (public.is_admin() and v_dealer = public.my_dealer_id())) then
    raise exception 'Only an admin can do this.' using errcode = '42501';
  end if;
  return query
    select pr.id, pr.dealer_id, pr.role, pr.full_name, pr.email, pr.mobile, pr.active, pr.created_at,
           (select count(*)::int from public.customers c where c.owner_id = pr.id and c.deleted_at is null)
      from public.profiles pr
     where pr.dealer_id = v_dealer and pr.deleted_at is null
     order by case pr.role when 'admin' then 0 else 1 end, pr.full_name;
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges (same pattern as 0400: nothing runs unless granted)
-- ---------------------------------------------------------------------------

revoke execute on function
  public.prepare_partner(), public.check_vehicle_vendor(),
  public.record_retail(uuid, text, date, text, uuid), public.user_list(uuid)
from public, anon, authenticated;
grant execute on function
  public.record_retail(uuid, text, date, text, uuid), public.user_list(uuid)
to authenticated;
