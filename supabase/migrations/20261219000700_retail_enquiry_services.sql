-- DealerDesk · A retailed sale closes its enquiry as "Retailed", and the Admin sets the service reminder window.
--
-- 1. When a booking is retailed, the enquiry it came from changes from Booked to Retailed and its history
--    gets "Retailed: invoice …". If the customer later returns the bike, the enquiry stays Retailed and its
--    history gets "Bike returned by customer: reason". Done by a trigger on retails, so record_retail and
--    return_retail stay as they are. Sales recorded before this migration are backfilled.
-- 2. set_service_reminder_days: the Admin chooses how many days before the due date a service becomes Due.

alter table public.enquiries drop constraint enquiries_status_check;
alter table public.enquiries add constraint enquiries_status_check
  check (status in ('open', 'booked', 'lost', 'cancelled', 'retailed'));

-- Runs inside record_retail / return_retail (clients cannot write retails directly).
-- Not security definer: it acts with the rights of the action that fired it.
create or replace function public.retail_to_enquiry() returns trigger
language plpgsql set search_path = '' as $$
declare
  e public.enquiries;
begin
  select en.* into e
    from public.bookings b join public.enquiries en on en.id = b.enquiry_id
   where b.id = new.booking_id;
  if e.id is null then
    return null;
  end if;

  if tg_op = 'INSERT' then
    update public.enquiries set status = 'retailed', closed_at = coalesce(closed_at, now()), next_follow_up_on = null
     where id = e.id and status in ('booked', 'open');
    insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_by)
    values (e.dealer_id, e.customer_id, e.owner_id, e.id, 'retailed',
            format('Retailed: invoice %s, %s', new.invoice_no, to_char(new.retail_date, 'DD/MM/YYYY')),
            coalesce(auth.uid(), new.created_by));
  elsif new.status = 'returned' and old.status = 'active' then
    insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_by)
    values (e.dealer_id, e.customer_id, e.owner_id, e.id, 'bike_returned',
            format('Bike returned by customer: %s', new.return_reason), coalesce(auth.uid(), new.created_by));
  end if;
  return null;
end $$;

create trigger retails_to_enquiry after insert or update of status on public.retails
  for each row execute function public.retail_to_enquiry();

-- Backfill: sales recorded before this migration
insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
select e.dealer_id, e.customer_id, e.owner_id, e.id, 'retailed',
       format('Retailed: invoice %s, %s', r.invoice_no, to_char(r.retail_date, 'DD/MM/YYYY')), r.created_at, r.created_by
  from public.retails r
  join public.bookings b on b.id = r.booking_id
  join public.enquiries e on e.id = b.enquiry_id
 where e.status = 'booked' and r.deleted_at is null;

insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
select e.dealer_id, e.customer_id, e.owner_id, e.id, 'bike_returned',
       format('Bike returned by customer: %s', r.return_reason), coalesce(r.updated_at, now()), e.owner_id
  from public.retails r
  join public.bookings b on b.id = r.booking_id
  join public.enquiries e on e.id = b.enquiry_id
 where e.status = 'booked' and r.status = 'returned' and r.deleted_at is null;

update public.enquiries e set status = 'retailed', next_follow_up_on = null, closed_at = coalesce(e.closed_at, now())
  from public.bookings b
  join public.retails r on r.booking_id = b.id and r.deleted_at is null
 where b.enquiry_id = e.id and e.status = 'booked';

-- ---------------------------------------------------------------------------
-- Service reminder window (Admin)
-- ---------------------------------------------------------------------------

create or replace function public.set_service_reminder_days(p_days integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
  v_old integer;
begin
  if p_days is null or p_days < 0 or p_days > 60 then
    raise exception 'Choose between 0 and 60 days.' using errcode = '23514';
  end if;
  select service_reminder_days into v_old from public.dealers where id = p.dealer_id for update;
  if v_old = p_days then
    return;
  end if;
  update public.dealers set service_reminder_days = p_days where id = p.dealer_id;
  perform public.log_activity(p.dealer_id, 'service_reminder_changed', 'dealer', p.dealer_id,
    format('Service reminders now start %s days before the due date (was %s)', p_days, v_old));
end $$;

revoke execute on function public.retail_to_enquiry() from public, anon, authenticated;
revoke execute on function public.set_service_reminder_days(integer) from public, anon, authenticated;
grant execute on function public.set_service_reminder_days(integer) to authenticated;
