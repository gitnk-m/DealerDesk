-- DealerDesk · Version 2, step 7: the Master switch and the new reminders (docs/V2_BUILD_ORDER.md step 7)
--
--   * dealers.workshop_parts: off hides Workshop, Spare parts and Parts sales from the dealer's logins, and refuses their
--     actions. Nothing is deleted. Master still reads everything.
--   * Two daily reminders: parts low in stock, and bikes promised for today or late.

alter table public.dealers add column workshop_parts boolean not null default true;
comment on column public.dealers.workshop_parts is 'Workshop and parts is part of the subscription. Switched by Master.';

-- ============================================================ The switch

/* False only for the workshop and parts actions of a dealer that has them switched off. */
create function public.module_on(p_dealer_id uuid, p_action text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_action in ('parts_view', 'parts_receive', 'parts_manage', 'parts_price', 'parts_adjust', 'parts_sales_view', 'parts_sell',
                                'workshop_view', 'workshop', 'workshop_reopen')
              then coalesce((select d.workshop_parts from public.dealers d where d.id = p_dealer_id), false) else true end
$$;

/* Used by the table policies. Master can read every area, for support. */
create or replace function public.can_read_area(p_dealer_id uuid, p_action text) returns boolean
language sql stable set search_path = '' as $$
  select public.can_read_dealer(p_dealer_id)
     and (public.is_master() or (public.role_can(public.my_role(), p_action) and public.module_on(p_dealer_id, p_action)))
$$;

create or replace function public.can_write_area(p_dealer_id uuid, p_action text) returns boolean
language sql stable set search_path = '' as $$
  select public.can_write_dealer(p_dealer_id) and public.role_can(public.my_role(), p_action) and public.module_on(p_dealer_id, p_action)
$$;

/* Used by the actions: the signed-in login, if its role may do this, the subscription allows changes and the module is on. */
create or replace function public.require_can(p_action text) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles := public.require_staff();
begin
  if not public.role_can(p.role, p_action) then
    raise exception 'The % login can''t do this.', public.role_label(p.role) using errcode = '42501';
  end if;
  if not public.module_on(p.dealer_id, p_action) then
    raise exception 'Workshop and parts is switched off for your dealership.' using errcode = '42501';
  end if;
  return p;
end $$;

/* Not while bikes are in the workshop: nobody could deliver them. Its reminders go at once. */
create function public.check_workshop_switch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if new.workshop_parts or not old.workshop_parts then return new; end if;
  select count(*) into n from public.job_cards where dealer_id = new.id and status in ('open', 'in_progress', 'ready');
  if n > 0 then
    raise exception 'The dealer still has % in the workshop. Ask them to deliver or cancel the job card% first.',
      case when n = 1 then '1 bike' else n || ' bikes' end, case when n = 1 then '' else 's' end using errcode = '23514';
  end if;
  delete from public.notifications where dealer_id = new.id and kind in ('bikes_promised', 'parts_low');
  return new;
end $$;
create trigger dealers_workshop_switch before update of workshop_parts on public.dealers
  for each row execute function public.check_workshop_switch();

/* Now also logs the switch. */
create or replace function public.log_dealer_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.id, 'dealer_created', 'dealer', new.id,
      format('Dealer %s created; subscription %s to %s', new.name,
             to_char(new.subscription_start, 'DD/MM/YYYY'), to_char(new.subscription_end, 'DD/MM/YYYY')));
  elsif (new.subscription_start, new.subscription_end, new.suspended, new.is_trial)
        is distinct from (old.subscription_start, old.subscription_end, old.suspended, old.is_trial) then
    perform public.log_activity(new.id, 'subscription_changed', 'dealer', new.id,
      format('Subscription changed: %s to %s%s',
             to_char(new.subscription_start, 'DD/MM/YYYY'), to_char(new.subscription_end, 'DD/MM/YYYY'),
             case when new.suspended then ', suspended' else '' end));
  end if;
  if tg_op = 'UPDATE' and new.workshop_parts <> old.workshop_parts then
    perform public.log_activity(new.id, 'subscription_changed', 'dealer', new.id,
      format('Workshop and parts switched %s', case when new.workshop_parts then 'on' else 'off' end));
  end if;
  return null;
end $$;

-- ============================================================ Daily reminders, with the two new ones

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
  n_low integer; n_out integer;
  n_job integer; n_job_late integer;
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

  if public.role_can(p.role, 'workshop') and public.module_on(p.dealer_id, 'workshop') then
    select count(*), count(*) filter (where promised_at < now()) into n_job, n_job_late
      from public.job_cards
     where dealer_id = p.dealer_id and status in ('open', 'in_progress') and (promised_at at time zone 'Asia/Kolkata')::date <= v_today;
    if n_job > 0 then
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
      values (p.dealer_id, p.id, 'bikes_promised',
              format('%s bike%s to finish today', n_job, case when n_job = 1 then '' else 's' end),
              case when n_job_late > 0 then format('%s past the promised time.', n_job_late) else 'None late.' end, v_today);
      v_made := v_made + 1;
    end if;
  end if;
  if public.role_can(p.role, 'parts_view') and public.module_on(p.dealer_id, 'parts_view') then
    select count(*), count(*) filter (where stock <= 0) into n_low, n_out
      from public.parts
     where dealer_id = p.dealer_id and deleted_at is null and reorder_level is not null and stock <= reorder_level;
    if n_low > 0 then
      insert into public.notifications (dealer_id, recipient_id, kind, title, body, reminder_on)
      values (p.dealer_id, p.id, 'parts_low',
              format('%s part%s low in stock', n_low, case when n_low = 1 then '' else 's' end),
              case when n_out > 0 then format('%s out of stock.', n_out) else 'None out of stock.' end, v_today);
      v_made := v_made + 1;
    end if;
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

revoke all on function public.module_on(uuid, text), public.check_workshop_switch() from public, anon, authenticated;
grant execute on function public.module_on(uuid, text) to authenticated;
