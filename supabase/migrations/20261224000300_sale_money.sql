-- DealerDesk · Version 2, step 2: money in bike sales (docs/V2_SALE_MONEY.md)
--
--   * A sale has a price breakup. The on-road price is worked out here, never typed.
--   * Every payment is a numbered receipt, and every refund a numbered refund. They hang on the
--     booking, so an advance carries over to the sale by itself. They are never edited or deleted,
--     only cancelled with a reason.
--   * booking_money works out what is due and what must be paid back, per booking.
--   * Amounts are whole rupees.
-- Sales recorded before this have no amounts ("Amounts not recorded") and no balance.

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
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$function$;

/* 1240000 -> "₹ 12,40,000" */
create function public.inr(p integer) returns text
language sql immutable set search_path = '' as $$
  select '₹ ' || case when p < 0 then '-' else '' end || case when abs(p) < 1000 then abs(p)::text
    else regexp_replace((abs(p) / 1000)::text, '(\d)(?=(\d\d)+$)', '\1,', 'g') || ',' || lpad((abs(p) % 1000)::text, 3, '0') end
$$;

-- ============================================================ The price of a sale

alter table public.retails
  add column ex_showroom         integer check (ex_showroom between 1 and 99999999),
  add column insurance_amount    integer check (insurance_amount between 0 and 99999999),
  add column registration_amount integer check (registration_amount between 0 and 99999999),
  add column accessories_amount  integer check (accessories_amount between 0 and 99999999),
  add column discount_amount     integer check (discount_amount between 0 and 99999999),
  add column exchange_amount     integer check (exchange_amount between 0 and 99999999),
  add column down_payment        integer check (down_payment between 0 and 99999999),
  add column finance_amount      integer check (finance_amount between 1 and 99999999),
  add column on_road_price       integer generated always as
    (ex_showroom + insurance_amount + registration_amount + accessories_amount - discount_amount) stored,
  add constraint retails_amounts_complete check (
    num_nonnulls(ex_showroom, insurance_amount, registration_amount, accessories_amount, discount_amount, exchange_amount) in (0, 6)),
  add constraint retails_price_covers check (
    ex_showroom is null
    or (ex_showroom + insurance_amount + registration_amount + accessories_amount - discount_amount > 0
        and exchange_amount <= ex_showroom + insurance_amount + registration_amount + accessories_amount - discount_amount)),
  add constraint retails_finance_split check (
    case when ex_showroom is null or payment_method = 'cash' then down_payment is null and finance_amount is null
         else down_payment is not null and finance_amount is not null
              and down_payment + finance_amount
                  = ex_showroom + insurance_amount + registration_amount + accessories_amount - discount_amount - exchange_amount end);
comment on column public.retails.ex_showroom is 'Null on sales recorded before version 2: amounts not recorded.';

-- ============================================================ Receipts and refunds

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  dealer_id       uuid not null references public.dealers (id),
  booking_id      uuid not null,
  kind            text not null check (kind in ('receipt', 'refund', 'kept')),
  number          integer check (number > 0),
  party           text not null default 'customer' check (party in ('customer', 'financier')),
  amount          integer not null check (amount between 1 and 99999999),
  method          text check (method in ('cash', 'upi', 'card', 'bank_transfer', 'cheque')),
  paid_on         date not null default public.today_ist(),
  note            text check (char_length(note) <= 300),
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  created_by_role text,
  cancelled_at    timestamptz,
  cancelled_by    uuid references public.profiles (id),
  cancel_reason   text check (char_length(cancel_reason) <= 300),
  unique (id, dealer_id),
  unique (dealer_id, kind, number),
  foreign key (booking_id, dealer_id) references public.bookings (id, dealer_id),
  check ((kind = 'kept') = (number is null)),
  check ((kind = 'kept') = (method is null)),
  check (kind <> 'kept' or note is not null),
  check ((cancelled_at is null) = (cancel_reason is null))
);
comment on table public.payments is 'Money in (receipt), money paid back (refund), and advances the dealer keeps (kept). Never edited or deleted, only cancelled.';
create index payments_booking_idx on public.payments (booking_id);
create index payments_paid_on_idx on public.payments (dealer_id, paid_on);

/* A payment can only be cancelled, once. Nothing else about it changes, and it is never deleted. */
create function public.payments_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.cancelled_at is null and new.cancelled_at is not null
     and to_jsonb(new) - array['cancelled_at', 'cancelled_by', 'cancel_reason']
       = to_jsonb(old) - array['cancelled_at', 'cancelled_by', 'cancel_reason'] then
    return new;
  end if;
  raise exception 'Receipts and refunds can''t be changed or deleted. Cancel it and make a new one.' using errcode = '42501';
end $$;
create trigger payments_immutable before update or delete on public.payments
  for each row execute function public.payments_immutable();

alter table public.payments enable row level security;
create policy payments_select on public.payments for select to authenticated using (public.can_read_area(dealer_id, 'money_view'));
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

-- ============================================================ What is due, and what must be paid back

/* One row per booking. "share" is what the customer or financier has to pay in all.
   Open booking: no price yet, so nothing is due.  Sold: share - received + refunded; if that is below zero
   it must be paid back.  Cancelled or returned: whatever was received and not yet refunded or kept. */
create view public.booking_money with (security_invoker = true) as
select x.*,
  case when x.sold then greatest(x.customer_share - x.customer_received + x.customer_refunded, 0) else 0 end as customer_due,
  case when x.sold then greatest(x.financier_share - x.financier_received + x.financier_refunded, 0) else 0 end as financier_due,
  case when x.sold then greatest(x.customer_received - x.customer_refunded - x.customer_share, 0)
       when x.closed then x.customer_received - x.customer_refunded - x.customer_kept else 0 end as customer_refund,
  case when x.sold then greatest(x.financier_received - x.financier_refunded - x.financier_share, 0)
       when x.closed then x.financier_received - x.financier_refunded - x.financier_kept else 0 end as financier_refund
from (
  select b.id as booking_id, b.dealer_id, b.status as booking_status, b.cancelled_at,
    r.id as retail_id, r.invoice_no, r.retail_date, r.returned_on, r.payment_method, r.on_road_price, r.exchange_amount,
    c.name as customer_name, c.mobile as customer_mobile,
    concat_ws(' ', mk.name, mo.name) as model_name, va.name as variant_name, b.colour,
    f.name as financier_name,
    b.status in ('cancelled', 'returned') as closed,
    coalesce(b.status = 'retailed' and r.on_road_price is not null, false) as sold,
    case when r.payment_method = 'finance' then r.down_payment else r.on_road_price - r.exchange_amount end as customer_share,
    case when r.on_road_price is null then null else coalesce(r.finance_amount, 0) end as financier_share,
    coalesce(p.customer_received, 0) as customer_received, coalesce(p.customer_refunded, 0) as customer_refunded, coalesce(p.customer_kept, 0) as customer_kept,
    coalesce(p.financier_received, 0) as financier_received, coalesce(p.financier_refunded, 0) as financier_refunded, coalesce(p.financier_kept, 0) as financier_kept
  from public.bookings b
  join public.customers c on c.id = b.customer_id
  join public.variants va on va.id = b.variant_id
  join public.models mo on mo.id = va.model_id
  join public.manufacturers mk on mk.id = mo.manufacturer_id
  left join public.retails r on r.booking_id = b.id and r.deleted_at is null
  left join public.financiers f on f.id = r.financier_id
  left join (
    select booking_id,
      sum(amount) filter (where kind = 'receipt' and party = 'customer')::integer  as customer_received,
      sum(amount) filter (where kind = 'refund'  and party = 'customer')::integer  as customer_refunded,
      sum(amount) filter (where kind = 'kept'    and party = 'customer')::integer  as customer_kept,
      sum(amount) filter (where kind = 'receipt' and party = 'financier')::integer as financier_received,
      sum(amount) filter (where kind = 'refund'  and party = 'financier')::integer as financier_refunded,
      sum(amount) filter (where kind = 'kept'    and party = 'financier')::integer as financier_kept
    from public.payments where cancelled_at is null group by booking_id
  ) p on p.booking_id = b.id
  where b.deleted_at is null
) x;
revoke all on public.booking_money from anon, authenticated;
grant select on public.booking_money to authenticated;

-- ============================================================ Saving the amounts of a sale

create function public.rupees(d jsonb, p_key text, p_label text, p_required boolean default false) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  v text := nullif(trim(d ->> p_key), '');
begin
  if v is null and not p_required then return 0; end if;
  if v is null or v !~ '^[0-9]{1,8}$' or (p_required and v::integer = 0) then
    raise exception 'Enter the % in whole rupees.', p_label using errcode = '23514';
  end if;
  return v::integer;
end $$;

/* Checks and writes the price breakup. A finance sale's down payment and finance amount must make up the rest. */
create function public.apply_sale_amounts(p_retail_id uuid, d jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.retails;
  v_ex integer := public.rupees(d, 'ex_showroom', 'ex-showroom price', true);
  v_ins integer := public.rupees(d, 'insurance_amount', 'insurance amount');
  v_reg integer := public.rupees(d, 'registration_amount', 'registration charges');
  v_acc integer := public.rupees(d, 'accessories_amount', 'accessories amount');
  v_dis integer := public.rupees(d, 'discount_amount', 'discount');
  v_exc integer := public.rupees(d, 'exchange_amount', 'exchange amount');
  v_down integer;
  v_fin integer;
  v_price integer := v_ex + v_ins + v_reg + v_acc - v_dis;
begin
  select * into r from public.retails where id = p_retail_id;
  if v_price <= 0 then
    raise exception 'The discount can''t be as much as the whole price.' using errcode = '23514';
  end if;
  if v_exc > v_price then
    raise exception 'The exchange amount can''t be more than the on-road price.' using errcode = '23514';
  end if;
  if r.payment_method = 'finance' then
    v_down := public.rupees(d, 'down_payment', 'down payment');
    v_fin := public.rupees(d, 'finance_amount', 'finance amount', true);
    if v_down + v_fin <> v_price - v_exc then
      raise exception 'The down payment and finance amount must add up to %.', public.inr(v_price - v_exc) using errcode = '23514';
    end if;
  end if;
  update public.retails
     set ex_showroom = v_ex, insurance_amount = v_ins, registration_amount = v_reg, accessories_amount = v_acc,
         discount_amount = v_dis, exchange_amount = v_exc, down_payment = v_down, finance_amount = v_fin
   where id = p_retail_id;
end $$;

drop function public.record_retail(uuid, text, date, text, uuid, jsonb);
CREATE OR REPLACE FUNCTION public.record_retail(p_booking_id uuid, p_invoice_no text, p_retail_date date, p_payment_method text, p_financier_id uuid DEFAULT NULL::uuid, p_details jsonb DEFAULT NULL::jsonb, p_amounts jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.profiles := public.require_can('bookings');
  b public.bookings;
  v public.vehicles;
  v_invoice text := upper(public.require_text(p_invoice_no, 'Enter the invoice number.'));
  v_financier text;
  v_id uuid;
  v_services integer;
  m public.booking_money;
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
  perform public.apply_sale_amounts(v_id, p_amounts);
  update public.vehicles set status = 'retailed' where id = v.id;
  update public.bookings set status = 'retailed' where id = b.id;
  -- the booking advance carries over: it can't be more than the customer has to pay
  select * into m from public.booking_money where booking_id = b.id;
  if m.customer_refund > 0 then
    raise exception 'The advance of % is more than the customer has to pay (%). Correct the amounts.',
      public.inr(m.customer_received - m.customer_refunded), public.inr(m.customer_share) using errcode = '23514';
  end if;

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
    format('Retailed %s (invoice %s, %s, on-road %s); %s services scheduled', v.chassis_no, v_invoice,
           case when p_payment_method = 'finance' then 'finance by ' || v_financier else 'cash' end,
           public.inr((select on_road_price from public.retails where id = v_id)), v_services),
    jsonb_build_object('vehicle_id', v.id, 'booking_id', b.id));
  return v_id;
end $function$;

/* Backoffice or Admin: correct the amounts of a sale, with a reason; or add them to a sale from before version 2.
   If more was already paid than the new price, the extra shows under Refund pending. */
create function public.save_sale_amounts(p_retail_id uuid, p_amounts jsonb, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('accounts');
  r public.retails;
  n public.retails;
  v_reason text;
  v_old jsonb;
  v_new jsonb;
  v_changes text;
begin
  perform 1 from public.bookings b join public.retails x on x.booking_id = b.id where x.id = p_retail_id for update of b;
  select * into r from public.retails where id = p_retail_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, r.dealer_id);
  if r.status <> 'active' then
    raise exception 'This bike was returned, so its amounts can''t be changed.' using errcode = '23514';
  end if;
  if r.ex_showroom is not null then
    v_reason := public.require_text(p_reason, 'Give a reason for changing the amounts.');
  end if;
  perform public.apply_sale_amounts(r.id, p_amounts);
  select * into n from public.retails where id = r.id;
  v_old := to_jsonb(r);
  v_new := to_jsonb(n);
  if r.ex_showroom is null then
    perform public.log_activity(r.dealer_id, 'sale_amounts_saved', 'retail', r.id,
      format('Sale amounts added (invoice %s): on-road %s', r.invoice_no, public.inr(n.on_road_price)));
    return;
  end if;
  select string_agg(format('%s %s to %s', l.value, coalesce(public.inr((v_old ->> l.key)::integer), 'none'),
                           coalesce(public.inr((v_new ->> l.key)::integer), 'none')), ', ' order by l.seq)
    into v_changes
    from (values (1, 'ex_showroom', 'ex-showroom'), (2, 'insurance_amount', 'insurance'), (3, 'registration_amount', 'registration'),
                 (4, 'accessories_amount', 'accessories'), (5, 'discount_amount', 'discount'), (6, 'exchange_amount', 'exchange'),
                 (7, 'down_payment', 'down payment'), (8, 'finance_amount', 'finance amount'), (9, 'on_road_price', 'on-road price')) l (seq, key, value)
   where v_old -> l.key is distinct from v_new -> l.key;
  if v_changes is null then
    raise exception 'Nothing was changed.' using errcode = '23514';
  end if;
  perform public.log_activity(r.dealer_id, 'sale_amounts_changed', 'retail', r.id,
    format('Sale amounts changed (invoice %s): %s. Reason: %s', r.invoice_no, v_changes, v_reason));
end $$;

-- ============================================================ Payments, refunds and cancelling them

/* The next receipt or refund number of a dealer. The lock makes two people saving at once wait for each other. */
create function public.next_payment_number(p_dealer_id uuid, p_kind text) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('payments:' || p_kind || ':' || p_dealer_id::text, 0));
  return (select coalesce(max(number), 0) + 1 from public.payments where dealer_id = p_dealer_id and kind = p_kind);
end $$;

create function public.check_payment_input(p_party text, p_method text, p_paid_on date) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_party is null or p_party not in ('customer', 'financier') then
    raise exception 'Choose customer or financier.' using errcode = '23514';
  end if;
  if p_method is null or p_method not in ('cash', 'upi', 'card', 'bank_transfer', 'cheque') then
    raise exception 'Choose how the money was paid.' using errcode = '23514';
  end if;
  if p_paid_on is null or p_paid_on > public.today_ist() then
    raise exception 'The payment date can''t be in the future.' using errcode = '23514';
  end if;
end $$;

create function public.method_label(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'cash' then 'cash' when 'upi' then 'UPI' when 'card' then 'card' when 'bank_transfer' then 'bank transfer' when 'cheque' then 'cheque' end
$$;

/* A receipt. On an open booking it is an advance (Sale, Backoffice, Admin); on a sale, any payment up to the balance (Backoffice, Admin). */
create function public.record_payment(p_booking_id uuid, p_party text, p_amount integer, p_method text, p_paid_on date, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('advances');
  b public.bookings;
  m public.booking_money;
  v_due integer;
  v_no integer;
  v_id uuid;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  perform public.check_payment_input(p_party, p_method, p_paid_on);
  if p_amount is null or p_amount < 1 or p_amount > 99999999 then
    raise exception 'Enter the amount in whole rupees.' using errcode = '23514';
  end if;
  if b.status in ('cancelled', 'returned') then
    raise exception 'This booking is closed, so no payment can be added.' using errcode = '23514';
  elsif b.status = 'retailed' then
    p := public.require_can('accounts');
    select * into m from public.booking_money where booking_id = b.id;
    if not m.sold then
      raise exception 'Add the sale amounts first.' using errcode = '23514';
    end if;
    if p_party = 'financier' and m.payment_method <> 'finance' then
      raise exception 'A cash sale has no financier.' using errcode = '23514';
    end if;
    v_due := case p_party when 'financier' then m.financier_due else m.customer_due end;
    if v_due = 0 then
      raise exception 'Nothing is due from the %.', p_party using errcode = '23514';
    end if;
    if p_amount > v_due then
      raise exception 'Only % is due from the %.', public.inr(v_due), p_party using errcode = '23514';
    end if;
  elsif p_party = 'financier' then
    raise exception 'The financier pays after the retail.' using errcode = '23514';
  end if;

  v_no := public.next_payment_number(b.dealer_id, 'receipt');
  insert into public.payments (dealer_id, booking_id, kind, number, party, amount, method, paid_on, note, created_by, created_by_role)
  values (b.dealer_id, b.id, 'receipt', v_no, p_party, p_amount, p_method, p_paid_on, public.clean_text(p_note), p.id, p.role)
  returning id into v_id;
  perform public.log_activity(b.dealer_id, 'payment_recorded', 'booking', b.id,
    format('Receipt %s: %s from the %s by %s%s', v_no, public.inr(p_amount), p_party, public.method_label(p_method),
           case when b.status = 'retailed' then '' else ' (booking advance)' end));
  return v_id;
end $$;

/* Money paid back, for a cancelled booking, a returned bike or a payment above the price.
   On a cancelled booking or returned bike the dealer may keep part of it, with a reason. */
create function public.record_refund(p_booking_id uuid, p_party text, p_amount integer, p_method text, p_paid_on date,
                                     p_kept_amount integer default 0, p_kept_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('accounts');
  b public.bookings;
  m public.booking_money;
  v_amount integer := coalesce(p_amount, 0);
  v_kept integer := coalesce(p_kept_amount, 0);
  v_pending integer;
  v_reason text;
  v_no integer;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, b.dealer_id);
  if v_amount < 0 or v_kept < 0 or v_amount > 99999999 or v_kept > 99999999 or v_amount + v_kept = 0 then
    raise exception 'Enter the amount in whole rupees.' using errcode = '23514';
  end if;
  perform public.check_payment_input(p_party, case when v_amount > 0 then p_method else 'cash' end, p_paid_on);
  select * into m from public.booking_money where booking_id = b.id;
  v_pending := case p_party when 'financier' then m.financier_refund else m.customer_refund end;
  if v_pending = 0 then
    raise exception 'Nothing is to be paid back to the %.', p_party using errcode = '23514';
  end if;
  if v_amount + v_kept > v_pending then
    raise exception 'Only % is to be paid back to the %.', public.inr(v_pending), p_party using errcode = '23514';
  end if;
  if v_kept > 0 then
    if not m.closed then
      raise exception 'Only money of a cancelled booking or returned bike can be kept.' using errcode = '23514';
    end if;
    v_reason := public.require_text(p_kept_reason, 'Give a reason for keeping part of the money.');
  end if;

  if v_amount > 0 then
    v_no := public.next_payment_number(b.dealer_id, 'refund');
    insert into public.payments (dealer_id, booking_id, kind, number, party, amount, method, paid_on, created_by, created_by_role)
    values (b.dealer_id, b.id, 'refund', v_no, p_party, v_amount, p_method, p_paid_on, p.id, p.role);
    perform public.log_activity(b.dealer_id, 'refund_recorded', 'booking', b.id,
      format('Refund %s: %s to the %s by %s', v_no, public.inr(v_amount), p_party, public.method_label(p_method)));
  end if;
  if v_kept > 0 then
    insert into public.payments (dealer_id, booking_id, kind, party, amount, paid_on, note, created_by, created_by_role)
    values (b.dealer_id, b.id, 'kept', p_party, v_kept, p_paid_on, v_reason, p.id, p.role);
    perform public.log_activity(b.dealer_id, 'amount_kept', 'booking', b.id,
      format('%s of the %s''s money kept. Reason: %s', public.inr(v_kept), p_party, v_reason));
  end if;
end $$;

/* Cancel a wrong receipt, refund or kept amount. It keeps its number. */
create function public.cancel_payment(p_payment_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('accounts');
  x public.payments;
  m public.booking_money;
  v_reason text := public.require_text(p_reason, 'Give a reason for cancelling.');
  v_what text;
begin
  perform 1 from public.bookings b join public.payments y on y.booking_id = b.id where y.id = p_payment_id for update of b;
  select * into x from public.payments where id = p_payment_id for update;
  perform public.assert_same_dealer(p, x.dealer_id);
  if x.cancelled_at is not null then
    raise exception 'This is already cancelled.' using errcode = '23514';
  end if;
  select * into m from public.booking_money where booking_id = x.booking_id;
  if x.kind = 'receipt' and m.closed
     and x.amount > (case x.party when 'financier' then m.financier_refund else m.customer_refund end) then
    raise exception 'This money was already paid back or kept. Cancel that entry first.' using errcode = '23514';
  end if;
  update public.payments set cancelled_at = now(), cancelled_by = p.id, cancel_reason = v_reason where id = x.id;
  v_what := case x.kind when 'receipt' then 'Receipt ' || x.number when 'refund' then 'Refund ' || x.number else 'Amount kept' end;
  perform public.log_activity(x.dealer_id, 'payment_cancelled', 'booking', x.booking_id,
    format('%s (%s) cancelled. Reason: %s', v_what, public.inr(x.amount), v_reason));
end $$;

-- ============================================================ Only these can be called by the app

revoke all on function public.inr(integer), public.rupees(jsonb, text, text, boolean), public.payments_immutable(),
  public.apply_sale_amounts(uuid, jsonb), public.next_payment_number(uuid, text), public.check_payment_input(text, text, date),
  public.method_label(text), public.record_retail(uuid, text, date, text, uuid, jsonb, jsonb), public.save_sale_amounts(uuid, jsonb, text),
  public.record_payment(uuid, text, integer, text, date, text), public.record_refund(uuid, text, integer, text, date, integer, text),
  public.cancel_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.record_retail(uuid, text, date, text, uuid, jsonb, jsonb), public.save_sale_amounts(uuid, jsonb, text),
  public.record_payment(uuid, text, integer, text, date, text), public.record_refund(uuid, text, integer, text, date, integer, text),
  public.cancel_payment(uuid, text) to authenticated;
