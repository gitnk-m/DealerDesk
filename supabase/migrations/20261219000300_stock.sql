-- DealerDesk · Vehicle stock
-- 1. Return a vehicle to its vendor (rare): Admin only, in-stock vehicles only, date and reason required.
--    The record stays with status 'returned_to_vendor'. See docs/WORKFLOW.md section 3.
-- 2. Remove a vehicle entered by mistake: Admin only, in stock only, reason required (soft delete).
-- 3. Chassis and engine numbers stay unique among vehicles the dealer holds, so a bike returned
--    to the vendor can be received again later as a new record.

alter table public.vehicles add column returned_on date;
alter table public.vehicles add column return_reason text check (return_reason is null or char_length(return_reason) <= 300);

alter table public.vehicles drop constraint vehicles_status_check;
alter table public.vehicles add constraint vehicles_status_check
  check (status in ('in_stock', 'blocked', 'retailed', 'returned_to_vendor'));

-- a booking is linked exactly while the vehicle is blocked or retailed
alter table public.vehicles drop constraint vehicles_check;
alter table public.vehicles add constraint vehicles_booking_link
  check ((status in ('blocked', 'retailed')) = (booking_id is not null));
alter table public.vehicles add constraint vehicles_return_details
  check ((status = 'returned_to_vendor') = (returned_on is not null and return_reason is not null));

drop index public.vehicles_chassis_uq;
drop index public.vehicles_engine_uq;
create unique index vehicles_chassis_uq on public.vehicles (dealer_id, chassis_no)
  where deleted_at is null and status <> 'returned_to_vendor';
create unique index vehicles_engine_uq on public.vehicles (dealer_id, engine_no)
  where deleted_at is null and status <> 'returned_to_vendor';

-- returned_on / return_reason are set only by the action below
drop trigger vehicles_guard on public.vehicles;
create trigger vehicles_guard before update on public.vehicles
  for each row execute function public.guard_columns('id', 'dealer_id', 'status', 'booking_id', 'deleted_at', 'returned_on', 'return_reason');

create or replace function public.return_vehicle_to_vendor(p_vehicle_id uuid, p_returned_on date, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
  v public.vehicles;
  v_reason text := public.require_text(p_reason, 'Give a reason for returning the vehicle.');
  v_vendor text;
begin
  select * into v from public.vehicles where id = p_vehicle_id and dealer_id = p.dealer_id and deleted_at is null for update;
  if v.id is null then
    raise exception 'Vehicle not found.' using errcode = '23503';
  end if;
  if v.status <> 'in_stock' then
    raise exception 'Only a vehicle in stock can be returned. Release it from its booking first.' using errcode = '23514';
  end if;
  if p_returned_on is null or p_returned_on > public.today_ist() then
    raise exception 'The return date can''t be in the future.' using errcode = '23514';
  end if;
  if p_returned_on < v.received_on then
    raise exception 'The return date can''t be before the vehicle was received.' using errcode = '23514';
  end if;
  update public.vehicles
     set status = 'returned_to_vendor', returned_on = p_returned_on, return_reason = v_reason
   where id = v.id;
  select name into v_vendor from public.vendors where id = v.vendor_id;
  perform public.log_activity(p.dealer_id, 'vehicle_returned_to_vendor', 'vehicle', v.id,
    format('%s returned to %s on %s: %s', v.chassis_no, coalesce(v_vendor, 'the vendor'),
           to_char(p_returned_on, 'DD/MM/YYYY'), v_reason));
end $$;

create or replace function public.remove_vehicle(p_vehicle_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
  v public.vehicles;
  v_reason text := public.require_text(p_reason, 'Give a reason for removing the vehicle.');
begin
  select * into v from public.vehicles where id = p_vehicle_id and dealer_id = p.dealer_id and deleted_at is null for update;
  if v.id is null then
    raise exception 'Vehicle not found.' using errcode = '23503';
  end if;
  if v.status <> 'in_stock' then
    raise exception 'Only a vehicle in stock can be removed.' using errcode = '23514';
  end if;
  update public.vehicles set deleted_at = now() where id = v.id;
  perform public.log_activity(p.dealer_id, 'vehicle_removed', 'vehicle', v.id,
    format('%s removed from stock: %s', v.chassis_no, v_reason));
end $$;

revoke execute on function
  public.return_vehicle_to_vendor(uuid, date, text), public.remove_vehicle(uuid, text)
from public, anon, authenticated;
grant execute on function
  public.return_vehicle_to_vendor(uuid, date, text), public.remove_vehicle(uuid, text)
to authenticated;
