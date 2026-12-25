-- DealerDesk · Version 2, step 5: the workshop (docs/V2_PLAN.md 2.4, docs/V2_BUILD_ORDER.md step 5)
--
--   * A job card is for a bike sold here (vehicles) or an outside bike (workshop_bikes). One at a time per bike.
--   * Its parts leave the stock when they are added and come back when they are taken off.
--   * Its bill is paid in full at delivery. Workshop and parts bills share one number series.
--   * The bike and customer are written on the job card, so Service needs no access to customers or sales.

-- ============================================================ Who may do what

CREATE OR REPLACE FUNCTION public.role_can(p_role text, p_action text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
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
    when 'money_view'      then array['admin', 'sale', 'backoffice']             -- see amounts, receipts and balances
    when 'advances'        then array['admin', 'sale', 'backoffice']             -- take a booking advance
    when 'accounts'        then array['admin', 'backoffice']                     -- every other payment, refunds, corrections
    when 'parts_view'      then array['admin', 'service', 'backoffice']          -- see parts, stock and prices
    when 'parts_receive'   then array['admin', 'service', 'backoffice']          -- receive parts, see receipts, reorder list
    when 'parts_manage'    then array['admin', 'backoffice']                     -- add, edit and hide parts
    when 'parts_price'     then array['admin', 'service', 'backoffice']          -- change selling prices
    when 'parts_adjust'    then array['admin']                                   -- adjust stock, cancel a receipt
    when 'parts_sales_view' then array['admin', 'service', 'backoffice']         -- see parts bills
    when 'parts_sell'      then array['admin', 'service']                        -- make a parts bill, take parts back
    when 'workshop_view'   then array['admin', 'service', 'backoffice']          -- see job cards and their bills
    when 'workshop'        then array['admin', 'service']                        -- open, work on, deliver and cancel job cards
    when 'workshop_reopen' then array['admin']                                   -- reopen a delivered job card
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$function$;

-- ============================================================ Tables

/* Bikes that were not sold here. */
create table public.workshop_bikes (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  registration_no text not null check (registration_no ~ '^[A-Z0-9]{6,12}$'),
  chassis_no      text not null check (chassis_no ~ '^[A-Z0-9]{6,20}$'),
  engine_no       text not null check (engine_no ~ '^[A-Z0-9]{5,20}$'),
  model_name      text not null check (char_length(model_name) between 2 and 80),
  colour          text not null check (char_length(colour) between 2 and 40),
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  unique (id, dealer_id),
  unique (dealer_id, registration_no),
  unique (dealer_id, chassis_no),
  unique (dealer_id, engine_no)
);

create table public.job_cards (
  id                uuid primary key default gen_random_uuid(),
  dealer_id         uuid not null references public.dealers (id),
  number            integer not null check (number > 0),
  vehicle_id        uuid,                                     -- sold here
  bike_id           uuid,                                     -- or an outside bike
  registration_no   text,                                     -- null: not registered yet
  chassis_no        text not null,
  model_name        text not null,
  colour            text not null,
  sold_on           date,                                     -- when it was sold here
  customer_id       uuid not null,
  customer_name     text not null,
  customer_mobile   text not null,
  km_reading        integer not null check (km_reading between 0 and 1000000),
  job_type          text not null check (job_type in ('free', 'paid', 'repair', 'accident', 'warranty')),
  complaints        text[] not null default '{}',
  promised_at       timestamptz not null,
  notes             text check (char_length(notes) <= 1000),
  status            text not null default 'open' check (status in ('open', 'in_progress', 'ready', 'delivered', 'cancelled')),
  labour            integer check (labour between 0 and 9999999),
  parts_total       integer,
  total             integer,
  method            text check (method in ('cash', 'upi', 'card')),
  bill_no           integer check (bill_no > 0),              -- kept when the job card is reopened
  bill_manual       boolean,
  delivered_on      date,
  delivered_at      timestamptz,
  delivered_by_role text,
  cancelled_on      date,
  cancel_reason     text check (char_length(cancel_reason) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid references public.profiles (id),
  created_by_role   text,
  version           integer not null default 1,
  unique (id, dealer_id),
  unique (dealer_id, number),
  foreign key (vehicle_id, dealer_id) references public.vehicles (id, dealer_id),
  foreign key (bike_id, dealer_id) references public.workshop_bikes (id, dealer_id),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  check ((vehicle_id is null) <> (bike_id is null)),
  check ((bill_no is null) = (bill_manual is null)),
  check (status <> 'delivered' or (bill_no is not null and labour is not null and parts_total is not null and delivered_on is not null
                                   and total = labour + parts_total and (total = 0) = (method is null))),
  check ((status = 'cancelled') = (cancel_reason is not null) and (status = 'cancelled') = (cancelled_on is not null))
);
create unique index job_cards_vehicle_active_uq on public.job_cards (vehicle_id) where status in ('open', 'in_progress', 'ready');
create unique index job_cards_bike_active_uq on public.job_cards (bike_id) where status in ('open', 'in_progress', 'ready');
create unique index job_cards_bill_uq on public.job_cards (dealer_id, bill_manual, bill_no) where bill_no is not null;
create index job_cards_active_idx on public.job_cards (dealer_id, promised_at) where status in ('open', 'in_progress', 'ready');
create index job_cards_delivered_idx on public.job_cards (dealer_id, delivered_on) where status = 'delivered';
create index job_cards_vehicle_idx on public.job_cards (vehicle_id);
create index job_cards_bike_idx on public.job_cards (bike_id);
create index job_cards_customer_idx on public.job_cards (customer_id);
create trigger job_cards_touch before insert or update on public.job_cards for each row execute function public.touch_row();

create table public.job_card_work (
  id          bigint generated always as identity primary key,
  job_card_id uuid not null,
  dealer_id   uuid not null references public.dealers (id),
  text        text not null check (char_length(text) between 2 and 200),
  foreign key (job_card_id, dealer_id) references public.job_cards (id, dealer_id)
);
create index job_card_work_card_idx on public.job_card_work (job_card_id, id);

create table public.job_card_parts (
  job_card_id    uuid not null,
  part_id        uuid not null,
  dealer_id      uuid not null references public.dealers (id),
  quantity       numeric(10, 2) not null check (quantity > 0),
  price          integer not null check (price > 0),          -- for one unit, on the day it was added
  under_warranty boolean not null default false,
  amount         integer not null check (amount >= 0),
  added_at       timestamptz not null default clock_timestamp(),
  primary key (job_card_id, part_id),
  foreign key (job_card_id, dealer_id) references public.job_cards (id, dealer_id),
  foreign key (part_id, dealer_id) references public.parts (id, dealer_id),
  check (not under_warranty or amount = 0)
);
create index job_card_parts_part_idx on public.job_card_parts (part_id);

alter table public.part_movements
  add column job_card_id uuid,
  add foreign key (job_card_id, dealer_id) references public.job_cards (id, dealer_id),
  drop constraint part_movements_kind_check,
  add constraint part_movements_kind_check
    check (kind in ('opening', 'received', 'receipt_cancelled', 'count', 'damaged', 'lost', 'vendor_return', 'sold', 'sale_return', 'job_used', 'job_back'));

alter table public.workshop_bikes enable row level security;
alter table public.job_cards enable row level security;
alter table public.job_card_work enable row level security;
alter table public.job_card_parts enable row level security;
create policy workshop_bikes_select on public.workshop_bikes for select to authenticated using (public.can_read_area(dealer_id, 'workshop_view'));
create policy job_cards_select on public.job_cards for select to authenticated using (public.can_read_area(dealer_id, 'workshop_view'));
create policy job_card_work_select on public.job_card_work for select to authenticated using (public.can_read_area(dealer_id, 'workshop_view'));
create policy job_card_parts_select on public.job_card_parts for select to authenticated using (public.can_read_area(dealer_id, 'workshop_view'));
revoke all on public.workshop_bikes, public.job_cards, public.job_card_work, public.job_card_parts from anon, authenticated;
grant select on public.workshop_bikes, public.job_cards, public.job_card_work, public.job_card_parts to authenticated;

-- ============================================================ One number series for workshop and parts bills

comment on column public.dealers.manual_bill_numbers is 'Workshop and parts bill numbers are typed from the paper bill, not made by the app.';

/* Gaps between the typed bill numbers, with the dates of the bills before and after. */
create or replace view public.missing_bill_numbers with (security_invoker = true) as
select g.dealer_id, g.number + 1 as first_no, g.next_no - 1 as last_no, g.next_no - g.number - 1 as missing, g.sold_on as after_on, g.next_on as before_on
  from (select n.*, lead(n.number) over w as next_no, lead(n.sold_on) over w as next_on
          from (select b.dealer_id, b.number, min(b.sold_on) as sold_on
                  from (select dealer_id, number, sold_on from public.part_bills where manual
                        union all
                        select dealer_id, bill_no, coalesce(delivered_on, created_at::date) from public.job_cards where bill_manual) b
                 group by b.dealer_id, b.number) n
        window w as (partition by n.dealer_id order by n.number)) g
 where g.next_no > g.number + 1;

create or replace function public.set_manual_bill_numbers(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('settings');
begin
  update public.dealers set manual_bill_numbers = p_on where id = p.dealer_id and manual_bill_numbers <> p_on;
  if found then
    perform public.log_activity(p.dealer_id, 'bill_numbers_changed', 'dealer', p.dealer_id,
      case when p_on then 'Bill numbers are now typed from the paper bill' else 'Bill numbers are now made by the app' end);
  end if;
end $$;

/* The number of a new bill: the typed one, checked, or the next one. */
create function public.take_bill_number(p_dealer_id uuid, p_manual boolean, p_typed integer) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  -- one bill number at a time
  perform pg_advisory_xact_lock(hashtextextended('part_bills:' || p_dealer_id::text, 0));
  if p_manual then
    if p_typed is null or p_typed < 1 or p_typed > 99999999 then
      raise exception 'Enter the number on the paper bill.' using errcode = '23514';
    end if;
    if exists (select 1 from public.part_bills where dealer_id = p_dealer_id and manual and not fully_returned and number = p_typed)
       or exists (select 1 from public.job_cards where dealer_id = p_dealer_id and bill_manual and bill_no = p_typed) then
      raise exception 'Bill number % is already used.', p_typed using errcode = '23514';
    end if;
    return p_typed;
  elsif p_typed is not null then
    raise exception 'The app now numbers the bills itself. Refresh the page and try again.' using errcode = '23514';
  end if;
  return greatest((select max(number) from public.part_bills where dealer_id = p_dealer_id and not manual),
                  (select max(bill_no) from public.job_cards where dealer_id = p_dealer_id and not bill_manual), 0) + 1;
end $$;

/* As in step 4; only the bill number now comes from the shared series. */
create or replace function public.sell_parts(p_lines jsonb, p_total integer, p_method text, p_sold_on date,
                                  p_mobile text default null, p_name text default null, p_bill_no integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_sell');
  x public.parts;
  c public.customers;
  l record;
  v_mobile text := nullif(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), '');
  v_name text := public.clean_text(p_name);
  v_manual boolean;
  v_no integer;
  v_amount integer;
  v_total bigint := 0;
  v_n integer := 0;
  v_id uuid := gen_random_uuid();
begin
  perform public.check_counter_method(p_method);
  if p_sold_on is null or p_sold_on > public.today_ist() then
    raise exception 'The date of the sale can''t be in the future.' using errcode = '23514';
  end if;
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Add at least one part.' using errcode = '23514';
  end if;
  if jsonb_array_length(p_lines) <> (select count(distinct e ->> 'part_id') from jsonb_array_elements(p_lines) e) then
    raise exception 'A part is listed twice. Put its full quantity on one line.' using errcode = '23514';
  end if;

  if v_mobile is null then
    if v_name is not null then
      raise exception 'Enter the customer''s mobile number, or leave both empty.' using errcode = '23514';
    end if;
  else
    if v_mobile !~ '^[6-9][0-9]{9}$' then
      raise exception 'Enter a 10-digit mobile number.' using errcode = '23514';
    end if;
    select * into c from public.customers where dealer_id = p.dealer_id and mobile = v_mobile and deleted_at is null;
    if not found then
      if v_name is null or char_length(v_name) not between 2 and 120 then
        raise exception 'Enter the customer''s name.' using errcode = '23514';
      end if;
      insert into public.customers (dealer_id, owner_id, name, mobile) values (p.dealer_id, p.id, v_name, v_mobile)
        on conflict do nothing;
      select * into c from public.customers where dealer_id = p.dealer_id and mobile = v_mobile and deleted_at is null;
    end if;
  end if;

  -- parts first, in a fixed order, so two sales at once can't block each other
  for l in select (e ->> 'part_id')::uuid as part_id, (e ->> 'quantity')::numeric as quantity from jsonb_array_elements(p_lines) e order by 1 loop
    select * into x from public.parts where id = l.part_id for update;
    perform public.assert_same_dealer(p, x.dealer_id);
    if x.deleted_at is not null then
      raise exception '% is hidden. Show it again before selling it.', x.name using errcode = '23514';
    end if;
    perform public.check_part_qty(nullif(l.quantity, 0), x.unit, 'quantity of ' || x.name);
    if l.quantity > x.stock then
      raise exception 'Only % of % in stock.', public.part_qty(x.stock, x.unit), x.name using errcode = '23514';
    end if;
    v_total := v_total + greatest(round(x.price * l.quantity), 1);
  end loop;
  if v_total > 99999999 then
    raise exception 'The bill is too large.' using errcode = '23514';
  end if;
  if p_total is distinct from v_total::integer then
    raise exception 'A price has changed: the total is now %. Check the bill and save again.', public.inr(v_total::integer) using errcode = '23514';
  end if;

  v_manual := (select d.manual_bill_numbers from public.dealers d where d.id = p.dealer_id);
  v_no := public.take_bill_number(p.dealer_id, v_manual, p_bill_no);

  insert into public.part_bills (id, dealer_id, number, manual, customer_id, customer_name, customer_mobile, sold_on, method, total, created_by, created_by_role)
  values (v_id, p.dealer_id, v_no, v_manual, c.id, c.name, c.mobile, p_sold_on, p_method, v_total, p.id, p.role);
  for l in select (e ->> 'part_id')::uuid as part_id, (e ->> 'quantity')::numeric as quantity from jsonb_array_elements(p_lines) e order by 1 loop
    select * into x from public.parts where id = l.part_id;
    v_amount := greatest(round(x.price * l.quantity), 1);
    insert into public.part_bill_lines (bill_id, part_id, dealer_id, quantity, price, amount) values (v_id, x.id, p.dealer_id, l.quantity, x.price, v_amount);
    insert into public.part_movements (dealer_id, part_id, kind, quantity, bill_id, created_by, created_by_role)
    values (p.dealer_id, x.id, 'sold', -l.quantity, v_id, p.id, p.role);
    v_n := v_n + 1;
  end loop;
  perform public.log_activity(p.dealer_id, 'parts_sold', 'part_bill', v_id,
    format('Parts bill %s: %s, %s by %s, %s', v_no, case when v_n = 1 then '1 kind of part' else v_n || ' kinds of parts' end,
           public.inr(v_total::integer), public.method_label(p_method), coalesce(c.name, 'walk-in customer')));
  return v_id;
end $$;

-- ============================================================ Check-in

/* "tn 25-ab 1234" -> "TN25AB1234" */
create function public.plate(p text) returns text
language sql immutable set search_path = '' as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

/* Bikes by a part of the registration, chassis or mobile number: sold here, or serviced here before.
   The customer is the one of the last visit, else the buyer. Bikes still in stock are not found. */
create function public.find_bikes(p_query text)
returns table (vehicle_id uuid, bike_id uuid, registration_no text, chassis_no text, model_name text, colour text, sold_on date,
               customer_name text, customer_mobile text, visits integer, last_visit_on date, last_km integer,
               open_card_id uuid, open_card_no integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  q text := public.plate(p_query);
  m text := case when q ~ '^91[0-9]{10}$' then right(q, 10) when q ~ '^0[0-9]{10}$' then right(q, 10) else q end;
begin
  if char_length(q) < 4 then
    raise exception 'Type at least 4 letters or digits.' using errcode = '23514';
  end if;
  return query
    with bikes as (
      select r.vehicle_id as v_id, null::uuid as b_id, r.registration_no as reg, v.chassis_no as chassis,
             concat_ws(' ', mk.name, mo.name, va.name) as label, v.colour as col, r.retail_date as sold, c.name as c_name, c.mobile as c_mobile
        from public.retails r
        join public.vehicles v on v.id = r.vehicle_id
        join public.customers c on c.id = r.customer_id
        join public.variants va on va.id = v.variant_id
        join public.models mo on mo.id = va.model_id
        join public.manufacturers mk on mk.id = mo.manufacturer_id
       where r.dealer_id = p.dealer_id and r.status = 'active'
      union all
      select null, b.id, b.registration_no, b.chassis_no, b.model_name, b.colour, null, null, null
        from public.workshop_bikes b where b.dealer_id = p.dealer_id
    )
    select b.v_id, b.b_id, b.reg, b.chassis, b.label, b.col, b.sold,
           coalesce(l.customer_name, b.c_name), coalesce(l.customer_mobile, b.c_mobile),
           coalesce(n.visits, 0), n.last_on, l.km_reading, o.id, o.number
      from bikes b
      left join lateral (select j.customer_name, j.customer_mobile, j.km_reading from public.job_cards j
                          where j.dealer_id = p.dealer_id and (j.vehicle_id = b.v_id or j.bike_id = b.b_id) and j.status <> 'cancelled'
                          order by j.number desc limit 1) l on true
      left join lateral (select count(*)::integer as visits, max(j.delivered_on) as last_on from public.job_cards j
                          where j.dealer_id = p.dealer_id and (j.vehicle_id = b.v_id or j.bike_id = b.b_id) and j.status = 'delivered') n on true
      left join public.job_cards o on o.dealer_id = p.dealer_id and (o.vehicle_id = b.v_id or o.bike_id = b.b_id) and o.status in ('open', 'in_progress', 'ready')
     where position(q in coalesce(b.reg, '')) > 0 or position(q in b.chassis) > 0
        or position(m in coalesce(l.customer_mobile, '')) > 0 or position(m in coalesce(b.c_mobile, '')) > 0
     order by b.reg = q desc nulls last, coalesce(n.last_on, b.sold) desc nulls last, b.chassis
     limit 10;
end $$;

/* The complaints typed at check-in: tidied, without empty lines. */
create function public.clean_lines(p text[]) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(public.clean_text(x) order by i), '{}') from unnest(p) with ordinality u (x, i) where public.clean_text(x) is not null
$$;

create function public.check_job_details(p_km integer, p_type text, p_complaints text[]) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_km is null or p_km not between 0 and 1000000 then
    raise exception 'Enter the kilometre reading.' using errcode = '23514';
  end if;
  if p_type is null or p_type not in ('free', 'paid', 'repair', 'accident', 'warranty') then
    raise exception 'Choose the type of job.' using errcode = '23514';
  end if;
  if cardinality(p_complaints) > 20 or exists (select 1 from unnest(p_complaints) x where char_length(x) > 200) then
    raise exception 'Keep to 20 complaints of 200 letters each.' using errcode = '23514';
  end if;
end $$;

/* A bike comes in. p_bike is {vehicle_id} (sold here), {bike_id} (serviced here before) or a new outside bike:
   {registration_no, chassis_no, engine_no, model_name, colour}. A new mobile adds the customer. */
create function public.open_job_card(p_bike jsonb, p_mobile text, p_name text, p_km integer, p_type text, p_complaints text[], p_promised_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  c public.customers;
  b public.workshop_bikes;
  j public.job_cards;
  v_mobile text := nullif(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), '');
  v_name text := public.clean_text(p_name);
  v_complaints text[] := public.clean_lines(p_complaints);
  v_open integer;
begin
  perform public.check_job_details(p_km, p_type, v_complaints);
  if p_promised_at is null or (p_promised_at at time zone 'Asia/Kolkata')::date < public.today_ist() then
    raise exception 'The promised date can''t be in the past.' using errcode = '23514';
  end if;
  -- one check-in at a time, for the job card number
  perform pg_advisory_xact_lock(hashtextextended('job_cards:' || p.dealer_id::text, 0));

  if p_bike ->> 'vehicle_id' is not null then
    select r.vehicle_id, r.registration_no, v.chassis_no, concat_ws(' ', mk.name, mo.name, va.name), v.colour, r.retail_date
      into j.vehicle_id, j.registration_no, j.chassis_no, j.model_name, j.colour, j.sold_on
      from public.retails r
      join public.vehicles v on v.id = r.vehicle_id
      join public.variants va on va.id = v.variant_id
      join public.models mo on mo.id = va.model_id
      join public.manufacturers mk on mk.id = mo.manufacturer_id
     where r.vehicle_id = (p_bike ->> 'vehicle_id')::uuid and r.dealer_id = p.dealer_id and r.status = 'active';
    if not found then
      raise exception 'Record not found.' using errcode = '42501';
    end if;
  else
    if p_bike ->> 'bike_id' is not null then
      select * into b from public.workshop_bikes where id = (p_bike ->> 'bike_id')::uuid;
      perform public.assert_same_dealer(p, b.dealer_id);
    else
      b.registration_no := public.plate(p_bike ->> 'registration_no');
      b.chassis_no := public.plate(p_bike ->> 'chassis_no');
      b.engine_no := public.plate(p_bike ->> 'engine_no');
      b.model_name := public.clean_text(p_bike ->> 'model_name');
      b.colour := public.clean_colour(p_bike ->> 'colour');
      if b.registration_no !~ '^[A-Z0-9]{6,12}$' then raise exception 'Enter the registration number, 6 to 12 letters and digits.' using errcode = '23514'; end if;
      if b.chassis_no !~ '^[A-Z0-9]{6,20}$' then raise exception 'Enter the chassis number, 6 to 20 letters and digits.' using errcode = '23514'; end if;
      if b.engine_no !~ '^[A-Z0-9]{5,20}$' then raise exception 'Enter the engine number, 5 to 20 letters and digits.' using errcode = '23514'; end if;
      if b.model_name is null or char_length(b.model_name) not between 2 and 80 then raise exception 'Enter the make and model.' using errcode = '23514'; end if;
      if b.colour is null or char_length(b.colour) not between 2 and 40 then raise exception 'Enter the colour.' using errcode = '23514'; end if;
      if exists (select 1 from public.workshop_bikes x where x.dealer_id = p.dealer_id
                  and (x.registration_no = b.registration_no or x.chassis_no = b.chassis_no or x.engine_no = b.engine_no))
         or exists (select 1 from public.vehicles v where v.dealer_id = p.dealer_id and v.deleted_at is null
                     and (v.chassis_no = b.chassis_no or v.engine_no = b.engine_no))
         or exists (select 1 from public.retails r where r.dealer_id = p.dealer_id and r.status = 'active' and r.registration_no = b.registration_no) then
        raise exception 'A bike with this registration, chassis or engine number is already in the app. Search for it.' using errcode = '23514';
      end if;
      insert into public.workshop_bikes (dealer_id, registration_no, chassis_no, engine_no, model_name, colour, created_by)
      values (p.dealer_id, b.registration_no, b.chassis_no, b.engine_no, b.model_name, b.colour, p.id) returning id into b.id;
    end if;
    j.bike_id := b.id; j.registration_no := b.registration_no; j.chassis_no := b.chassis_no; j.model_name := b.model_name; j.colour := b.colour;
  end if;

  v_open := (select number from public.job_cards where (vehicle_id = j.vehicle_id or bike_id = j.bike_id) and status in ('open', 'in_progress', 'ready'));
  if v_open is not null then
    raise exception 'This bike is already in the workshop: job card JC-%.', v_open using errcode = '23514';
  end if;

  if v_mobile is null or v_mobile !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a 10-digit mobile number.' using errcode = '23514';
  end if;
  select * into c from public.customers where dealer_id = p.dealer_id and mobile = v_mobile and deleted_at is null;
  if not found then
    if v_name is null or char_length(v_name) not between 2 and 120 then
      raise exception 'Enter the customer''s name.' using errcode = '23514';
    end if;
    insert into public.customers (dealer_id, owner_id, name, mobile) values (p.dealer_id, p.id, v_name, v_mobile) on conflict do nothing;
    select * into c from public.customers where dealer_id = p.dealer_id and mobile = v_mobile and deleted_at is null;
  end if;

  insert into public.job_cards (dealer_id, number, vehicle_id, bike_id, registration_no, chassis_no, model_name, colour, sold_on, customer_id, customer_name,
                                customer_mobile, km_reading, job_type, complaints, promised_at, created_by, created_by_role)
  values (p.dealer_id, (select coalesce(max(number), 0) + 1 from public.job_cards where dealer_id = p.dealer_id), j.vehicle_id, j.bike_id, j.registration_no,
          j.chassis_no, j.model_name, j.colour, j.sold_on, c.id, c.name, c.mobile, p_km, p_type, v_complaints, p_promised_at, p.id, p.role)
  returning * into j;
  perform public.log_activity(p.dealer_id, 'job_card_opened', 'job_card', j.id,
    format('Job card JC-%s opened for %s, %s', j.number, coalesce(j.registration_no, j.chassis_no), c.name));
  return j.id;
end $$;

-- ============================================================ Work

/* The job card, locked, if it can still be worked on. */
create function public.job_card_for_work(p public.profiles, p_id uuid) returns public.job_cards
language plpgsql security definer set search_path = '' as $$
declare
  j public.job_cards;
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status not in ('open', 'in_progress') then
    raise exception '%', case j.status when 'ready' then 'This job card is ready for delivery. Take it back to work first.'
      when 'delivered' then 'This job card is already delivered.' else 'This job card is cancelled.' end using errcode = '23514';
  end if;
  return j;
end $$;

/* Corrects what was typed at check-in. A job that is no longer a warranty job charges all its parts. */
create function public.update_job_card(p_id uuid, p_version integer, p_km integer, p_type text, p_complaints text[], p_promised_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards := public.job_card_for_work(p, p_id);
  v_complaints text[] := public.clean_lines(p_complaints);
begin
  if j.version is distinct from p_version then
    raise exception 'This job card was changed by someone else. Close this and try again.' using errcode = '23514';
  end if;
  perform public.check_job_details(p_km, p_type, v_complaints);
  if p_promised_at is null or (p_promised_at <> j.promised_at and (p_promised_at at time zone 'Asia/Kolkata')::date < public.today_ist()) then
    raise exception 'The promised date can''t be in the past.' using errcode = '23514';
  end if;
  update public.job_cards set km_reading = p_km, job_type = p_type, complaints = v_complaints, promised_at = p_promised_at where id = j.id;
  if p_type <> 'warranty' then
    update public.job_card_parts set under_warranty = false, amount = greatest(round(price * quantity), 1) where job_card_id = j.id and under_warranty;
  end if;
end $$;

create function public.set_job_card_notes(p_id uuid, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards := public.job_card_for_work(p, p_id);
  v_notes text := nullif(btrim(p_notes), '');
begin
  if char_length(v_notes) > 1000 then
    raise exception 'The notes are too long.' using errcode = '23514';
  end if;
  update public.job_cards set notes = v_notes where id = j.id and notes is distinct from v_notes;
end $$;

/* The first work or part starts an open job card. */
create function public.start_job_card(j public.job_cards) returns void
language sql security definer set search_path = '' as $$
  update public.job_cards set status = 'in_progress' where id = j.id and status = 'open'
$$;

create function public.add_job_card_work(p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards := public.job_card_for_work(p, p_id);
  v_text text := public.require_text(p_text, 'Type the work done.');
begin
  if char_length(v_text) not between 2 and 200 then
    raise exception 'Describe the work in 2 to 200 letters.' using errcode = '23514';
  end if;
  insert into public.job_card_work (job_card_id, dealer_id, text) values (j.id, j.dealer_id, v_text);
  perform public.start_job_card(j);
end $$;

create function public.remove_job_card_work(p_id uuid, p_work_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards := public.job_card_for_work(p, p_id);
begin
  delete from public.job_card_work where id = p_work_id and job_card_id = j.id;
end $$;

/* How much of a part is on the job card. The difference leaves the stock or comes back; 0 takes the part off.
   The price stays the one of the day the part was added. */
create function public.set_job_card_part(p_id uuid, p_part_id uuid, p_quantity numeric, p_under_warranty boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards := public.job_card_for_work(p, p_id);
  x public.parts;
  l public.job_card_parts;
  v_more numeric;
  v_free boolean := coalesce(p_under_warranty, false);
begin
  select * into x from public.parts where id = p_part_id for update;
  perform public.assert_same_dealer(p, x.dealer_id);
  select * into l from public.job_card_parts where job_card_id = j.id and part_id = x.id;
  perform public.check_part_qty(p_quantity, x.unit, 'quantity of ' || x.name);
  if v_free and j.job_type <> 'warranty' then
    raise exception 'Only a Warranty job card can have parts under warranty.' using errcode = '23514';
  end if;
  v_more := p_quantity - coalesce(l.quantity, 0);
  if x.deleted_at is not null and v_more > 0 then
    raise exception '% is hidden. Show it again before using it.', x.name using errcode = '23514';
  end if;
  if v_more > x.stock then
    raise exception 'Only % of % in stock.', public.part_qty(x.stock + coalesce(l.quantity, 0), x.unit), x.name using errcode = '23514';
  end if;

  if p_quantity = 0 then
    delete from public.job_card_parts where job_card_id = j.id and part_id = x.id;
  else
    insert into public.job_card_parts (job_card_id, part_id, dealer_id, quantity, price, under_warranty, amount)
    values (j.id, x.id, j.dealer_id, p_quantity, x.price, v_free, case when v_free then 0 else greatest(round(x.price * p_quantity), 1) end)
    on conflict (job_card_id, part_id) do update
      set quantity = excluded.quantity, under_warranty = excluded.under_warranty,
          amount = case when excluded.under_warranty then 0 else greatest(round(job_card_parts.price * excluded.quantity), 1) end;
    perform public.start_job_card(j);
  end if;
  if v_more <> 0 then
    insert into public.part_movements (dealer_id, part_id, kind, quantity, job_card_id, created_by, created_by_role)
    values (j.dealer_id, x.id, case when v_more > 0 then 'job_used' else 'job_back' end, -v_more, j.id, p.id, p.role);
  end if;
end $$;

/* Start the work, mark the bike ready, or take a ready one back to work. */
create function public.move_job_card(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards;
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status = p_status then return; end if;
  if (j.status, p_status) not in (('open', 'in_progress'), ('open', 'ready'), ('in_progress', 'ready'), ('ready', 'in_progress')) then
    raise exception 'This job card has moved on. Close it and open it again.' using errcode = '23514';
  end if;
  update public.job_cards set status = p_status where id = j.id;
end $$;

-- ============================================================ Delivery, cancelling and reopening

/* The bike goes out and the bill is paid. p_total is what the screen showed. A bill of zero has no payment.
   A reopened job card keeps the number of its bill. */
create function public.deliver_job_card(p_id uuid, p_labour integer, p_total integer, p_method text, p_bill_no integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards;
  v_parts bigint;
  v_total bigint;
  v_manual boolean;
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status <> 'ready' then
    raise exception '%', case j.status when 'delivered' then 'This job card is already delivered.' when 'cancelled' then 'This job card is cancelled.'
      else 'Mark the bike ready for delivery first.' end using errcode = '23514';
  end if;
  if p_labour is null or p_labour not between 0 and 9999999 then
    raise exception 'Enter the labour in whole rupees, or 0.' using errcode = '23514';
  end if;
  v_parts := (select coalesce(sum(amount), 0) from public.job_card_parts where job_card_id = j.id);
  v_total := v_parts + p_labour;
  if v_total > 99999999 then
    raise exception 'The bill is too large.' using errcode = '23514';
  end if;
  if p_total is distinct from v_total::integer then
    raise exception 'The parts have changed: the total is now %. Check the bill and save again.', public.inr(v_total::integer) using errcode = '23514';
  end if;
  if v_total > 0 then
    perform public.check_counter_method(p_method);
  end if;
  if j.bill_no is null then
    v_manual := (select d.manual_bill_numbers from public.dealers d where d.id = j.dealer_id);
    j.bill_no := public.take_bill_number(j.dealer_id, v_manual, p_bill_no);
    j.bill_manual := v_manual;
  end if;
  update public.job_cards
     set status = 'delivered', labour = p_labour, parts_total = v_parts, total = v_total, method = case when v_total > 0 then p_method end,
         bill_no = j.bill_no, bill_manual = j.bill_manual, delivered_on = public.today_ist(), delivered_at = now(), delivered_by_role = p.role
   where id = j.id;
  perform public.log_activity(j.dealer_id, 'job_card_delivered', 'job_card', j.id,
    format('Job card JC-%s delivered to %s, bill %s: %s', j.number, j.customer_name, j.bill_no,
           case when v_total > 0 then public.inr(v_total::integer) || ' by ' || public.method_label(p_method) else 'nothing to pay' end));
end $$;

/* A job card opened by mistake. Its parts go back into stock. */
create function public.cancel_job_card(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards;
  v_reason text := public.require_text(p_reason, 'Give the reason for cancelling.');
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status in ('delivered', 'cancelled') then
    raise exception 'This job card is already %.', j.status using errcode = '23514';
  end if;
  if j.bill_no is not null then
    raise exception 'This job card already has bill %. Correct it and deliver it again.', j.bill_no using errcode = '23514';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'The reason is too long.' using errcode = '23514';
  end if;
  -- in a fixed order, so two actions at once can't block each other
  perform 1 from public.parts where id in (select part_id from public.job_card_parts where job_card_id = j.id) order by id for update;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, job_card_id, note, created_by, created_by_role)
  select j.dealer_id, part_id, 'job_back', quantity, j.id, 'Job card cancelled', p.id, p.role
    from public.job_card_parts where job_card_id = j.id order by part_id;
  update public.job_cards set status = 'cancelled', cancel_reason = v_reason, cancelled_on = public.today_ist() where id = j.id;
  perform public.log_activity(j.dealer_id, 'job_card_cancelled', 'job_card', j.id,
    format('Job card JC-%s of %s cancelled. Reason: %s', j.number, coalesce(j.registration_no, j.chassis_no), v_reason));
end $$;

/* Admin: a delivered job card goes back to Ready, to be corrected and delivered again. */
create function public.reopen_job_card(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop_reopen');
  j public.job_cards;
  v_reason text := public.require_text(p_reason, 'Give the reason for reopening.');
  v_open integer;
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status <> 'delivered' then
    raise exception 'Only a delivered job card can be reopened.' using errcode = '23514';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'The reason is too long.' using errcode = '23514';
  end if;
  v_open := (select number from public.job_cards where (vehicle_id = j.vehicle_id or bike_id = j.bike_id) and status in ('open', 'in_progress', 'ready'));
  if v_open is not null then
    raise exception 'This bike is in the workshop again: deliver or cancel JC-% first.', v_open using errcode = '23514';
  end if;
  update public.job_cards set status = 'ready' where id = j.id;
  perform public.log_activity(j.dealer_id, 'job_card_reopened', 'job_card', j.id,
    format('Job card JC-%s reopened, bill %s of %s. Reason: %s', j.number, j.bill_no, public.inr(j.total), v_reason));
end $$;

-- ============================================================ Only these can be called by the app

revoke all on function public.take_bill_number(uuid, boolean, integer), public.plate(text), public.find_bikes(text), public.clean_lines(text[]),
  public.check_job_details(integer, text, text[]), public.open_job_card(jsonb, text, text, integer, text, text[], timestamptz),
  public.job_card_for_work(public.profiles, uuid), public.update_job_card(uuid, integer, integer, text, text[], timestamptz),
  public.set_job_card_notes(uuid, text), public.start_job_card(public.job_cards), public.add_job_card_work(uuid, text),
  public.remove_job_card_work(uuid, bigint), public.set_job_card_part(uuid, uuid, numeric, boolean), public.move_job_card(uuid, text),
  public.deliver_job_card(uuid, integer, integer, text, integer), public.cancel_job_card(uuid, text), public.reopen_job_card(uuid, text)
  from public, anon, authenticated;
grant execute on function public.find_bikes(text), public.open_job_card(jsonb, text, text, integer, text, text[], timestamptz),
  public.update_job_card(uuid, integer, integer, text, text[], timestamptz), public.set_job_card_notes(uuid, text), public.add_job_card_work(uuid, text),
  public.remove_job_card_work(uuid, bigint), public.set_job_card_part(uuid, uuid, numeric, boolean), public.move_job_card(uuid, text),
  public.deliver_job_card(uuid, integer, integer, text, integer), public.cancel_job_card(uuid, text), public.reopen_job_card(uuid, text)
  to authenticated;
