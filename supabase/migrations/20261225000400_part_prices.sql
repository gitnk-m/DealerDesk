-- DealerDesk · Version 2: change selling prices, also while receiving parts (docs/V2_BUILD_ORDER.md, "Price changes by Service")
--
--   * Admin, Service and Backoffice may change a selling price. The part's other details stay with Admin and Backoffice.
--   * A delivery can bring new prices. They are saved with it, together or not at all.
--   * Every change is in the activity log with the old and the new price. Bills already made keep theirs.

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
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$function$;

/* Changes one price and logs it. p_old is the price the person saw, so nobody undoes a change they haven't seen. */
create function public.apply_part_price(p public.profiles, x public.parts, p_old text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_new integer;
begin
  if not public.role_can(p.role, 'parts_price') then
    raise exception 'Your login can''t change prices.' using errcode = '42501';
  end if;
  if coalesce(p_new, '') !~ '^[0-9]{1,7}$' or p_new::integer = 0 then
    raise exception 'Enter the selling price of % in whole rupees.', x.name using errcode = '23514';
  end if;
  v_new := p_new::integer;
  if v_new = x.price then return; end if;
  if p_old is distinct from x.price::text then
    raise exception 'The price of % was just changed to %. Check it and save again.', x.name, public.inr(x.price) using errcode = '23514';
  end if;
  update public.parts set price = v_new where id = x.id;
  perform public.log_activity(p.dealer_id, 'part_price_changed', 'part', x.id,
    format('Price of %s %s changed from %s to %s', x.part_no, x.name, public.inr(x.price), public.inr(v_new)));
end $$;

/* Only the price of a part. */
create function public.set_part_price(p_id uuid, p_old_price integer, p_price integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_price');
  x public.parts;
begin
  select * into x from public.parts where id = p_id for update;
  perform public.assert_same_dealer(p, x.dealer_id);
  perform public.apply_part_price(p, x, p_old_price::text, p_price::text);
end $$;

/* One delivery of parts. p_lines: [{part_id, quantity}]. p_prices: only the prices that change,
   [{part_id, old_price, price}]. Saved together or not at all. */
drop function public.receive_parts(uuid, text, date, jsonb);
create function public.receive_parts(p_vendor_id uuid, p_invoice_no text, p_received_on date, p_lines jsonb,
                                     p_prices jsonb default '[]') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('parts_receive');
  v public.vendors;
  x public.parts;
  l record;
  c jsonb;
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
  if coalesce(jsonb_typeof(p_prices), '') <> 'array' then
    raise exception 'Check the prices and save again.' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_prices) e
              where not exists (select 1 from jsonb_array_elements(p_lines) n where n ->> 'part_id' = e ->> 'part_id')) then
    raise exception 'A price was sent for a part that isn''t in this delivery.' using errcode = '23514';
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
    for c in select e from jsonb_array_elements(p_prices) e where e ->> 'part_id' = x.id::text loop
      perform public.apply_part_price(p, x, c ->> 'old_price', c ->> 'price');
    end loop;
    v_n := v_n + 1;
  end loop;
  if not v.supplies_parts then
    update public.vendors set supplies_parts = true where id = v.id;
  end if;
  perform public.log_activity(p.dealer_id, 'parts_received', 'part_receipt', v_id,
    format('%s received from %s (invoice %s)', case when v_n = 1 then '1 kind of part' else v_n || ' kinds of parts' end, v.name, v_invoice));
  return v_id;
end $$;

-- ============================================================ Only these can be called by the app

revoke all on function public.apply_part_price(public.profiles, public.parts, text, text), public.set_part_price(uuid, integer, integer),
  public.receive_parts(uuid, text, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.set_part_price(uuid, integer, integer), public.receive_parts(uuid, text, date, jsonb, jsonb) to authenticated;
