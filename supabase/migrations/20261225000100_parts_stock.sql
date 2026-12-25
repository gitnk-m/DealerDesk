-- DealerDesk · Version 2, step 3: spare parts stock (docs/V2_PLAN.md, sections 2.1, 2.2 and 2.5)
--
--   * Each dealer keeps its own parts list. Parts are hidden, never deleted.
--   * Stock changes only through part_movements, one row for every change, never edited or deleted.
--     parts.stock is always the sum of them and can't go below zero.
--   * Parts arrive on a receipt (vendor, invoice, date, lines). A wrong receipt is cancelled with a reason.
--   * Prices are whole rupees. Quantities are whole numbers, except litres (two decimals).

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
    when 'parts_view'      then array['admin', 'sale', 'service', 'backoffice']  -- see parts, stock and prices
    when 'parts_receive'   then array['admin', 'service', 'backoffice']          -- receive parts, see receipts, reorder list
    when 'parts_manage'    then array['admin', 'backoffice']                     -- add, edit and hide parts, prices
    when 'parts_adjust'    then array['admin']                                   -- adjust stock, cancel a receipt
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$function$;

-- ============================================================ Tables

alter table public.vendors add column supplies_parts boolean not null default false;
grant update (supplies_parts) on public.vendors to authenticated;

create table public.parts (
  id            uuid primary key default gen_random_uuid(),
  dealer_id     uuid not null references public.dealers (id),
  part_no       text not null check (char_length(part_no) between 1 and 40),
  name          text not null check (char_length(name) between 2 and 120),
  category      text not null check (category in ('engine', 'brakes', 'electricals', 'body', 'oils', 'accessories', 'other')),
  model_ids     uuid[] not null default '{}',
  unit          text not null default 'piece' check (unit in ('piece', 'set', 'litre')),
  location      text check (char_length(location) <= 40),
  reorder_level numeric(10, 2) check (reorder_level >= 0),
  price         integer not null check (price between 1 and 9999999),
  stock         numeric(10, 2) not null default 0 check (stock >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid,
  deleted_at    timestamptz,
  version       integer not null default 1,
  unique (id, dealer_id),
  unique (dealer_id, part_no)
);
comment on column public.parts.model_ids is 'Models the part fits. Empty means all models.';
comment on column public.parts.stock is 'Sum of part_movements, kept by their trigger. Never set directly.';
-- A stock change is not an edit, so it must not change the version someone is editing.
create trigger parts_touch before insert or update of part_no, name, category, model_ids, unit, location, reorder_level, price, deleted_at
  on public.parts for each row execute function public.touch_row();
create trigger parts_guard before update on public.parts for each row execute function public.guard_columns('id', 'dealer_id');

create table public.part_receipts (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  vendor_id       uuid not null,
  invoice_no      text not null check (char_length(invoice_no) between 1 and 40),
  received_on     date not null,
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  created_by_role text,
  cancelled_at    timestamptz,
  cancelled_by    uuid references public.profiles (id),
  cancel_reason   text check (char_length(cancel_reason) <= 300),
  unique (id, dealer_id),
  foreign key (vendor_id, dealer_id) references public.vendors (id, dealer_id),
  check ((cancelled_at is null) = (cancel_reason is null))
);
create unique index part_receipts_invoice_uq on public.part_receipts (dealer_id, vendor_id, lower(invoice_no)) where cancelled_at is null;
create index part_receipts_date_idx on public.part_receipts (dealer_id, received_on);

create table public.part_receipt_lines (
  receipt_id uuid not null,
  part_id    uuid not null,
  dealer_id  uuid not null references public.dealers (id),
  quantity   numeric(10, 2) not null check (quantity > 0),
  primary key (receipt_id, part_id),
  foreign key (receipt_id, dealer_id) references public.part_receipts (id, dealer_id),
  foreign key (part_id, dealer_id) references public.parts (id, dealer_id)
);
create index part_receipt_lines_part_idx on public.part_receipt_lines (part_id);

create table public.part_movements (
  id              bigint generated always as identity primary key,
  dealer_id       uuid not null references public.dealers (id),
  part_id         uuid not null,
  kind            text not null check (kind in ('opening', 'received', 'receipt_cancelled', 'count', 'damaged', 'lost', 'vendor_return')),
  quantity        numeric(10, 2) not null check (quantity <> 0),
  stock_after     numeric(10, 2) not null,
  receipt_id      uuid,
  note            text check (char_length(note) <= 300),
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  created_by_role text,
  foreign key (part_id, dealer_id) references public.parts (id, dealer_id),
  foreign key (receipt_id, dealer_id) references public.part_receipts (id, dealer_id)
);
create index part_movements_part_idx on public.part_movements (part_id, id);

/* Every movement changes the stock, and writes down the stock after it. */
create function public.part_movement_apply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.parts set stock = stock + new.quantity where id = new.part_id returning stock into new.stock_after;
  return new;
end $$;
create trigger part_movements_apply before insert on public.part_movements for each row execute function public.part_movement_apply();

create function public.part_movements_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Stock history can''t be changed or deleted.' using errcode = '42501';
end $$;
create trigger part_movements_immutable before update or delete on public.part_movements
  for each row execute function public.part_movements_immutable();

alter table public.parts enable row level security;
alter table public.part_receipts enable row level security;
alter table public.part_receipt_lines enable row level security;
alter table public.part_movements enable row level security;
create policy parts_select on public.parts for select to authenticated using (public.can_read_area(dealer_id, 'parts_view'));
create policy part_movements_select on public.part_movements for select to authenticated using (public.can_read_area(dealer_id, 'parts_view'));
create policy part_receipts_select on public.part_receipts for select to authenticated using (public.can_read_area(dealer_id, 'parts_receive'));
create policy part_receipt_lines_select on public.part_receipt_lines for select to authenticated using (public.can_read_area(dealer_id, 'parts_receive'));
revoke all on public.parts, public.part_receipts, public.part_receipt_lines, public.part_movements from anon, authenticated;
grant select on public.parts, public.part_receipts, public.part_receipt_lines, public.part_movements to authenticated;

/* The vendor who last supplied each part, for the reorder list. */
create view public.part_last_vendor with (security_invoker = true) as
select distinct on (l.part_id) l.part_id, l.dealer_id, r.vendor_id, r.received_on
  from public.part_receipt_lines l join public.part_receipts r on r.id = l.receipt_id
 where r.cancelled_at is null
 order by l.part_id, r.received_on desc, r.created_at desc;
revoke all on public.part_last_vendor from anon, authenticated;
grant select on public.part_last_vendor to authenticated;

-- ============================================================ Actions

/* 4 -> "4 pieces", 1 -> "1 piece", 0.80 -> "0.8 litres" */
create function public.part_qty(p numeric, p_unit text) returns text
language sql immutable set search_path = '' as $$
  select trim_scale(p)::text || ' ' || p_unit || case when p = 1 then '' else 's' end
$$;

create function public.check_part_qty(p numeric, p_unit text, p_label text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p is null or p < 0 or p > 999999 then
    raise exception 'Enter the %.', p_label using errcode = '23514';
  elsif p_unit = 'litre' and p <> round(p, 2) then
    raise exception 'Litres can have two decimals at most.' using errcode = '23514';
  elsif p_unit <> 'litre' and p <> trunc(p) then
    raise exception 'Enter a whole number: only litres can have decimals.' using errcode = '23514';
  end if;
end $$;

/* Tidies and checks the typed details of a part. */
create function public.part_input(p_dealer_id uuid, d jsonb) returns public.parts
language plpgsql stable set search_path = '' as $$
declare
  x public.parts;
begin
  x.dealer_id := p_dealer_id;
  x.part_no := upper(public.require_text(d ->> 'part_no', 'Enter the part number.'));
  x.name := public.require_text(d ->> 'name', 'Enter the part''s name.');
  x.category := d ->> 'category';
  x.unit := d ->> 'unit';
  x.location := public.clean_text(d ->> 'location');
  if char_length(x.part_no) > 40 then raise exception 'The part number is too long.' using errcode = '23514'; end if;
  if char_length(x.name) not between 2 and 120 then raise exception 'Enter the part''s name.' using errcode = '23514'; end if;
  if x.category is null or x.category not in ('engine', 'brakes', 'electricals', 'body', 'oils', 'accessories', 'other') then
    raise exception 'Choose the category.' using errcode = '23514';
  end if;
  if x.unit is null or x.unit not in ('piece', 'set', 'litre') then raise exception 'Choose the unit.' using errcode = '23514'; end if;
  if coalesce(d ->> 'price', '') !~ '^[0-9]{1,7}$' or (d ->> 'price')::integer = 0 then
    raise exception 'Enter the selling price in whole rupees.' using errcode = '23514';
  end if;
  x.price := (d ->> 'price')::integer;
  if d ->> 'reorder_level' is not null then
    x.reorder_level := (d ->> 'reorder_level')::numeric;
    perform public.check_part_qty(x.reorder_level, x.unit, 'reorder level');
  end if;
  x.model_ids := coalesce((select array_agg(distinct v::uuid) from jsonb_array_elements_text(coalesce(d -> 'model_ids', '[]'::jsonb)) v), '{}');
  if (select count(*) from public.models m where m.id = any (x.model_ids) and m.dealer_id = p_dealer_id) <> cardinality(x.model_ids) then
    raise exception 'Choose models from your catalogue.' using errcode = '23514';
  end if;
  return x;
end $$;

create function public.assert_part_no_free(p_dealer_id uuid, p_part_no text, p_except uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.parts;
begin
  select * into o from public.parts where dealer_id = p_dealer_id and part_no = p_part_no and id is distinct from p_except;
  if found then
    raise exception 'Part number % is already on your list: %.', p_part_no, o.name || case when o.deleted_at is null then '' else ' (hidden)' end
      using errcode = '23505';
  end if;
end $$;

/* Add a part. Service may do it while receiving; only Backoffice and Admin can give the stock already on the shelf. */
create function public.create_part(p_part jsonb, p_opening numeric default 0) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_receive');
  x public.parts := public.part_input(p.dealer_id, p_part);
  v_opening numeric := coalesce(p_opening, 0);
  v_id uuid;
begin
  if v_opening <> 0 then
    p := public.require_can('parts_manage');
    perform public.check_part_qty(v_opening, x.unit, 'stock you have now');
  end if;
  perform public.assert_part_no_free(p.dealer_id, x.part_no, null);
  insert into public.parts (dealer_id, part_no, name, category, model_ids, unit, location, reorder_level, price)
  values (p.dealer_id, x.part_no, x.name, x.category, x.model_ids, x.unit, x.location, x.reorder_level, x.price) returning id into v_id;
  if v_opening > 0 then
    insert into public.part_movements (dealer_id, part_id, kind, quantity, created_by, created_by_role)
    values (p.dealer_id, v_id, 'opening', v_opening, p.id, p.role);
  end if;
  perform public.log_activity(p.dealer_id, 'part_added', 'part', v_id,
    format('Part %s %s added at %s%s', x.part_no, x.name, public.inr(x.price),
           case when v_opening > 0 then ', with ' || public.part_qty(v_opening, x.unit) || ' in stock' else '' end));
  return v_id;
end $$;

create function public.update_part(p_id uuid, p_version integer, p_part jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_manage');
  o public.parts;
  x public.parts;
begin
  select * into o from public.parts where id = p_id for update;
  perform public.assert_same_dealer(p, o.dealer_id);
  if o.version is distinct from p_version then
    raise exception 'This part was changed by someone else. Close this and try again.' using errcode = '23514';
  end if;
  x := public.part_input(p.dealer_id, p_part);
  if x.unit <> o.unit and exists (select 1 from public.part_movements where part_id = o.id) then
    raise exception 'The unit can''t change once the part has stock history.' using errcode = '23514';
  end if;
  perform public.assert_part_no_free(p.dealer_id, x.part_no, o.id);
  update public.parts set part_no = x.part_no, name = x.name, category = x.category, model_ids = x.model_ids, unit = x.unit,
    location = x.location, reorder_level = x.reorder_level, price = x.price where id = o.id;
  if x.price <> o.price then
    perform public.log_activity(p.dealer_id, 'part_price_changed', 'part', o.id,
      format('Price of %s %s changed from %s to %s', x.part_no, x.name, public.inr(o.price), public.inr(x.price)));
  end if;
end $$;

create function public.set_part_hidden(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_manage');
  o public.parts;
begin
  select * into o from public.parts where id = p_id for update;
  perform public.assert_same_dealer(p, o.dealer_id);
  if (o.deleted_at is not null) = p_hidden then return; end if;
  update public.parts set deleted_at = case when p_hidden then now() end where id = o.id;
  perform public.log_activity(p.dealer_id, case when p_hidden then 'part_hidden' else 'part_shown' end, 'part', o.id,
    format('Part %s %s %s', o.part_no, o.name, case when p_hidden then 'hidden' else 'back on the list' end));
end $$;

/* One delivery of parts. p_lines: [{part_id, quantity}]. Saved together or not at all. */
create function public.receive_parts(p_vendor_id uuid, p_invoice_no text, p_received_on date, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_receive');
  v public.vendors;
  x public.parts;
  l record;
  v_invoice text := public.require_text(p_invoice_no, 'Enter the vendor''s invoice number.');
  v_id uuid;
  v_n integer := 0;
begin
  select * into v from public.vendors where id = p_vendor_id;
  perform public.assert_same_dealer(p, v.dealer_id);
  if v.deleted_at is not null then
    raise exception 'This vendor is hidden. Choose another one.' using errcode = '23514';
  end if;
  if p_received_on is null or p_received_on > public.today_ist() then
    raise exception 'The date received can''t be in the future.' using errcode = '23514';
  end if;
  if char_length(v_invoice) > 40 then
    raise exception 'The invoice number is too long.' using errcode = '23514';
  end if;
  if coalesce(jsonb_typeof(p_lines), '') <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Add at least one part.' using errcode = '23514';
  end if;
  if jsonb_array_length(p_lines) <> (select count(distinct e ->> 'part_id') from jsonb_array_elements(p_lines) e) then
    raise exception 'A part is listed twice. Put its full quantity on one line.' using errcode = '23514';
  end if;
  if exists (select 1 from public.part_receipts r where r.dealer_id = p.dealer_id and r.vendor_id = v.id
              and lower(r.invoice_no) = lower(v_invoice) and r.cancelled_at is null) then
    raise exception 'Invoice % from % is already entered.', v_invoice, v.name using errcode = '23514';
  end if;

  insert into public.part_receipts (dealer_id, vendor_id, invoice_no, received_on, created_by, created_by_role)
  values (p.dealer_id, v.id, v_invoice, p_received_on, p.id, p.role) returning id into v_id;
  -- in a fixed order, so two deliveries saved at once can't block each other
  for l in select (e ->> 'part_id')::uuid as part_id, (e ->> 'quantity')::numeric as quantity from jsonb_array_elements(p_lines) e order by 1 loop
    select * into x from public.parts where id = l.part_id for update;
    perform public.assert_same_dealer(p, x.dealer_id);
    if x.deleted_at is not null then
      raise exception '% is hidden. Show it again before receiving it.', x.name using errcode = '23514';
    end if;
    perform public.check_part_qty(nullif(l.quantity, 0), x.unit, 'quantity of ' || x.name);
    insert into public.part_receipt_lines (receipt_id, part_id, dealer_id, quantity) values (v_id, x.id, p.dealer_id, l.quantity);
    insert into public.part_movements (dealer_id, part_id, kind, quantity, receipt_id, created_by, created_by_role)
    values (p.dealer_id, x.id, 'received', l.quantity, v_id, p.id, p.role);
    v_n := v_n + 1;
  end loop;
  if not v.supplies_parts then
    update public.vendors set supplies_parts = true where id = v.id;
  end if;
  perform public.log_activity(p.dealer_id, 'parts_received', 'part_receipt', v_id,
    format('%s received from %s (invoice %s)', case when v_n = 1 then '1 kind of part' else v_n || ' kinds of parts' end, v.name, v_invoice));
  return v_id;
end $$;

/* Undo a wrong receipt: its parts leave the stock. Not possible once some of them are gone. */
create function public.cancel_part_receipt(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_adjust');
  r public.part_receipts;
  l record;
  v_reason text := public.require_text(p_reason, 'Give a reason for cancelling.');
begin
  select * into r from public.part_receipts where id = p_id for update;
  perform public.assert_same_dealer(p, r.dealer_id);
  if r.cancelled_at is not null then
    raise exception 'This receipt is already cancelled.' using errcode = '23514';
  end if;
  for l in select x.id, x.name, x.unit, x.stock, i.quantity from public.part_receipt_lines i join public.parts x on x.id = i.part_id
            where i.receipt_id = r.id order by x.id for update of x loop
    if l.stock < l.quantity then
      raise exception 'Only % of % left, so this receipt can''t be cancelled. Adjust the stock instead.', public.part_qty(l.stock, l.unit), l.name
        using errcode = '23514';
    end if;
    insert into public.part_movements (dealer_id, part_id, kind, quantity, receipt_id, note, created_by, created_by_role)
    values (r.dealer_id, l.id, 'receipt_cancelled', -l.quantity, r.id, v_reason, p.id, p.role);
  end loop;
  update public.part_receipts set cancelled_at = now(), cancelled_by = p.id, cancel_reason = v_reason where id = r.id;
  perform public.log_activity(r.dealer_id, 'parts_receipt_cancelled', 'part_receipt', r.id,
    format('Parts receipt (invoice %s, %s) cancelled. Reason: %s', r.invoice_no, (select name from public.vendors where id = r.vendor_id), v_reason));
end $$;

/* p_kind 'count': p_quantity is what was counted on the shelf. 'damaged', 'lost', 'vendor_return': how many went. */
create function public.adjust_part(p_id uuid, p_kind text, p_quantity numeric, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_adjust');
  x public.parts;
  v_note text := public.clean_text(p_note);
  v_change numeric;
  v_why text;
begin
  select * into x from public.parts where id = p_id for update;
  perform public.assert_same_dealer(p, x.dealer_id);
  v_why := case p_kind when 'count' then 'count corrected' when 'damaged' then 'damaged' when 'lost' then 'lost' when 'vendor_return' then 'returned to vendor' end;
  if v_why is null then
    raise exception 'Choose the reason.' using errcode = '23514';
  end if;
  perform public.check_part_qty(case when p_kind = 'count' then p_quantity else nullif(p_quantity, 0) end, x.unit, 'quantity');
  v_change := case when p_kind = 'count' then p_quantity - x.stock else -p_quantity end;
  if v_change = 0 then
    raise exception 'The stock is already %.', public.part_qty(x.stock, x.unit) using errcode = '23514';
  end if;
  if x.stock + v_change < 0 then
    raise exception 'Only % in stock.', public.part_qty(x.stock, x.unit) using errcode = '23514';
  end if;
  insert into public.part_movements (dealer_id, part_id, kind, quantity, note, created_by, created_by_role)
  values (x.dealer_id, x.id, p_kind, v_change, v_note, p.id, p.role);
  perform public.log_activity(x.dealer_id, 'part_stock_adjusted', 'part', x.id,
    format('Stock of %s %s changed from %s to %s: %s%s', x.part_no, x.name, trim_scale(x.stock), public.part_qty(x.stock + v_change, x.unit), v_why,
           coalesce('. ' || v_note, '')));
end $$;

-- ============================================================ Only these can be called by the app

revoke all on function public.part_movement_apply(), public.part_movements_immutable(), public.part_qty(numeric, text),
  public.check_part_qty(numeric, text, text), public.part_input(uuid, jsonb), public.assert_part_no_free(uuid, text, uuid),
  public.create_part(jsonb, numeric), public.update_part(uuid, integer, jsonb), public.set_part_hidden(uuid, boolean),
  public.receive_parts(uuid, text, date, jsonb), public.cancel_part_receipt(uuid, text), public.adjust_part(uuid, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.create_part(jsonb, numeric), public.update_part(uuid, integer, jsonb), public.set_part_hidden(uuid, boolean),
  public.receive_parts(uuid, text, date, jsonb), public.cancel_part_receipt(uuid, text), public.adjust_part(uuid, text, numeric, text)
  to authenticated;
