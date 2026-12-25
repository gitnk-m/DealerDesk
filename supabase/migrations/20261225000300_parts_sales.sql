-- DealerDesk · Version 2, step 4: selling spare parts at the counter (docs/V2_PLAN.md 2.3, docs/V2_BUILD_ORDER.md step 4)
--
--   * A bill is paid in full when it is made. Its prices come from the parts list and stay on the bill.
--   * Bills are never edited or deleted. Parts come back as a return; a wrong bill is returned in full.
--   * The customer's name and mobile are written on the bill, so Service needs no access to customers.
--   * Bill numbers are made by the app or typed from a paper bill book, as each dealer chooses.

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
    when 'parts_manage'    then array['admin', 'backoffice']                     -- add, edit and hide parts, prices
    when 'parts_adjust'    then array['admin']                                   -- adjust stock, cancel a receipt
    when 'parts_sales_view' then array['admin', 'service', 'backoffice']         -- see parts bills
    when 'parts_sell'      then array['admin', 'service']                        -- make a parts bill, take parts back
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$function$;

-- ============================================================ Tables

alter table public.dealers add column manual_bill_numbers boolean not null default false;
comment on column public.dealers.manual_bill_numbers is 'Parts bill numbers are typed from the paper bill, not made by the app.';

create table public.part_bills (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  number          integer not null check (number > 0),
  manual          boolean not null default false,
  customer_id     uuid,                                       -- null: walk-in customer
  customer_name   text,
  customer_mobile text,
  sold_on         date not null,
  method          text not null check (method in ('cash', 'upi', 'card')),
  total           integer not null check (total > 0),
  fully_returned  boolean not null default false,
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  created_by_role text,
  unique (id, dealer_id),
  foreign key (customer_id, dealer_id) references public.customers (id, dealer_id),
  check ((customer_id is null) = (customer_name is null) and (customer_id is null) = (customer_mobile is null))
);
create unique index part_bills_number_uq on public.part_bills (dealer_id, number) where not manual;
create unique index part_bills_manual_number_uq on public.part_bills (dealer_id, number) where manual and not fully_returned;
create index part_bills_date_idx on public.part_bills (dealer_id, sold_on);
create index part_bills_customer_idx on public.part_bills (customer_id);

create table public.part_bill_lines (
  bill_id   uuid not null,
  part_id   uuid not null,
  dealer_id uuid not null references public.dealers (id),
  quantity  numeric(10, 2) not null check (quantity > 0),
  price     integer not null check (price > 0),               -- for one unit, on the day of the sale
  amount    integer not null check (amount > 0),
  primary key (bill_id, part_id),
  foreign key (bill_id, dealer_id) references public.part_bills (id, dealer_id),
  foreign key (part_id, dealer_id) references public.parts (id, dealer_id)
);
create index part_bill_lines_part_idx on public.part_bill_lines (part_id);

create table public.part_returns (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  bill_id         uuid not null,
  returned_on     date not null default public.today_ist(),
  reason          text not null check (char_length(reason) between 1 and 300),
  method          text not null check (method in ('cash', 'upi', 'card')),
  total           integer not null check (total >= 0),        -- given back
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  created_by_role text,
  unique (id, dealer_id),
  foreign key (bill_id, dealer_id) references public.part_bills (id, dealer_id)
);
create index part_returns_bill_idx on public.part_returns (bill_id);
create index part_returns_date_idx on public.part_returns (dealer_id, returned_on);

create table public.part_return_lines (
  return_id uuid not null,
  part_id   uuid not null,
  dealer_id uuid not null references public.dealers (id),
  quantity  numeric(10, 2) not null check (quantity > 0),
  amount    integer not null check (amount >= 0),
  primary key (return_id, part_id),
  foreign key (return_id, dealer_id) references public.part_returns (id, dealer_id),
  foreign key (part_id, dealer_id) references public.parts (id, dealer_id)
);
create index part_return_lines_part_idx on public.part_return_lines (part_id);

alter table public.part_movements
  add column bill_id uuid,
  add foreign key (bill_id, dealer_id) references public.part_bills (id, dealer_id),
  drop constraint part_movements_kind_check,
  add constraint part_movements_kind_check
    check (kind in ('opening', 'received', 'receipt_cancelled', 'count', 'damaged', 'lost', 'vendor_return', 'sold', 'sale_return'));

alter table public.part_bills enable row level security;
alter table public.part_bill_lines enable row level security;
alter table public.part_returns enable row level security;
alter table public.part_return_lines enable row level security;
create policy part_bills_select on public.part_bills for select to authenticated using (public.can_read_area(dealer_id, 'parts_sales_view'));
create policy part_bill_lines_select on public.part_bill_lines for select to authenticated using (public.can_read_area(dealer_id, 'parts_sales_view'));
create policy part_returns_select on public.part_returns for select to authenticated using (public.can_read_area(dealer_id, 'parts_sales_view'));
create policy part_return_lines_select on public.part_return_lines for select to authenticated using (public.can_read_area(dealer_id, 'parts_sales_view'));
revoke all on public.part_bills, public.part_bill_lines, public.part_returns, public.part_return_lines from anon, authenticated;
grant select on public.part_bills, public.part_bill_lines, public.part_returns, public.part_return_lines to authenticated;

/* Gaps between the typed bill numbers, with the dates of the bills before and after. */
create view public.missing_bill_numbers with (security_invoker = true) as
select g.dealer_id, g.number + 1 as first_no, g.next_no - 1 as last_no, g.next_no - g.number - 1 as missing, g.sold_on as after_on, g.next_on as before_on
  from (select n.*, lead(n.number) over w as next_no, lead(n.sold_on) over w as next_on
          from (select dealer_id, number, min(sold_on) as sold_on from public.part_bills where manual group by dealer_id, number) n
        window w as (partition by n.dealer_id order by n.number)) g
 where g.next_no > g.number + 1;
revoke all on public.missing_bill_numbers from anon, authenticated;
grant select on public.missing_bill_numbers to authenticated;

-- ============================================================ Actions

create function public.set_manual_bill_numbers(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('settings');
begin
  update public.dealers set manual_bill_numbers = p_on where id = p.dealer_id and manual_bill_numbers <> p_on;
  if found then
    perform public.log_activity(p.dealer_id, 'bill_numbers_changed', 'dealer', p.dealer_id,
      case when p_on then 'Parts bill numbers are now typed from the paper bill' else 'Parts bill numbers are now made by the app' end);
  end if;
end $$;

/* The name of the customer with this mobile number, or null. Nothing else, as Service can't see customers. */
create function public.part_customer_name(p_mobile text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_sell');
begin
  return (select name from public.customers where dealer_id = p.dealer_id and mobile = p_mobile and deleted_at is null);
end $$;

create function public.check_counter_method(p_method text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_method is null or p_method not in ('cash', 'upi', 'card') then
    raise exception 'Choose cash, UPI or card.' using errcode = '23514';
  end if;
end $$;

/* One counter sale. p_lines: [{part_id, quantity}]. p_total is what the screen showed, so a price changed meanwhile
   is noticed. No mobile: a walk-in customer. A new mobile adds the customer. */
create function public.sell_parts(p_lines jsonb, p_total integer, p_method text, p_sold_on date,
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
  -- one bill number at a time
  perform pg_advisory_xact_lock(hashtextextended('part_bills:' || p.dealer_id::text, 0));
  if v_manual then
    if p_bill_no is null or p_bill_no < 1 or p_bill_no > 99999999 then
      raise exception 'Enter the number on the paper bill.' using errcode = '23514';
    end if;
    if exists (select 1 from public.part_bills where dealer_id = p.dealer_id and manual and not fully_returned and number = p_bill_no) then
      raise exception 'Bill number % is already used.', p_bill_no using errcode = '23514';
    end if;
    v_no := p_bill_no;
  elsif p_bill_no is not null then
    raise exception 'The app now numbers the bills itself. Refresh the page and try again.' using errcode = '23514';
  else
    v_no := (select coalesce(max(number), 0) + 1 from public.part_bills where dealer_id = p.dealer_id and not manual);
  end if;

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

/* Parts of a bill come back into stock and their money is given back. After 7 days only the Admin may do it. */
create function public.return_parts(p_bill_id uuid, p_lines jsonb, p_method text, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_sell');
  b public.part_bills;
  l record;
  v_reason text := public.require_text(p_reason, 'Give the reason for the return.');
  v_before numeric;
  v_amount integer;
  v_total integer := 0;
  v_id uuid := gen_random_uuid();
begin
  select * into b from public.part_bills where id = p_bill_id for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  perform public.check_counter_method(p_method);
  if char_length(v_reason) > 300 then
    raise exception 'The reason is too long.' using errcode = '23514';
  end if;
  if p.role <> 'admin' and public.today_ist() - b.sold_on > 7 then
    raise exception 'Parts can be returned within 7 days. After that, ask your admin.' using errcode = '23514';
  end if;
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Choose the parts that came back.' using errcode = '23514';
  end if;
  if jsonb_array_length(p_lines) <> (select count(distinct e ->> 'part_id') from jsonb_array_elements(p_lines) e) then
    raise exception 'A part is listed twice. Put its full quantity on one line.' using errcode = '23514';
  end if;

  insert into public.part_returns (id, dealer_id, bill_id, reason, method, total, created_by, created_by_role)
  values (v_id, b.dealer_id, b.id, v_reason, p_method, 0, p.id, p.role);
  for l in select x.id, x.name, x.unit, i.price, i.quantity as sold, i.amount, (e ->> 'quantity')::numeric as quantity
             from jsonb_array_elements(p_lines) e
             left join public.part_bill_lines i on i.bill_id = b.id and i.part_id = (e ->> 'part_id')::uuid
             left join public.parts x on x.id = i.part_id
            order by x.id loop
    if l.id is null then
      raise exception 'That part is not on this bill.' using errcode = '23514';
    end if;
    perform public.check_part_qty(nullif(l.quantity, 0), l.unit, 'quantity of ' || l.name);
    v_before := (select coalesce(sum(rl.quantity), 0) from public.part_return_lines rl join public.part_returns r on r.id = rl.return_id
                  where r.bill_id = b.id and rl.part_id = l.id);
    if v_before + l.quantity > l.sold then
      raise exception 'Only % of % can come back on this bill.', public.part_qty(l.sold - v_before, l.unit), l.name using errcode = '23514';
    end if;
    -- worked out from the amount on the bill, so returning everything gives back exactly what was paid
    v_amount := round(l.amount * (v_before + l.quantity) / l.sold) - round(l.amount * v_before / l.sold);
    v_total := v_total + v_amount;
    insert into public.part_return_lines (return_id, part_id, dealer_id, quantity, amount) values (v_id, l.id, b.dealer_id, l.quantity, v_amount);
    insert into public.part_movements (dealer_id, part_id, kind, quantity, bill_id, note, created_by, created_by_role)
    values (b.dealer_id, l.id, 'sale_return', l.quantity, b.id, v_reason, p.id, p.role);
  end loop;
  update public.part_returns set total = v_total where id = v_id;
  update public.part_bills set fully_returned = true
   where id = b.id and (select sum(quantity) from public.part_bill_lines where bill_id = b.id)
                     = (select sum(rl.quantity) from public.part_return_lines rl join public.part_returns r on r.id = rl.return_id where r.bill_id = b.id);
  perform public.log_activity(b.dealer_id, 'parts_returned', 'part_bill', b.id,
    format('%s returned on parts bill %s, %s given back by %s. Reason: %s', case when found then 'All parts' else 'Some parts' end,
           b.number, public.inr(v_total), public.method_label(p_method), v_reason));
  return v_id;
end $$;

-- ============================================================ Only these can be called by the app

revoke all on function public.set_manual_bill_numbers(boolean), public.part_customer_name(text), public.check_counter_method(text),
  public.sell_parts(jsonb, integer, text, date, text, text, integer), public.return_parts(uuid, jsonb, text, text)
  from public, anon, authenticated;
grant execute on function public.set_manual_bill_numbers(boolean), public.part_customer_name(text),
  public.sell_parts(jsonb, integer, text, date, text, text, integer), public.return_parts(uuid, jsonb, text, text)
  to authenticated;
