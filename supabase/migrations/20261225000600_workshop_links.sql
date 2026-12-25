-- DealerDesk · Version 2, step 6: the links (docs/V2_PLAN.md 2.4, docs/V2_BUILD_ORDER.md step 6)
--
--   * A job card can hold one of the bike's scheduled services. Delivery marks it done; reopening opens it again.
--   * While the bike is in the workshop, that service leaves the call list and the daily reminder.
--   * service_history(): everything that happened to a bike, or to a customer's bikes. Sale sees no parts and no amounts.

alter table public.job_cards
  add column service_id uuid,
  add constraint job_cards_service_fk foreign key (service_id, dealer_id) references public.vehicle_services (id, dealer_id),
  add constraint job_cards_service_sold_here check (service_id is null or vehicle_id is not null);
create unique index job_cards_service_uq on public.job_cards (service_id) where service_id is not null and status <> 'cancelled';

-- ============================================================ Choosing the service of a job card

/* Refuses a service that is closed, of another bike, or already on another job card. None is fine. */
create function public.check_job_service(p_dealer_id uuid, p_vehicle_id uuid, p_service_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.vehicle_services;
begin
  if p_service_id is null then return; end if;
  select * into s from public.vehicle_services
   where id = p_service_id and dealer_id = p_dealer_id and vehicle_id = p_vehicle_id and deleted_at is null for update;
  if s.id is null then
    raise exception 'This service is not for this bike. Choose another.' using errcode = '23514';
  end if;
  if s.outcome is not null or exists (select 1 from public.job_cards j where j.service_id = s.id and j.status <> 'cancelled') then
    raise exception 'This service is already closed or on another job card. Choose another.' using errcode = '23514';
  end if;
end $$;

drop function public.open_job_card(jsonb, text, text, integer, text, text[], timestamptz);
drop function public.update_job_card(uuid, integer, integer, text, text[], timestamptz);

/* As in step 5, with the scheduled service this visit is for. */
create or replace function public.open_job_card(p_bike jsonb, p_mobile text, p_name text, p_km integer, p_type text, p_complaints text[], p_promised_at timestamptz,
                                                p_service_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  c public.customers;
  b public.workshop_bikes;
  j public.job_cards;
  v_mobile text := nullif(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), '');
  v_name text := public.clean_text(p_name);
  v_complaints text[] := public.clean_lines(p_complaints);
  v_open integer;
begin
  perform public.check_job_details(p_km, p_type, v_complaints);
  if p_promised_at is null or (p_promised_at at time zone 'Asia/Kolkata')::date < public.today_ist() then
    raise exception 'The promised date can''t be in the past.' using errcode = '23514';
  end if;
  -- one check-in at a time, for the job card number
  perform pg_advisory_xact_lock(hashtextextended('job_cards:' || p.dealer_id::text, 0));

  if p_bike ->> 'vehicle_id' is not null then
    select r.vehicle_id, r.registration_no, v.chassis_no, concat_ws(' ', mk.name, mo.name, va.name), v.colour, r.retail_date
      into j.vehicle_id, j.registration_no, j.chassis_no, j.model_name, j.colour, j.sold_on
      from public.retails r
      join public.vehicles v on v.id = r.vehicle_id
      join public.variants va on va.id = v.variant_id
      join public.models mo on mo.id = va.model_id
      join public.manufacturers mk on mk.id = mo.manufacturer_id
     where r.vehicle_id = (p_bike ->> 'vehicle_id')::uuid and r.dealer_id = p.dealer_id and r.status = 'active';
    if not found then
      raise exception 'Record not found.' using errcode = '42501';
    end if;
  else
    if p_bike ->> 'bike_id' is not null then
      select * into b from public.workshop_bikes where id = (p_bike ->> 'bike_id')::uuid;
      perform public.assert_same_dealer(p, b.dealer_id);
    else
      b.registration_no := public.plate(p_bike ->> 'registration_no');
      b.chassis_no := public.plate(p_bike ->> 'chassis_no');
      b.engine_no := public.plate(p_bike ->> 'engine_no');
      b.model_name := public.clean_text(p_bike ->> 'model_name');
      b.colour := public.clean_colour(p_bike ->> 'colour');
      if b.registration_no !~ '^[A-Z0-9]{6,12}$' then raise exception 'Enter the registration number, 6 to 12 letters and digits.' using errcode = '23514'; end if;
      if b.chassis_no !~ '^[A-Z0-9]{6,20}$' then raise exception 'Enter the chassis number, 6 to 20 letters and digits.' using errcode = '23514'; end if;
      if b.engine_no !~ '^[A-Z0-9]{5,20}$' then raise exception 'Enter the engine number, 5 to 20 letters and digits.' using errcode = '23514'; end if;
      if b.model_name is null or char_length(b.model_name) not between 2 and 80 then raise exception 'Enter the make and model.' using errcode = '23514'; end if;
      if b.colour is null or char_length(b.colour) not between 2 and 40 then raise exception 'Enter the colour.' using errcode = '23514'; end if;
      if exists (select 1 from public.workshop_bikes x where x.dealer_id = p.dealer_id
                  and (x.registration_no = b.registration_no or x.chassis_no = b.chassis_no or x.engine_no = b.engine_no))
         or exists (select 1 from public.vehicles v where v.dealer_id = p.dealer_id and v.deleted_at is null
                     and (v.chassis_no = b.chassis_no or v.engine_no = b.engine_no))
         or exists (select 1 from public.retails r where r.dealer_id = p.dealer_id and r.status = 'active' and r.registration_no = b.registration_no) then
        raise exception 'A bike with this registration, chassis or engine number is already in the app. Search for it.' using errcode = '23514';
      end if;
      insert into public.workshop_bikes (dealer_id, registration_no, chassis_no, engine_no, model_name, colour, created_by)
      values (p.dealer_id, b.registration_no, b.chassis_no, b.engine_no, b.model_name, b.colour, p.id) returning id into b.id;
    end if;
    j.bike_id := b.id; j.registration_no := b.registration_no; j.chassis_no := b.chassis_no; j.model_name := b.model_name; j.colour := b.colour;
  end if;

  v_open := (select number from public.job_cards where (vehicle_id = j.vehicle_id or bike_id = j.bike_id) and status in ('open', 'in_progress', 'ready'));
  if v_open is not null then
    raise exception 'This bike is already in the workshop: job card JC-%.', v_open using errcode = '23514';
  end if;

  if v_mobile is null or v_mobile !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a 10-digit mobile number.' using errcode = '23514';
  end if;
  select * into c from public.customers where dealer_id = p.dealer_id and mobile = v_mobile and deleted_at is null;
  if not found then
    if v_name is null or char_length(v_name) not between 2 and 120 then
      raise exception 'Enter the customer''s name.' using errcode = '23514';
    end if;
    insert into public.customers (dealer_id, owner_id, name, mobile) values (p.dealer_id, p.id, v_name, v_mobile) on conflict do nothing;
    select * into c from public.customers where dealer_id = p.dealer_id and mobile = v_mobile and deleted_at is null;
  end if;

  perform public.check_job_service(p.dealer_id, j.vehicle_id, p_service_id);
  insert into public.job_cards (dealer_id, number, vehicle_id, bike_id, registration_no, chassis_no, model_name, colour, sold_on, customer_id, customer_name,
                                customer_mobile, km_reading, job_type, complaints, promised_at, service_id, created_by, created_by_role)
  values (p.dealer_id, (select coalesce(max(number), 0) + 1 from public.job_cards where dealer_id = p.dealer_id), j.vehicle_id, j.bike_id, j.registration_no,
          j.chassis_no, j.model_name, j.colour, j.sold_on, c.id, c.name, c.mobile, p_km, p_type, v_complaints, p_promised_at, p_service_id, p.id, p.role)
  returning * into j;
  perform public.log_activity(p.dealer_id, 'job_card_opened', 'job_card', j.id,
    format('Job card JC-%s opened for %s, %s', j.number, coalesce(j.registration_no, j.chassis_no), c.name));
  return j.id;
end $$;

create or replace function public.update_job_card(p_id uuid, p_version integer, p_km integer, p_type text, p_complaints text[], p_promised_at timestamptz,
                                                  p_service_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards := public.job_card_for_work(p, p_id);
  v_complaints text[] := public.clean_lines(p_complaints);
begin
  if j.version is distinct from p_version then
    raise exception 'This job card was changed by someone else. Close this and try again.' using errcode = '23514';
  end if;
  perform public.check_job_details(p_km, p_type, v_complaints);
  if p_promised_at is null or (p_promised_at <> j.promised_at and (p_promised_at at time zone 'Asia/Kolkata')::date < public.today_ist()) then
    raise exception 'The promised date can''t be in the past.' using errcode = '23514';
  end if;
  if p_service_id is distinct from j.service_id then
    perform public.check_job_service(j.dealer_id, j.vehicle_id, p_service_id);
  end if;
  update public.job_cards set km_reading = p_km, job_type = p_type, complaints = v_complaints, promised_at = p_promised_at, service_id = p_service_id where id = j.id;
  if p_type <> 'warranty' then
    update public.job_card_parts set under_warranty = false, amount = greatest(round(price * quantity), 1) where job_card_id = j.id and under_warranty;
  end if;
end $$;

-- ============================================================ Delivery and reopening keep the service in step

create or replace function public.deliver_job_card(p_id uuid, p_labour integer, p_total integer, p_method text, p_bill_no integer default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop');
  j public.job_cards;
  v_parts bigint;
  v_total bigint;
  v_manual boolean;
  v_service text;
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status <> 'ready' then
    raise exception '%', case j.status when 'delivered' then 'This job card is already delivered.' when 'cancelled' then 'This job card is cancelled.'
      else 'Mark the bike ready for delivery first.' end using errcode = '23514';
  end if;
  if p_labour is null or p_labour not between 0 and 9999999 then
    raise exception 'Enter the labour in whole rupees, or 0.' using errcode = '23514';
  end if;
  v_parts := (select coalesce(sum(amount), 0) from public.job_card_parts where job_card_id = j.id);
  v_total := v_parts + p_labour;
  if v_total > 99999999 then
    raise exception 'The bill is too large.' using errcode = '23514';
  end if;
  if p_total is distinct from v_total::integer then
    raise exception 'The parts have changed: the total is now %. Check the bill and save again.', public.inr(v_total::integer) using errcode = '23514';
  end if;
  if v_total > 0 then
    perform public.check_counter_method(p_method);
  end if;
  if j.bill_no is null then
    v_manual := (select d.manual_bill_numbers from public.dealers d where d.id = j.dealer_id);
    j.bill_no := public.take_bill_number(j.dealer_id, v_manual, p_bill_no);
    j.bill_manual := v_manual;
  end if;
  update public.job_cards
     set status = 'delivered', labour = p_labour, parts_total = v_parts, total = v_total, method = case when v_total > 0 then p_method end,
         bill_no = j.bill_no, bill_manual = j.bill_manual, delivered_on = public.today_ist(), delivered_at = now(), delivered_by_role = p.role
   where id = j.id;
  -- its scheduled service is done; one that was cancelled meanwhile (the bike was returned) stays cancelled
  update public.vehicle_services set outcome = 'done', done_on = public.today_ist(), km_reading = j.km_reading, next_follow_up_on = null
   where id = j.service_id and outcome is null and deleted_at is null returning name into v_service;
  if v_service is not null then
    perform public.log_activity(j.dealer_id, 'service_done', 'vehicle_service', j.service_id,
      format('%s done on %s, job card JC-%s', v_service, to_char(public.today_ist(), 'DD/MM/YYYY'), j.number));
  end if;
  perform public.log_activity(j.dealer_id, 'job_card_delivered', 'job_card', j.id,
    format('Job card JC-%s delivered to %s, bill %s: %s', j.number, j.customer_name, j.bill_no,
           case when v_total > 0 then public.inr(v_total::integer) || ' by ' || public.method_label(p_method) else 'nothing to pay' end));
end $$;

create or replace function public.reopen_job_card(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('workshop_reopen');
  j public.job_cards;
  v_reason text := public.require_text(p_reason, 'Give the reason for reopening.');
  v_open integer;
begin
  select * into j from public.job_cards where id = p_id for update;
  perform public.assert_same_dealer(p, j.dealer_id);
  if j.status <> 'delivered' then
    raise exception 'Only a delivered job card can be reopened.' using errcode = '23514';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'The reason is too long.' using errcode = '23514';
  end if;
  v_open := (select number from public.job_cards where (vehicle_id = j.vehicle_id or bike_id = j.bike_id) and status in ('open', 'in_progress', 'ready'));
  if v_open is not null then
    raise exception 'This bike is in the workshop again: deliver or cancel JC-% first.', v_open using errcode = '23514';
  end if;
  update public.job_cards set status = 'ready' where id = j.id;
  -- its service is open again, unless the bike was returned meanwhile
  update public.vehicle_services s
     set outcome = case when r.status = 'active' then null else 'cancelled' end, done_on = null, km_reading = null
    from public.retails r where r.id = s.retail_id and s.id = j.service_id and s.outcome = 'done';
  perform public.log_activity(j.dealer_id, 'job_card_reopened', 'job_card', j.id,
    format('Job card JC-%s reopened, bill %s of %s. Reason: %s', j.number, j.bill_no, public.inr(j.total), v_reason));
end $$;

-- ============================================================ The call list and the reminder

/* A service on a job card in the workshop closes with that job card, not from a call. */
create or replace function public.log_service_follow_up(p_service_id uuid, p_note text, p_outcome text, p_next_follow_up_on date default null, p_done_on date default null, p_km_reading integer default null, p_skip_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public.require_can('service_calls');
  s public.vehicle_services;
  v_note text := public.require_text(p_note, 'Write what was discussed.');
  v_id uuid;
  v_card integer;
begin
  select * into s from public.vehicle_services where id = p_service_id and deleted_at is null for update;
  perform public.assert_same_dealer(p, s.dealer_id);
  if s.outcome is not null then
    raise exception 'This service is already closed.' using errcode = '23514';
  end if;

  v_card := (select number from public.job_cards where service_id = s.id and status in ('open', 'in_progress', 'ready'));
  if v_card is not null and p_outcome in ('done', 'skipped') then
    raise exception 'This bike is in the workshop: the service closes when job card JC-% is delivered.', v_card using errcode = '23514';
  end if;

  if p_outcome = 'follow_up' then
    if p_next_follow_up_on is null or p_next_follow_up_on < public.today_ist() then
      raise exception 'Pick the date of the next follow-up (today or later).' using errcode = '23514';
    end if;
    update public.vehicle_services set next_follow_up_on = p_next_follow_up_on where id = s.id;
  elsif p_outcome = 'done' then
    if p_done_on is null or p_done_on > public.today_ist() then
      raise exception 'Enter the date the service was done (not in the future).' using errcode = '23514';
    end if;
    update public.vehicle_services
       set outcome = 'done', done_on = p_done_on, km_reading = p_km_reading, next_follow_up_on = null
     where id = s.id;
    perform public.log_activity(s.dealer_id, 'service_done', 'vehicle_service', s.id,
      format('%s done on %s', s.name, to_char(p_done_on, 'DD/MM/YYYY')));
  elsif p_outcome = 'skipped' then
    update public.vehicle_services
       set outcome = 'skipped', skip_reason = public.require_text(p_skip_reason, 'Give a reason the service was skipped.'),
           next_follow_up_on = null
     where id = s.id;
    perform public.log_activity(s.dealer_id, 'service_skipped', 'vehicle_service', s.id,
      format('%s skipped: %s', s.name, public.clean_text(p_skip_reason)));
  else
    raise exception 'Choose an outcome: follow up again, done, or skipped.' using errcode = '23514';
  end if;

  insert into public.follow_ups (dealer_id, customer_id, owner_id, service_id, outcome, note, next_follow_up_on, created_by)
  values (s.dealer_id, s.customer_id, s.owner_id, s.id, p_outcome, v_note,
          case when p_outcome = 'follow_up' then p_next_follow_up_on end, p.id)
  returning id into v_id;
  return v_id;
end $$;

/* Now also with the service's job card. Status "in_workshop": the bike is in the workshop for it, so nobody needs to call. */
drop function public.service_list();
create or replace function public.service_list()
returns table (id uuid, retail_id uuid, vehicle_id uuid, customer_id uuid, seq integer, name text, service_type text,
               due_on date, due_after_km integer, outcome text, done_on date, km_reading integer, skip_reason text,
               next_follow_up_on date, status text, created_at timestamptz,
               customer_name text, customer_mobile text, invoice_no text, retail_date date, registration_no text, sale_status text,
               chassis_no text, colour text, model_name text, variant_name text, last_call_at timestamptz, last_call_role text,
               job_card_id uuid, job_card_no integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := public.my_dealer_id();
begin
  if v_dealer is null or not public.can_read_area(v_dealer, 'service_calls') then
    raise exception 'Your login can''t see the service list.' using errcode = '42501';
  end if;
  return query
    select s.id, s.retail_id, s.vehicle_id, s.customer_id, s.seq, s.name, s.service_type,
           s.due_on, s.due_after_km, s.outcome, s.done_on, s.km_reading, s.skip_reason,
           s.next_follow_up_on, case when j.status in ('open', 'in_progress', 'ready') then 'in_workshop' else s.status end, s.created_at,
           c.name, c.mobile, r.invoice_no, r.retail_date, r.registration_no, r.status,
           v.chassis_no, v.colour, concat_ws(' ', mk.name, mo.name), va.name, f.created_at, f.created_by_role,
           j.id, j.number
      from public.vehicle_services_view s
      join public.customers c on c.id = s.customer_id
      join public.retails r on r.id = s.retail_id
      join public.vehicles v on v.id = s.vehicle_id
      join public.variants va on va.id = v.variant_id
      join public.models mo on mo.id = va.model_id
      join public.manufacturers mk on mk.id = mo.manufacturer_id
      left join lateral (select fu.created_at, fu.created_by_role from public.follow_ups fu
                          where fu.service_id = s.id order by fu.created_at desc limit 1) f on true
      left join public.job_cards j on j.service_id = s.id and j.status <> 'cancelled'
     where s.dealer_id = v_dealer and s.deleted_at is null
     order by s.due_on, s.seq, s.id;
end $$;

/* Only the count of services to call about changes. */
create or replace function public.make_my_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
  v_today date := public.today_ist();
  v_days integer;
  v_made integer := 0;
  n_due integer; n_overdue integer;
  n_block integer;
  n_ins integer; n_reg integer;
  n_svc integer; n_svc_overdue integer;
  d record;
  v_warn text;
  v_rows integer;
begin
  select * into p from public.profiles where id = auth.uid() and active and deleted_at is null;
  if p.id is null then
    return 0;
  end if;
  insert into public.reminder_runs (profile_id, run_on) values (p.id, v_today) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 0; -- already made today
  end if;

  -- earlier daily reminders make way for today's
  delete from public.notifications
   where recipient_id = p.id and reminder_on is not null;

  -- ------------------------------------------------------------------ Master
  if p.role = 'master' then
    for d in
      select id, name, subscription_end, public.subscription_warning(subscription_end, v_today) as warn
        from public.dealers where deleted_at is null and not suspended
    loop
      continue when d.warn is null;
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, entity_type, entity_id, reminder_key)
      values (d.id, p.id, 'subscription_ending',
              case when d.warn = 'grace' then format('%s: subscription ended', d.name)
                   else format('%s: subscription ends on %s', d.name, to_char(d.subscription_end, 'DD/MM/YYYY')) end,
              case when d.warn = 'grace'
                   then format('Ended on %s. They can only view records until %s.', to_char(d.subscription_end, 'DD/MM/YYYY'), to_char(d.subscription_end + 7, 'DD/MM/YYYY'))
                   else format('%s left.', case when d.subscription_end - v_today = 1 then '1 day' else (d.subscription_end - v_today) || ' days' end) end,
              'dealer', d.id, format('subscription:%s:%s:%s', d.id, d.subscription_end, d.warn))
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_made := v_made + v_rows;
    end loop;
    return v_made;
  end if;

  -- ------------------------------------------------------------------ The dealer's logins: each gets the reminders for its area
  if public.dealer_access(p.dealer_id) = 'blocked' then
    return 0;
  end if;
  select service_reminder_days into v_days from public.dealers where id = p.dealer_id;

  select count(*) filter (where next_follow_up_on <= v_today), count(*) filter (where next_follow_up_on < v_today)
    into n_due, n_overdue
    from public.enquiries
   where dealer_id = p.dealer_id and status = 'open' and deleted_at is null;

  select count(*) into n_block
    from public.bookings b
   where b.dealer_id = p.dealer_id and b.status = 'needs_vehicle' and b.deleted_at is null
     and exists (select 1 from public.vehicles v
                  where v.dealer_id = b.dealer_id and v.status = 'in_stock' and v.deleted_at is null
                    and v.variant_id = b.variant_id and lower(v.colour) = lower(b.colour));

  select count(*) filter (where paperwork_status = 'insurance_pending'), count(*) filter (where paperwork_status = 'registration_pending')
    into n_ins, n_reg
    from public.retails
   where dealer_id = p.dealer_id and status = 'active' and deleted_at is null;

  -- same rule as the Services screen: a planned call date wins; otherwise the reminder window
  select count(*) filter (where case when next_follow_up_on is not null then next_follow_up_on <= v_today
                                     else due_on - v_days <= v_today end),
         count(*) filter (where case when next_follow_up_on is not null then next_follow_up_on < v_today
                                     else due_on < v_today end)
    into n_svc, n_svc_overdue
    from public.vehicle_services s
   where dealer_id = p.dealer_id and outcome is null and deleted_at is null
     and not exists (select 1 from public.job_cards j where j.service_id = s.id and j.status in ('open', 'in_progress', 'ready'));

  if n_due > 0 and public.role_can(p.role, 'enquiries') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'followups_due',
            format('%s follow-up%s due today', n_due, case when n_due = 1 then '' else 's' end),
            case when n_overdue > 0 then format('%s overdue.', n_overdue) else 'None overdue.' end, v_today);
    v_made := v_made + 1;
  end if;
  if n_block > 0 and public.role_can(p.role, 'bookings') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'bikes_to_block',
            format('%s waiting booking%s %s a bike in stock', n_block, case when n_block = 1 then '' else 's' end, case when n_block = 1 then 'has' else 'have' end),
            'Block the bike so it is kept for the customer.', v_today);
    v_made := v_made + 1;
  end if;
  if n_ins + n_reg > 0 and public.role_can(p.role, 'paperwork') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'paperwork_pending',
            format('%s sale%s waiting for paperwork', n_ins + n_reg, case when n_ins + n_reg = 1 then '' else 's' end),
            concat_ws(', ',
              case when n_ins > 0 then format('%s for insurance', n_ins) end,
              case when n_reg > 0 then format('%s for registration', n_reg) end) || '.',
            v_today);
    v_made := v_made + 1;
  end if;
  if n_svc > 0 and public.role_can(p.role, 'service_calls') then
    insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
    values (p.dealer_id, p.id, 'services_to_call',
            format('%s service%s to call about', n_svc, case when n_svc = 1 then '' else 's' end),
            case when n_svc_overdue > 0 then format('%s overdue.', n_svc_overdue) else 'None overdue.' end, v_today);
    v_made := v_made + 1;
  end if;

  -- subscription warnings: the admin only
  if public.role_can(p.role, 'settings') then
    select id, subscription_end, public.subscription_warning(subscription_end, v_today) as warn into d
      from public.dealers where id = p.dealer_id and not suspended;
    if d.warn is not null then
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_key)
      values (p.dealer_id, p.id, 'subscription_ending',
              case when d.warn = 'grace' then 'Your DealerDesk subscription has ended'
                   else format('Your DealerDesk subscription ends on %s', to_char(d.subscription_end, 'DD/MM/YYYY')) end,
              case when d.warn = 'grace'
                   then format('Your team can only view records until %s. Contact Trulle Tech to renew.', to_char(d.subscription_end + 7, 'DD/MM/YYYY'))
                   else format('%s left. Contact Trulle Tech to renew.', case when d.subscription_end - v_today = 1 then '1 day' else (d.subscription_end - v_today) || ' days' end) end,
              format('subscription:%s:%s:%s', d.id, d.subscription_end, d.warn))
      on conflict do nothing;
      get diagnostics v_rows = row_count;
      v_made := v_made + v_rows;
    end if;
  end if;

  return v_made;
end $$;

-- ============================================================ Service history

/* What happened to one bike, or to all the bikes of one customer, newest first: sold, returned, job cards and calls
   (also the ones that closed a service). For each event: kind, id, on, at, the bike, and its details.
   A login that can't see job cards gets their date, kilometres, type and work, but no parts and no amounts. */
create function public.service_history(p_vehicle_id uuid default null, p_customer_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_dealer uuid := public.my_dealer_id();
  v_full boolean := public.can_read_area(v_dealer, 'workshop_view');
begin
  if v_dealer is null or not public.can_read_area(v_dealer, 'service_history')
     or (p_customer_id is not null and not public.can_read_area(v_dealer, 'enquiries')) then
    raise exception 'Your login can''t see this service history.' using errcode = '42501';
  end if;
  if (p_vehicle_id is null) = (p_customer_id is null) then
    raise exception 'Choose a bike or a customer.' using errcode = '23514';
  end if;
  return (
    with bikes as (
      select v.id, concat_ws(' ', mk.name, mo.name, va.name) as model_name, v.chassis_no
        from public.vehicles v
        join public.variants va on va.id = v.variant_id
        join public.models mo on mo.id = va.model_id
        join public.manufacturers mk on mk.id = mo.manufacturer_id
       where v.dealer_id = v_dealer
    ), sales as (
      select r.*, b.model_name, coalesce(r.registration_no, b.chassis_no) as bike_no
        from public.retails r join bikes b on b.id = r.vehicle_id
       where r.dealer_id = v_dealer and r.deleted_at is null and (r.vehicle_id = p_vehicle_id or r.customer_id = p_customer_id)
    ), events as (
      select r.retail_date as on_date, r.created_at as at, jsonb_build_object('kind', 'sold', 'id', r.id, 'bike_id', r.vehicle_id, 'bike_no', r.bike_no,
               'model_name', r.model_name, 'invoice_no', r.invoice_no) as event
        from sales r
      union all
      select r.returned_on, r.updated_at, jsonb_build_object('kind', 'returned', 'id', r.id, 'bike_id', r.vehicle_id, 'bike_no', r.bike_no,
               'model_name', r.model_name)
        from sales r where r.status = 'returned'
      union all
      select coalesce(case when j.status = 'delivered' then j.delivered_on end, (j.created_at at time zone 'Asia/Kolkata')::date), coalesce(j.delivered_at, j.created_at),
             jsonb_build_object('kind', 'job', 'id', j.id, 'bike_id', coalesce(j.vehicle_id, j.bike_id), 'bike_no', coalesce(j.registration_no, j.chassis_no),
               'model_name', j.model_name, 'number', j.number, 'job_type', j.job_type, 'status', j.status, 'km_reading', j.km_reading,
               'service_name', (select s.name from public.vehicle_services s where s.id = j.service_id),
               'work', (select coalesce(jsonb_agg(w.text order by w.id), '[]') from public.job_card_work w where w.job_card_id = j.id))
             || case when v_full then jsonb_build_object('total', case when j.status = 'delivered' then j.total end,
               'parts', (select coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'quantity', l.quantity, 'unit', p.unit) order by l.added_at), '[]')
                           from public.job_card_parts l join public.parts p on p.id = l.part_id where l.job_card_id = j.id)) else '{}' end
        from public.job_cards j
       where j.dealer_id = v_dealer and j.status <> 'cancelled' and (j.vehicle_id = p_vehicle_id or j.customer_id = p_customer_id)
      union all
      select case when f.outcome = 'done' then coalesce(s.done_on, (f.created_at at time zone 'Asia/Kolkata')::date) else (f.created_at at time zone 'Asia/Kolkata')::date end,
             f.created_at, jsonb_build_object('kind', 'call', 'id', f.id, 'bike_id', s.vehicle_id, 'bike_no', coalesce(r.registration_no, b.chassis_no),
               'model_name', b.model_name, 'service_name', s.name, 'outcome', f.outcome, 'note', f.note, 'skip_reason', s.skip_reason,
               'km_reading', case when f.outcome = 'done' then s.km_reading end, 'next_follow_up_on', f.next_follow_up_on, 'role', f.created_by_role)
        from public.follow_ups f
        join public.vehicle_services s on s.id = f.service_id
        join public.retails r on r.id = s.retail_id
        join bikes b on b.id = s.vehicle_id
       where f.dealer_id = v_dealer and s.deleted_at is null and (s.vehicle_id = p_vehicle_id or s.customer_id = p_customer_id)
    )
    select coalesce(jsonb_agg(event || jsonb_build_object('on', on_date) order by on_date desc, at desc), '[]') from events
  );
end $$;

-- ============================================================ Only these can be called by the app

revoke all on function public.check_job_service(uuid, uuid, uuid), public.open_job_card(jsonb, text, text, integer, text, text[], timestamptz, uuid),
  public.update_job_card(uuid, integer, integer, text, text[], timestamptz, uuid), public.service_list(), public.service_history(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.open_job_card(jsonb, text, text, integer, text, text[], timestamptz, uuid),
  public.update_job_card(uuid, integer, integer, text, text[], timestamptz, uuid), public.service_list(), public.service_history(uuid, uuid)
  to authenticated;
