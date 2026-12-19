-- DealerDesk · A cancelled booking closes its enquiry as "Booking cancelled".
-- The enquiry's history gets an entry with the reason. If the customer is interested
-- again, a new enquiry is added (as for lost enquiries).

alter table public.enquiries drop constraint enquiries_status_check;
alter table public.enquiries add constraint enquiries_status_check
  check (status in ('open', 'booked', 'lost', 'cancelled'));

create or replace function public.cancel_booking(p_booking_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
  b public.bookings;
  v_reason text := public.require_text(p_reason, 'Give a reason for cancelling the booking.');
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null for update;
  perform public.assert_can_act(p, b.dealer_id, b.owner_id);
  if b.status not in ('needs_vehicle', 'vehicle_blocked') then
    raise exception 'Only bookings that are not yet retailed can be cancelled.' using errcode = '23514';
  end if;
  if b.vehicle_id is not null then
    update public.vehicles set status = 'in_stock', booking_id = null where id = b.vehicle_id;
  end if;
  update public.bookings
     set status = 'cancelled', vehicle_id = null, cancel_reason = v_reason, cancelled_at = now()
   where id = b.id;
  if b.enquiry_id is not null then
    update public.enquiries set status = 'cancelled', closed_at = now(), next_follow_up_on = null
     where id = b.enquiry_id and status = 'booked';
    insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_by)
    values (b.dealer_id, b.customer_id, b.owner_id, b.enquiry_id, 'booking_cancelled', format('Booking cancelled: %s', v_reason), p.id);
  end if;
  perform public.log_activity(b.dealer_id, 'booking_cancelled', 'booking', b.id,
    format('Booking cancelled: %s', v_reason), jsonb_build_object('released_vehicle_id', b.vehicle_id));
end $$;

-- Bookings cancelled before this change: close their enquiries the same way.
insert into public.follow_ups (dealer_id, customer_id, owner_id, enquiry_id, outcome, note, created_at, created_by)
select b.dealer_id, b.customer_id, b.owner_id, b.enquiry_id, 'booking_cancelled',
       format('Booking cancelled: %s', b.cancel_reason), coalesce(b.cancelled_at, now()), b.owner_id
  from public.bookings b join public.enquiries e on e.id = b.enquiry_id
 where b.status = 'cancelled' and e.status = 'booked';
update public.enquiries e set status = 'cancelled', closed_at = coalesce(b.cancelled_at, now())
  from public.bookings b
 where b.enquiry_id = e.id and b.status = 'cancelled' and e.status = 'booked';
