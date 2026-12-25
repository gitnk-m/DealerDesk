-- DealerDesk · Version 2: receipt numbers typed by hand, and Sale no longer sees spare parts (owner, 25/12/2026)
--
--   * Each dealer chooses: the app numbers the receipts (as before), or the number on the paper receipt is typed.
--   * Typed numbers are a series of their own, so they never clash with numbers the app gave earlier.
--   * A typed number is used once. After a receipt is cancelled, its number can be typed again.
--   * missing_receipt_numbers shows the gaps in the typed numbers. Refunds are always numbered by the app.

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
    when 'settings'        then array['admin']                                   -- logins, staff names, returns, log
  end), false)
$function$;

-- ============================================================ The dealer's choice

alter table public.dealers add column manual_receipt_numbers boolean not null default false;
comment on column public.dealers.manual_receipt_numbers is 'Receipt numbers are typed from the paper receipt, not made by the app.';

create function public.set_manual_receipt_numbers(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('settings');
begin
  update public.dealers set manual_receipt_numbers = p_on where id = p.dealer_id and manual_receipt_numbers <> p_on;
  if found then
    perform public.log_activity(p.dealer_id, 'receipt_numbers_changed', 'dealer', p.dealer_id,
      case when p_on then 'Receipt numbers are now typed from the paper receipt' else 'Receipt numbers are now made by the app' end);
  end if;
end $$;

-- ============================================================ Typed numbers

alter table public.payments
  add column manual boolean not null default false,
  drop constraint payments_dealer_id_kind_number_key,
  add check (not manual or kind = 'receipt');
comment on column public.payments.manual is 'The number was typed from a paper receipt.';
create unique index payments_number_uq on public.payments (dealer_id, kind, number) where not manual;
create unique index payments_manual_number_uq on public.payments (dealer_id, number) where manual and cancelled_at is null;

create or replace function public.next_payment_number(p_dealer_id uuid, p_kind text) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('payments:' || p_kind || ':' || p_dealer_id::text, 0));
  return (select coalesce(max(number), 0) + 1 from public.payments where dealer_id = p_dealer_id and kind = p_kind and not manual);
end $$;

drop function public.record_payment(uuid, text, integer, text, date, text);
create function public.record_payment(p_booking_id uuid, p_party text, p_amount integer, p_method text, p_paid_on date, p_note text default null,
                                      p_receipt_no integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('advances');
  b public.bookings;
  m public.booking_money;
  v_due integer;
  v_no integer;
  v_manual boolean;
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

  v_manual := (select d.manual_receipt_numbers from public.dealers d where d.id = b.dealer_id);
  if v_manual then
    if p_receipt_no is null or p_receipt_no < 1 or p_receipt_no > 99999999 then
      raise exception 'Enter the number on the paper receipt.' using errcode = '23514';
    end if;
    v_no := p_receipt_no;
    -- one payment at a time, so the same number can't be saved twice at once
    perform pg_advisory_xact_lock(hashtextextended('payments:receipt:' || b.dealer_id::text, 0));
    if exists (select 1 from public.payments x where x.dealer_id = b.dealer_id and x.kind = 'receipt' and x.manual and x.number = v_no and x.cancelled_at is null) then
      raise exception 'Receipt number % is already used.', v_no using errcode = '23514';
    end if;
  elsif p_receipt_no is not null then
    raise exception 'The app now numbers the receipts itself. Refresh the page and try again.' using errcode = '23514';
  else
    v_no := public.next_payment_number(b.dealer_id, 'receipt');
  end if;
  insert into public.payments (dealer_id, booking_id, kind, number, manual, party, amount, method, paid_on, note, created_by, created_by_role)
  values (b.dealer_id, b.id, 'receipt', v_no, v_manual, p_party, p_amount, p_method, p_paid_on, public.clean_text(p_note), p.id, p.role)
  returning id into v_id;
  perform public.log_activity(b.dealer_id, 'payment_recorded', 'booking', b.id,
    format('Receipt %s: %s from the %s by %s%s', v_no, public.inr(p_amount), p_party, public.method_label(p_method),
           case when b.status = 'retailed' then '' else ' (booking advance)' end));
  return v_id;
end $$;

/* Gaps between the typed numbers, with the dates of the receipts before and after. A cancelled receipt is not a gap. */
create view public.missing_receipt_numbers with (security_invoker = true) as
select g.dealer_id, g.number + 1 as first_no, g.next_no - 1 as last_no, g.next_no - g.number - 1 as missing, g.paid_on as after_on, g.next_on as before_on
  from (select n.*, lead(n.number) over w as next_no, lead(n.paid_on) over w as next_on
          from (select dealer_id, number, min(paid_on) as paid_on from public.payments where manual group by dealer_id, number) n
        window w as (partition by n.dealer_id order by n.number)) g
 where g.next_no > g.number + 1;
revoke all on public.missing_receipt_numbers from anon, authenticated;
grant select on public.missing_receipt_numbers to authenticated;

-- ============================================================ Only these can be called by the app

revoke all on function public.set_manual_receipt_numbers(boolean), public.record_payment(uuid, text, integer, text, date, text, integer)
  from public, anon, authenticated;
grant execute on function public.set_manual_receipt_numbers(boolean), public.record_payment(uuid, text, integer, text, date, text, integer)
  to authenticated;
