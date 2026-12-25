-- DealerDesk · clear one dealer's data, so the dealer can start testing from empty
--
-- Keeps:   the dealer itself (name, subscription) and every login.
-- Deletes: everything else of that dealer: catalogue (brands, models, variants, service schedules),
--          vendors, financiers, staff names, customers, enquiries and follow-ups, stock, bookings, sales, receipts,
--          job cards and outside bikes, spare parts with their stock history, receipts, bills and returns,
--          services, notifications, reminder records and the activity log.
-- Other dealers are not touched.
--
-- How to use (Supabase → SQL Editor):
--   1. Check the dealer name on the line marked  >>> DEALER NAME <<<  below.
--   2. Run the whole script. It prints the counts before and after.
--   3. It runs as one transaction: if anything fails, nothing is deleted.
--
-- Not a migration: it is never run automatically. It can't be undone, so take a backup first if
-- the data might be needed (Database → Backups).

begin;

create temp table clear_target on commit drop as
  select id from public.dealers
  where lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = lower('GN Ragav Motors')   -- >>> DEALER NAME <<<
    and deleted_at is null;

do $$
declare
  n int := (select count(*) from clear_target);
begin
  if n = 0 then
    raise exception 'No dealer with that name. Dealers found: %',
      coalesce((select string_agg('"' || name || '"', ', ' order by name) from public.dealers where deleted_at is null), 'none');
  elsif n > 1 then
    raise exception 'More than one dealer has that name, so nothing was deleted.';
  end if;
end $$;

-- What is there now
create temp view clear_counts as
  select 'customers' tbl, count(*) n from public.customers where dealer_id in (select id from clear_target)
  union all select 'enquiries', count(*) from public.enquiries where dealer_id in (select id from clear_target)
  union all select 'follow_ups', count(*) from public.follow_ups where dealer_id in (select id from clear_target)
  union all select 'vehicles', count(*) from public.vehicles where dealer_id in (select id from clear_target)
  union all select 'bookings', count(*) from public.bookings where dealer_id in (select id from clear_target)
  union all select 'retails', count(*) from public.retails where dealer_id in (select id from clear_target)
  union all select 'payments', count(*) from public.payments where dealer_id in (select id from clear_target)
  union all select 'vehicle_services', count(*) from public.vehicle_services where dealer_id in (select id from clear_target)
  union all select 'manufacturers', count(*) from public.manufacturers where dealer_id in (select id from clear_target)
  union all select 'models', count(*) from public.models where dealer_id in (select id from clear_target)
  union all select 'variants', count(*) from public.variants where dealer_id in (select id from clear_target)
  union all select 'parts', count(*) from public.parts where dealer_id in (select id from clear_target)
  union all select 'part_bills', count(*) from public.part_bills where dealer_id in (select id from clear_target)
  union all select 'job_cards', count(*) from public.job_cards where dealer_id in (select id from clear_target)
  union all select 'workshop_bikes', count(*) from public.workshop_bikes where dealer_id in (select id from clear_target)
  union all select 'part_receipts', count(*) from public.part_receipts where dealer_id in (select id from clear_target)
  union all select 'vendors', count(*) from public.vendors where dealer_id in (select id from clear_target)
  union all select 'financiers', count(*) from public.financiers where dealer_id in (select id from clear_target)
  union all select 'staff_names', count(*) from public.staff_names where dealer_id in (select id from clear_target)
  union all select 'notifications', count(*) from public.notifications where dealer_id in (select id from clear_target)
  union all select 'activity_log', count(*) from public.activity_log where dealer_id in (select id from clear_target)
  union all select 'logins (kept)', count(*) from public.profiles where dealer_id in (select id from clear_target);
create temp table clear_before on commit drop as select * from clear_counts;

-- The follow-up history and activity log refuse deletes, and other tables check or log changes.
-- Their triggers are switched off for this transaction only, and switched back on below.
alter table public.activity_log     disable trigger user;
alter table public.follow_ups       disable trigger user;
alter table public.vehicle_services disable trigger user;
alter table public.payments         disable trigger user;
alter table public.part_movements   disable trigger user;
alter table public.retails          disable trigger user;
alter table public.bookings         disable trigger user;
alter table public.vehicles         disable trigger user;
alter table public.enquiries        disable trigger user;
alter table public.customers        disable trigger user;
alter table public.model_services   disable trigger user;
alter table public.variants         disable trigger user;
alter table public.models           disable trigger user;
alter table public.manufacturers    disable trigger user;
alter table public.vendors          disable trigger user;
alter table public.financiers       disable trigger user;
alter table public.staff_names      disable trigger user;

delete from public.part_movements   where dealer_id in (select id from clear_target);
delete from public.job_card_parts   where dealer_id in (select id from clear_target);
delete from public.job_card_work    where dealer_id in (select id from clear_target);
delete from public.job_cards        where dealer_id in (select id from clear_target);
delete from public.workshop_bikes   where dealer_id in (select id from clear_target);
delete from public.part_return_lines where dealer_id in (select id from clear_target);
delete from public.part_returns     where dealer_id in (select id from clear_target);
delete from public.part_bill_lines  where dealer_id in (select id from clear_target);
delete from public.part_bills       where dealer_id in (select id from clear_target);
delete from public.part_receipt_lines where dealer_id in (select id from clear_target);
delete from public.part_receipts    where dealer_id in (select id from clear_target);
delete from public.parts            where dealer_id in (select id from clear_target);
delete from public.follow_ups       where dealer_id in (select id from clear_target);
delete from public.vehicle_services where dealer_id in (select id from clear_target);
delete from public.payments         where dealer_id in (select id from clear_target);
delete from public.retails          where dealer_id in (select id from clear_target);
-- Bookings and vehicles point at each other: unlink first.
update public.vehicles set booking_id = null, status = 'in_stock'
  where dealer_id in (select id from clear_target) and booking_id is not null;  -- (they are deleted next)
delete from public.bookings         where dealer_id in (select id from clear_target);
delete from public.vehicles         where dealer_id in (select id from clear_target);
delete from public.enquiries        where dealer_id in (select id from clear_target);
delete from public.customers        where dealer_id in (select id from clear_target);
delete from public.model_services   where dealer_id in (select id from clear_target);
delete from public.variants         where dealer_id in (select id from clear_target);
delete from public.models           where dealer_id in (select id from clear_target);
delete from public.manufacturers    where dealer_id in (select id from clear_target);
delete from public.vendors          where dealer_id in (select id from clear_target);
delete from public.financiers       where dealer_id in (select id from clear_target);
delete from public.staff_names      where dealer_id in (select id from clear_target);
delete from public.notifications    where dealer_id in (select id from clear_target);
delete from public.reminder_runs    where profile_id in (select id from public.profiles where dealer_id in (select id from clear_target));
delete from public.activity_log     where dealer_id in (select id from clear_target);

alter table public.activity_log     enable trigger user;
alter table public.follow_ups       enable trigger user;
alter table public.vehicle_services enable trigger user;
alter table public.payments         enable trigger user;
alter table public.part_movements   enable trigger user;
alter table public.retails          enable trigger user;
alter table public.bookings         enable trigger user;
alter table public.vehicles         enable trigger user;
alter table public.enquiries        enable trigger user;
alter table public.customers        enable trigger user;
alter table public.model_services   enable trigger user;
alter table public.variants         enable trigger user;
alter table public.models           enable trigger user;
alter table public.manufacturers    enable trigger user;
alter table public.vendors          enable trigger user;
alter table public.financiers       enable trigger user;
alter table public.staff_names      enable trigger user;

-- Before and after (every "after" should be 0, except the logins kept)
select b.tbl as "table", b.n as "before", a.n as "after"
from clear_before b join clear_counts a using (tbl);
drop view clear_counts;

commit;
