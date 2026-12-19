-- DealerDesk · Customer returns a sold bike (rare). See docs/WORKFLOW.md section 6.
-- Admin only, with a date and a reason. Nothing is deleted:
--   retail   -> status 'returned' (invoice, payment, insurance and registration kept as history)
--   booking  -> status 'returned'
--   vehicle  -> back to 'in_stock', flagged returned_by_customer, so it can be sold again or sent back to the vendor
--   services -> those not done yet are closed as 'cancelled'

-- Retails: active or returned
alter table public.retails add column status text not null default 'active';
alter table public.retails add constraint retails_status_check check (status in ('active', 'returned'));
alter table public.retails add column returned_on date;
alter table public.retails add column return_reason text check (return_reason is null or char_length(return_reason) <= 300);
alter table public.retails add constraint retails_return_details
  check ((status = 'returned') = (returned_on is not null and return_reason is not null));

-- a returned bike can be retailed again: one active retail per vehicle
alter table public.retails drop constraint retails_vehicle_id_key;
create unique index retails_vehicle_active_uq on public.retails (vehicle_id) where status = 'active';
-- ... and it keeps its registration number when sold again
drop index public.retails_registration_uq;
create unique index retails_registration_uq on public.retails (dealer_id, registration_no)
  where registration_no is not null and status = 'active';

-- Bookings: 'returned' after the customer gave the bike back; it keeps its vehicle as history
alter table public.bookings drop constraint bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('needs_vehicle', 'vehicle_blocked', 'retailed', 'cancelled', 'returned'));
alter table public.bookings drop constraint bookings_check;
alter table public.bookings add constraint bookings_vehicle_link
  check ((status in ('vehicle_blocked', 'retailed', 'returned')) = (vehicle_id is not null));

-- Vehicles: marked once a customer has returned them
alter table public.vehicles add column returned_by_customer boolean not null default false;
drop trigger vehicles_guard on public.vehicles;
create trigger vehicles_guard before update on public.vehicles
  for each row execute function public.guard_columns('id', 'dealer_id', 'status', 'booking_id', 'deleted_at', 'returned_on', 'return_reason', 'returned_by_customer');

-- Services: 'cancelled' when the bike was returned before they were done
alter table public.vehicle_services drop constraint vehicle_services_outcome_check;
alter table public.vehicle_services add constraint vehicle_services_outcome_check
  check (outcome in ('done', 'skipped', 'cancelled'));

-- Insurance and registration only for bikes still with the customer
create or replace function public.check_retail_active() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'returned' and new.status = 'returned'
     and (new.insurer, new.policy_no, new.insurance_start, new.registration_no, new.paperwork_status)
         is distinct from (old.insurer, old.policy_no, old.insurance_start, old.registration_no, old.paperwork_status) then
    raise exception 'This bike was returned by the customer, so its paperwork can''t be changed.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger retails_active_only before update on public.retails
  for each row execute function public.check_retail_active();

create or replace function public.return_retail(p_retail_id uuid, p_returned_on date, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_admin();
  r public.retails;
  v public.vehicles;
  v_reason text := public.require_text(p_reason, 'Give a reason for the return.');
  v_cancelled integer;
begin
  select * into r from public.retails where id = p_retail_id and dealer_id = p.dealer_id and deleted_at is null for update;
  if r.id is null then
    raise exception 'Sale not found.' using errcode = '23503';
  end if;
  if r.status <> 'active' then
    raise exception 'This bike was already returned.' using errcode = '23514';
  end if;
  if p_returned_on is null or p_returned_on > public.today_ist() then
    raise exception 'The return date can''t be in the future.' using errcode = '23514';
  end if;
  if p_returned_on < r.retail_date then
    raise exception 'The return date can''t be before the retail date.' using errcode = '23514';
  end if;
  select * into v from public.vehicles where id = r.vehicle_id for update;

  update public.retails set status = 'returned', returned_on = p_returned_on, return_reason = v_reason where id = r.id;
  update public.bookings set status = 'returned' where id = r.booking_id;
  update public.vehicles set status = 'in_stock', booking_id = null, returned_by_customer = true where id = v.id;
  update public.vehicle_services set outcome = 'cancelled', next_follow_up_on = null
   where retail_id = r.id and outcome is null and deleted_at is null;
  get diagnostics v_cancelled = row_count;

  perform public.log_activity(r.dealer_id, 'retail_returned', 'retail', r.id,
    format('%s returned by the customer (invoice %s): %s. %s services cancelled; back in stock.',
           v.chassis_no, r.invoice_no, v_reason, v_cancelled),
    jsonb_build_object('vehicle_id', v.id, 'booking_id', r.booking_id));
end $$;

revoke execute on function public.return_retail(uuid, date, text) from public, anon, authenticated;
grant execute on function public.return_retail(uuid, date, text) to authenticated;
